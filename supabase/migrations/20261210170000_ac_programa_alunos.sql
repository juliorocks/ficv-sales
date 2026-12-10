-- Alunos de um cadastro de curso (ac_programas), via as turmas dele: lista para o Acadêmico > Cursos > Alunos.
create or replace function public.ac_programa_alunos(p_programa_id bigint)
returns table(aluno_id int, nome text, cpf text, ra text, celular text, email text, situacao text, situacao_id int, turma text, nome_curso text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.pode_ver_prontuario() then raise exception 'sem permissão'; end if;
  return query
  select m.aluno_id::int, coalesce(a.nome, m.aluno), a.cpf, a.ra, coalesce(nullif(a.celular, ''), m.celular), a.email,
         m.situacao, m.situacao_id::int, t.nome, m.nome_curso
    from ac_turmas t
    join sponte_matriculas m on m.turma_id = t.sponte_turma_id
    left join ac_alunos a on a.aluno_id = m.aluno_id
   where t.programa_id = p_programa_id and m.aluno_id is not null
   order by case m.situacao_id when 1 then 1 when 6 then 2 when 5 then 3 when 2 then 4 else 5 end, coalesce(a.nome, m.aluno);
end $$;
grant execute on function public.ac_programa_alunos(bigint) to authenticated;
