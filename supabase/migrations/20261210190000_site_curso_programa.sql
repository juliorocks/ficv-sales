-- Vínculo entre a página do curso no site (site_cursos) e o curso do Acadêmico (grupo de cadastros do Sponte).
-- O "curso" é o nome do cadastro sem o parêntese (ex.: "Bacharelado Em Direito (Direito 2026.2)" -> "bacharelado em direito").
-- A tela de curso, ao salvar o cadastro MAIS RECENTE do grupo, pergunta se quer atualizar a página do site.

create or replace function public.ac_curso_chave(p_nome text) returns text
language sql immutable as $$ select lower(btrim(regexp_replace(coalesce(p_nome, ''), '\s*\(.*\)\s*$', ''))) $$;

create or replace view public.ac_cursos_lista with (security_invoker = true) as
  select public.ac_curso_chave(nome) as chave, min(btrim(regexp_replace(nome, '\s*\(.*\)\s*$', ''))) as nome
    from public.ac_programas group by 1;
grant select on public.ac_cursos_lista to authenticated;

-- cadastro mais recente do grupo: o da turma que começou por último (empate: maior id)
create or replace function public.ac_programa_recente(p_chave text) returns bigint
language sql stable security definer set search_path = public as $$
  select p.id from public.ac_programas p
   left join public.ac_turmas t on t.programa_id = p.id
   where public.is_staff() and public.ac_curso_chave(p.nome) = p_chave
   group by p.id order by max(t.data_inicio) desc nulls last, p.id desc limit 1
$$;
grant execute on function public.ac_programa_recente(text) to authenticated;

do $$ begin
  if to_regclass('public.site_cursos') is not null then
    alter table public.site_cursos add column if not exists programa_curso text;
    -- liga sozinho os que têm o mesmo nome (sem acento, hífen ou caixa)
    update public.site_cursos s set programa_curso = c.chave
      from public.ac_cursos_lista c
     where s.programa_curso is null
       and regexp_replace(unaccent(lower(replace(s.nome, '-', ' '))), '\s+', ' ', 'g') = regexp_replace(unaccent(lower(replace(c.nome, '-', ' '))), '\s+', ' ', 'g');
  end if;
end $$;
