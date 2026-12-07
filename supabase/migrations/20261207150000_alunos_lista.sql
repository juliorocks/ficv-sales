-- Tela "Alunos": lista de quem está por trás de cada número do resumo (mesmas definições de alunos_resumo).
CREATE OR REPLACE FUNCTION public.alunos_lista(p_segmento text, p_q text DEFAULT NULL, p_limit int DEFAULT 50, p_offset int DEFAULT 0)
RETURNS TABLE(aluno_id integer, nome text, cpf text, ra text, celular text, email text, situacao text, curso text, total bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE q text := btrim(coalesce(p_q, ''));
BEGIN
  IF NOT pode_ver_prontuario() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  RETURN QUERY
  WITH base AS (
    SELECT a.aluno_id FROM ac_alunos a UNION SELECT m.aluno_id FROM sponte_matriculas m WHERE m.aluno_id IS NOT NULL
  ), principal AS (
    SELECT DISTINCT ON (m.aluno_id) m.aluno_id, m.situacao_id, m.situacao, m.nome_curso, m.celular, m.aluno
      FROM sponte_matriculas m WHERE m.aluno_id IS NOT NULL
     ORDER BY m.aluno_id,
              CASE m.situacao_id WHEN 1 THEN 1 WHEN 6 THEN 2 WHEN 5 THEN 3 WHEN 2 THEN 4 WHEN 3 THEN 5 ELSE 6 END,
              m.data_matricula DESC NULLS LAST
  ), vig AS (
    SELECT DISTINCT ON (m.aluno_id) m.aluno_id, m.nome_curso FROM sponte_matriculas m WHERE m.situacao_id = 1
     ORDER BY m.aluno_id, m.data_matricula DESC NULLS LAST
  ), t AS (
    SELECT b.aluno_id, coalesce(a.nome, p.aluno) AS nome, a.cpf, a.ra, coalesce(nullif(a.celular, ''), p.celular) AS celular,
           a.email, p.situacao, p.nome_curso AS curso, p.situacao_id, a.situacao AS cad_situacao, a.data_cadastro,
           (v.aluno_id IS NOT NULL) AS e_vig,
           (v.aluno_id IS NOT NULL AND unaccent(lower(coalesce(v.nome_curso, ''))) LIKE 'pos%') AS vig_pos
      FROM base b
      LEFT JOIN ac_alunos a ON a.aluno_id = b.aluno_id
      LEFT JOIN principal p ON p.aluno_id = b.aluno_id
      LEFT JOIN vig v ON v.aluno_id = b.aluno_id
  ), f AS (
    SELECT t.* FROM t
     WHERE CASE p_segmento
       WHEN 'total' THEN true
       WHEN 'ativo' THEN t.cad_situacao = 'Ativo'
       WHEN 'inativo' THEN t.cad_situacao IS DISTINCT FROM 'Ativo'
       WHEN 'vigentes' THEN t.situacao_id = 1
       WHEN 'vigentes_graduacao' THEN t.e_vig AND NOT t.vig_pos
       WHEN 'vigentes_pos' THEN t.vig_pos
       WHEN 'pre_matricula' THEN t.situacao_id = 6
       WHEN 'trancados' THEN t.situacao_id = 5
       WHEN 'pre_e_trancados' THEN t.situacao_id IN (5, 6)
       WHEN 'encerrados' THEN t.situacao_id = 2
       WHEN 'rescindidos' THEN t.situacao_id = 3
       WHEN 'cancelados' THEN t.situacao_id = 4
       WHEN 'cancelados_rescindidos' THEN t.situacao_id IN (3, 4)
       WHEN 'novos_30d' THEN t.data_cadastro >= current_date - 30
       WHEN 'vigentes_com_portal' THEN t.e_vig AND EXISTS (SELECT 1 FROM alunos x WHERE x.sponte_aluno_id = t.aluno_id)
       WHEN 'vigentes_inadimplentes' THEN t.e_vig AND EXISTS (SELECT 1 FROM sponte_parcelas s WHERE s.aluno_id = t.aluno_id AND s.situacao_parcela = 'Pendente' AND s.vencimento < current_date)
       WHEN 'vigentes_sem_email' THEN t.e_vig AND coalesce(btrim(t.email), '') = ''
       WHEN 'vigentes_sem_cpf' THEN t.e_vig AND coalesce(btrim(t.cpf), '') = ''
       ELSE false END
       AND (q = '' OR unaccent(lower(coalesce(t.nome, ''))) LIKE '%' || unaccent(lower(q)) || '%'
            OR (length(regexp_replace(q, '\D', '', 'g')) >= 4 AND regexp_replace(coalesce(t.cpf, ''), '\D', '', 'g') LIKE regexp_replace(q, '\D', '', 'g') || '%'))
  )
  SELECT f.aluno_id, f.nome, f.cpf, f.ra, f.celular, f.email, f.situacao, f.curso, count(*) OVER ()
    FROM f ORDER BY f.nome NULLS LAST LIMIT least(greatest(p_limit, 1), 6000) OFFSET greatest(p_offset, 0);
END $$;
GRANT EXECUTE ON FUNCTION public.alunos_lista(text, text, int, int) TO authenticated;
