-- Nível do aluno para a lista de documentos (graduação/pós) mesmo sem conta no Portal, e avisos por e-mail perto do prazo.
alter table public.doc_config add column if not exists limite_email_dia int not null default 40;
alter table public.doc_config add column if not exists aviso_ativo boolean not null default true;
create table if not exists public.doc_avisos (
  cpf text not null,
  marco int not null,                -- 7, 3, 1 dias antes do prazo; -3 = depois de vencido
  enviado_em timestamptz not null default now(),
  primary key (cpf, marco)
);
alter table public.doc_avisos enable row level security;

-- níveis do aluno: conta do Portal, matrículas do Sponte (Vigente/Pré) e matrícula interna ativa
create or replace function public.doc_niveis(p_cpf text, p_aluno_id integer default null) returns text[]
language sql stable set search_path = public as $$
  with ids as (
    select p_aluno_id as id where p_aluno_id is not null
    union select sponte_aluno_id from alunos where regexp_replace(coalesce(cpf,''),'\D','','g') = p_cpf and sponte_aluno_id is not null
    union select aluno_id from ac_alunos where regexp_replace(coalesce(cpf,''),'\D','','g') = p_cpf
  ), n as (
    select case when coalesce(m.nome_curso,'')||' '||coalesce(m.nome_turma,'') ~* 'p[óo]s' then 'pos' else 'graduacao' end as nivel
      from sponte_matriculas m where m.aluno_id in (select id from ids) and m.situacao_id in (1,6)
    union select nivel from alunos where regexp_replace(coalesce(cpf,''),'\D','','g') = p_cpf and nivel in ('graduacao','pos')
    union select o.nivel from mat_matriculas mm join mat_ofertas o on o.id = mm.oferta_id where mm.aluno->>'cpf' = p_cpf and mm.status = 'ativa'
  )
  select coalesce(array_agg(distinct nivel), '{}') from n;
$$;
revoke all on function public.doc_niveis(text, integer) from public, anon, authenticated;

-- quem deve receber aviso agora: tem obrigatório pendente e está no marco do prazo ainda não avisado
create or replace function public.doc_avisos_candidatos(p_limite int) returns table (cpf text, nome text, email text, prazo date, dias int, marco int, pendentes text[])
language sql stable set search_path = public as $$
  with cfg as (select prazo_dias, vigencia_desde from doc_config where id = 1),
  hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
  sp as (
    select m.aluno_id, max(m.data_matricula)::date as inicio,
           array_agg(distinct case when coalesce(m.nome_curso,'')||' '||coalesce(m.nome_turma,'') ~* 'p[óo]s' then 'pos' else 'graduacao' end) as niveis
      from sponte_matriculas m where m.situacao_id in (1,6) group by m.aluno_id
  ), a as (
    select regexp_replace(coalesce(ac.cpf, al.cpf, ''),'\D','','g') as cpf, coalesce(ac.nome, al.nome) as nome,
           nullif(lower(trim(coalesce(al.email, ac.email, ''))),'') as email, sp.inicio, sp.niveis
      from sp left join ac_alunos ac on ac.aluno_id = sp.aluno_id
              left join alunos al on al.sponte_aluno_id = sp.aluno_id
    union all
    select mm.aluno->>'cpf', mm.aluno->>'nome', nullif(lower(trim(mm.aluno->>'email')),''), mm.criado_em::date, array[o.nivel]
      from mat_matriculas mm join mat_ofertas o on o.id = mm.oferta_id where mm.status = 'ativa'
  ), alu as (
    select cpf, max(nome) as nome, max(email) as email, max(inicio) as inicio,
           (select array_agg(distinct x) from unnest(array_agg(niveis_flat)) x) as niveis
      from (select cpf, nome, email, inicio, unnest(niveis) as niveis_flat from a) t where length(cpf) = 11 group by cpf
  ), calc as (
    select alu.*, (greatest(coalesce(alu.inicio, cfg.vigencia_desde), cfg.vigencia_desde) + cfg.prazo_dias) as prazo,
           (greatest(coalesce(alu.inicio, cfg.vigencia_desde), cfg.vigencia_desde) + cfg.prazo_dias) - hoje.d as dias
      from alu, cfg, hoje where alu.email is not null
  ), pend as (
    select c.cpf, array_agg(t.nome order by t.ordem) as pend
      from calc c join doc_tipos t on t.ativo and t.obrigatorio and (t.nivel = 'todos' or t.nivel = any(c.niveis))
     where not exists (select 1 from aluno_documentos d where d.cpf = c.cpf and d.tipo_id = t.id and d.status in ('enviado','aprovado'))
     group by c.cpf
  )
  select c.cpf, c.nome, c.email, c.prazo, c.dias::int,
         (case when c.dias <= -3 then -3 when c.dias <= 1 then 1 when c.dias <= 3 then 3 when c.dias <= 7 then 7 end) as marco, p.pend
    from calc c join pend p on p.cpf = c.cpf
   where c.dias <= 7
     and not exists (select 1 from doc_avisos v where v.cpf = c.cpf and v.marco = (case when c.dias <= -3 then -3 when c.dias <= 1 then 1 when c.dias <= 3 then 3 else 7 end))
   order by c.dias, c.cpf
   limit p_limite;
$$;
revoke all on function public.doc_avisos_candidatos(int) from public, anon, authenticated;
