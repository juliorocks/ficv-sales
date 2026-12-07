-- Recepção: busca de aluno para preencher o pré-cadastro. Devolve só o necessário (sem CPF, notas ou financeiro).
CREATE OR REPLACE FUNCTION public.recepcao_buscar_aluno(p_q text)
RETURNS TABLE(aluno_id integer, nome text, situacao text, curso text, celular text, email text, cidade text, ra text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE q text := btrim(coalesce(p_q, '')); dig text := regexp_replace(q, '\D', '', 'g');
BEGIN
  IF NOT (public.is_recepcao() OR public.pode_ver_pre_cadastros()) THEN RAISE EXCEPTION 'sem permissão'; END IF;
  IF length(q) < 3 THEN RETURN; END IF;
  RETURN QUERY
  WITH cand AS (
    SELECT a.aluno_id FROM ac_alunos a
     WHERE unaccent(lower(a.nome)) LIKE '%' || unaccent(lower(q)) || '%'
        OR (length(dig) >= 4 AND (regexp_replace(coalesce(a.cpf, ''), '\D', '', 'g') LIKE dig || '%' OR a.ra = dig OR a.aluno_id::text = dig))
    UNION
    SELECT m.aluno_id FROM sponte_matriculas m
     WHERE m.aluno_id IS NOT NULL AND unaccent(lower(m.aluno)) LIKE '%' || unaccent(lower(q)) || '%'
  )
  SELECT c.aluno_id, coalesce(a.nome, p.aluno), p.situacao, p.nome_curso,
         coalesce(nullif(a.celular, ''), nullif(a.telefone, ''), p.celular), nullif(a.email, ''),
         nullif(concat_ws(' / ', nullif(a.cidade, ''), nullif(a.bairro, '')), ''), a.ra
    FROM cand c
    LEFT JOIN ac_alunos a ON a.aluno_id = c.aluno_id
    LEFT JOIN LATERAL (SELECT m.aluno, m.situacao, m.nome_curso, m.celular, m.situacao_id FROM sponte_matriculas m WHERE m.aluno_id = c.aluno_id
                        ORDER BY CASE m.situacao_id WHEN 1 THEN 1 WHEN 6 THEN 2 WHEN 5 THEN 3 WHEN 2 THEN 4 ELSE 5 END, m.data_matricula DESC NULLS LAST LIMIT 1) p ON true
   ORDER BY CASE p.situacao_id WHEN 1 THEN 1 WHEN 6 THEN 2 WHEN 5 THEN 2 WHEN 2 THEN 2 ELSE 3 END, 2
   LIMIT 8;
END $$;
GRANT EXECUTE ON FUNCTION public.recepcao_buscar_aluno(text) TO authenticated;
