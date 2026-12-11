-- Acrescenta a data da matrícula à lista de alunos do curso (muda o tipo de retorno: precisa recriar).
drop function if exists public.ac_programas_alunos(bigint[]);
create function public.ac_programas_alunos(p_ids bigint[])
returns table(aluno_id int, nome text, cpf text, ra text, celular text, email text, situacao text, situacao_id int, cad_situacao text,
              turma text, semestre text, periodo text, programa text, data_matricula date)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.pode_ver_prontuario() then raise exception 'sem permissão'; end if;
  return query
  select m.aluno_id::int, coalesce(a.nome, m.aluno), a.cpf, a.ra, coalesce(nullif(a.celular, ''), m.celular), a.email,
         m.situacao, m.situacao_id::int, a.situacao, t.nome, t.semestre, t.periodo, p.nome, m.data_matricula
    from ac_turmas t
    join ac_programas p on p.id = t.programa_id
    join sponte_matriculas m on m.turma_id = t.sponte_turma_id
    left join ac_alunos a on a.aluno_id = m.aluno_id
   where t.programa_id = any(p_ids) and m.aluno_id is not null
   order by case m.situacao_id when 1 then 1 when 6 then 2 when 5 then 3 when 2 then 4 else 5 end, coalesce(a.nome, m.aluno);
end $$;
grant execute on function public.ac_programas_alunos(bigint[]) to authenticated;
