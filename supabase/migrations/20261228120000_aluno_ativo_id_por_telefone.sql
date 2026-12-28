-- aluno (AlunoID do Sponte) com matrícula Vigente/Pré pelo telefone; usado pelo webhook para abrir atendimento sozinho
CREATE OR REPLACE FUNCTION public.aluno_ativo_id_por_telefone(p_phone text)
RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH d AS (SELECT public.phone_ddd8(p_phone) AS key, right(regexp_replace(coalesce(p_phone,''),'\D','','g'), 8) AS fim)
  SELECT sm.aluno_id::bigint
    FROM sponte_matriculas sm, d
   WHERE d.key IS NOT NULL
     AND sm.situacao_id IN (1, 6)
     AND sm.aluno_id IS NOT NULL
     AND (public.phone_ddd8(sm.celular) = d.key OR public.phone_sem_ddd8(sm.celular) = d.fim)
   ORDER BY (sm.situacao_id = 1) DESC, sm.data_matricula DESC NULLS LAST
   LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.aluno_ativo_id_por_telefone(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aluno_ativo_id_por_telefone(text) TO service_role;
