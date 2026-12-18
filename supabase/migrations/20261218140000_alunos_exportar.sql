-- Alunos: seleção por filtros (situação, nível, semestre, curso/turma, e-mail, Portal, inadimplência) e exportação em CSV.
-- Uma linha por ALUNO (a matrícula que casou com o filtro, a mais relevante). Só admin, secretaria e coordenador.

CREATE OR REPLACE FUNCTION public.alunos_filtros_opcoes() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
BEGIN
  IF NOT pode_editar_aluno() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  RETURN jsonb_build_object('turmas', coalesce((
    SELECT jsonb_agg(jsonb_build_object('turma', t.turma, 'alunos', t.vig, 'pos', t.pos) ORDER BY t.turma)
      FROM (SELECT m.nome_turma AS turma, count(DISTINCT m.aluno_id) FILTER (WHERE m.situacao_id = 1) AS vig,
                   bool_or(unaccent(lower(coalesce(m.nome_curso, '') || ' ' || m.nome_turma)) ~ '(^|[^a-z])pos([^a-z]|$)') AS pos
              FROM sponte_matriculas m
             WHERE m.nome_turma IS NOT NULL AND (m.situacao_id = 1 OR m.data_matricula >= date '2025-01-01')
             GROUP BY m.nome_turma) t), '[]'::jsonb));
END $$;
GRANT EXECUTE ON FUNCTION public.alunos_filtros_opcoes() TO authenticated;

CREATE OR REPLACE FUNCTION public.alunos_exportar(p_f jsonb) RETURNS TABLE(
  aluno_id integer, nome text, email text, celular text, cpf text, ra text, curso text, turma text, situacao text,
  data_matricula date, portal boolean, inadimplente boolean, total bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  v_sit int[] := coalesce(ARRAY(SELECT jsonb_array_elements_text(p_f->'situacoes'))::int[], ARRAY[1]);
  v_turmas text[] := coalesce(ARRAY(SELECT jsonb_array_elements_text(p_f->'turmas')), ARRAY[]::text[]);
  v_nivel text := nullif(p_f->>'nivel', '');
  v_sem text := nullif(btrim(p_f->>'semestre'), '');
  v_termo text := nullif(btrim(p_f->>'termo'), '');
  v_ativo boolean := (p_f->>'cadastro_ativo')::boolean;
  v_email boolean := coalesce((p_f->>'so_com_email')::boolean, false);
  v_portal text := nullif(p_f->>'portal', '');
  v_inad text := nullif(p_f->>'inadimplencia', '');
  v_de date := nullif(p_f->>'matricula_de', '')::date;
  v_ate date := nullif(p_f->>'matricula_ate', '')::date;
  v_n int;
BEGIN
  IF NOT pode_editar_aluno() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  IF cardinality(v_sit) = 0 THEN v_sit := ARRAY[1]; END IF;
  RETURN QUERY
  WITH m AS (
    SELECT DISTINCT ON (x.aluno_id) x.aluno_id, x.nome_curso, x.nome_turma, x.situacao, x.celular AS m_cel, x.aluno AS m_nome, x.data_matricula
      FROM sponte_matriculas x
     WHERE x.aluno_id IS NOT NULL AND x.situacao_id = ANY (v_sit)
       AND (v_nivel IS NULL OR (v_nivel = 'pos') = (unaccent(lower(coalesce(x.nome_curso, '') || ' ' || coalesce(x.nome_turma, ''))) ~ '(^|[^a-z])pos([^a-z]|$)'))
       AND (v_sem IS NULL OR x.nome_turma ILIKE '%' || v_sem || '%')
       AND (v_termo IS NULL OR unaccent(lower(coalesce(x.nome_turma, '') || ' ' || coalesce(x.nome_curso, ''))) LIKE '%' || unaccent(lower(v_termo)) || '%')
       AND (cardinality(v_turmas) = 0 OR x.nome_turma = ANY (v_turmas))
       AND (v_de IS NULL OR x.data_matricula >= v_de) AND (v_ate IS NULL OR x.data_matricula <= v_ate)
     ORDER BY x.aluno_id, x.data_matricula DESC NULLS LAST
  ), t AS (
    SELECT m.aluno_id, coalesce(a.nome, m.m_nome) AS nome, coalesce(nullif(btrim(a.email), ''), nullif(btrim(p.email), '')) AS email,
           coalesce(nullif(a.celular, ''), m.m_cel) AS celular, a.cpf, a.ra, m.nome_curso AS curso, m.nome_turma AS turma, m.situacao,
           m.data_matricula, (p.id IS NOT NULL) AS portal, a.situacao AS cad,
           EXISTS (SELECT 1 FROM sponte_parcelas s WHERE s.aluno_id = m.aluno_id AND s.situacao_parcela = 'Pendente' AND s.vencimento < current_date) AS inad
      FROM m LEFT JOIN ac_alunos a ON a.aluno_id = m.aluno_id LEFT JOIN alunos p ON p.sponte_aluno_id = m.aluno_id
  ), f AS (
    SELECT t.* FROM t
     WHERE (v_ativo IS NULL OR (t.cad = 'Ativo') = v_ativo)
       AND (NOT v_email OR t.email IS NOT NULL)
       AND (v_portal IS NULL OR (v_portal = 'com') = t.portal)
       AND (v_inad IS NULL OR (v_inad = 'inadimplentes') = t.inad)
  ), c AS (SELECT count(*) AS n FROM f)
  SELECT f.aluno_id, f.nome, f.email, f.celular, f.cpf, f.ra, f.curso, f.turma, f.situacao, f.data_matricula, f.portal, f.inad, c.n
    FROM f, c ORDER BY f.nome LIMIT 30000;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  INSERT INTO audit_logs (user_id, action, details) VALUES (auth.uid(), 'alunos_exportar', jsonb_build_object('filtros', p_f, 'linhas', v_n));
END $$;
GRANT EXECUTE ON FUNCTION public.alunos_exportar(jsonb) TO authenticated;
