-- Indique e Ganhe: situação do indicado vem do Sponte, sem ninguém marcar.
--   matriculado = matrícula de graduação Vigente/Pré criada depois da indicação
--   pago        = parcela de matrícula (graduação) Quitada, paga depois da indicação
-- O indicado é achado pelo vínculo do lead com o Sponte, pelos 8 últimos dígitos do telefone (matrículas e Portal)
-- ou pelo nome completo igual (3+ palavras). Só avança a situação; nunca rebaixa nem mexe em cancelada.
alter table public.ind_indicacoes
  add column if not exists matriculado_em date,
  add column if not exists pago_em date,
  add column if not exists sponte_aluno_id bigint,
  add column if not exists automatico boolean not null default false;

create or replace function public.ind_sincronizar(p_indicador uuid default null) returns int
language plpgsql security definer set search_path = public as $$
declare
  r record; ids bigint[]; ind_sp bigint; tel8 text; d_ini date; mat date; pago date; novo text; n int := 0;
begin
  for r in
    select i.*, l.sponte_aluno_id as lead_sp from ind_indicacoes i left join leads l on l.id = i.lead_id
     where i.status in ('indicado','matriculado') and (p_indicador is null or i.indicador_aluno_id = p_indicador)
  loop
    d_ini := (r.criado_em at time zone 'America/Sao_Paulo')::date;
    tel8 := right(regexp_replace(r.telefone, '\D', '', 'g'), 8);
    select sponte_aluno_id into ind_sp from alunos where id = r.indicador_aluno_id;
    select array_agg(distinct x) into ids from (
      select r.lead_sp as x
      union select aluno_id from sponte_matriculas where celular is not null and length(tel8) = 8 and right(regexp_replace(celular, '\D', '', 'g'), 8) = tel8
      union select sponte_aluno_id from alunos where sponte_aluno_id is not null and telefone is not null and length(tel8) = 8 and right(regexp_replace(telefone, '\D', '', 'g'), 8) = tel8
      union select aluno_id from sponte_matriculas where array_length(string_to_array(trim(r.nome), ' '), 1) >= 3 and normalize_name(aluno) = normalize_name(r.nome)
    ) t where x is not null and x is distinct from ind_sp;
    if ids is null then continue; end if;

    select min(data_matricula) into mat from sponte_matriculas
     where aluno_id = any(ids) and situacao_id in (1, 6) and data_matricula >= d_ini
       and coalesce(nome_curso, '') || ' ' || coalesce(nome_turma, '') !~* 'p[óo]s';
    select min(data_pagamento) into pago from sponte_parcelas
     where aluno_id = any(ids) and situacao_parcela = 'Quitada' and categoria ilike 'matr%' and categoria !~* 'p[óo]s' and data_pagamento >= d_ini;

    novo := case when pago is not null then 'pago' when mat is not null then 'matriculado' end;
    if novo is null or (novo = 'matriculado' and r.status = 'matriculado') then continue; end if;
    update ind_indicacoes set status = novo, matriculado_em = coalesce(matriculado_em, mat, pago), pago_em = coalesce(pago_em, pago),
           sponte_aluno_id = ids[1], automatico = true
     where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.ind_sincronizar(uuid) from public, anon, authenticated;
grant execute on function public.ind_sincronizar(uuid) to service_role;

select cron.schedule('indique-sincronizar', '35 * * * *', 'select public.ind_sincronizar()');
