-- Revisão do histórico anterior: nomes que não casaram sozinhos (ambíguos ou sem casamento) para a secretaria ligar a um aluno
-- ou ignorar. Agrupa por nome normalizado (sem acento, sem ponto final, caixa igual), valendo para todas as fontes.

CREATE OR REPLACE FUNCTION public.legado_revisao_listar()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT pode_editar_aluno() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  RETURN COALESCE((
    WITH base AS (
      SELECT h.*, trim(regexp_replace(lower(public.unaccent(h.nome_origem)), '[^a-z ]', ' ', 'g')) AS nn
      FROM public.ac_historico_legado h
      WHERE h.aluno_id IS NULL AND h.match_tipo IN ('ambiguo', 'sem_match')),
    g AS (
      SELECT nn, min(nome_origem) AS nome, min(match_tipo) AS motivo, count(*) AS linhas,
             array_agg(DISTINCT fonte) AS fontes, min(ano) AS ano_min, max(ano) AS ano_max,
             array_agg(DISTINCT coalesce(curso, turma)) FILTER (WHERE coalesce(curso, turma) IS NOT NULL) AS cursos,
             (SELECT array_agg(DISTINCT x) FROM base b2, unnest(b2.sugestao_alunos) x WHERE b2.nn = base.nn) AS cand
      FROM base GROUP BY nn)
    SELECT jsonb_agg(jsonb_build_object(
      'nome', g.nome, 'motivo', g.motivo, 'linhas', g.linhas, 'fontes', g.fontes, 'ano_min', g.ano_min, 'ano_max', g.ano_max, 'cursos', g.cursos,
      'sugestoes', COALESCE((SELECT jsonb_agg(jsonb_build_object('aluno_id', a.aluno_id, 'nome', a.nome, 'ra', a.ra, 'cpf', a.cpf, 'situacao', a.situacao,
          'cursos', (SELECT array_agg(DISTINCT m.nome_curso) FROM public.sponte_matriculas m WHERE m.aluno_id = a.aluno_id))
          ORDER BY a.aluno_id) FROM public.ac_alunos a WHERE a.aluno_id = ANY (g.cand)), '[]'::jsonb)) ORDER BY g.motivo, g.nome)
    FROM g), '[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.legado_revisao_ligar(p_nome text, p_aluno_id integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer; k text := trim(regexp_replace(lower(public.unaccent(p_nome)), '[^a-z ]', ' ', 'g'));
BEGIN
  IF NOT pode_editar_aluno() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.ac_alunos WHERE aluno_id = p_aluno_id) THEN RAISE EXCEPTION 'aluno não encontrado'; END IF;
  UPDATE public.ac_historico_legado SET aluno_id = p_aluno_id, match_tipo = 'manual', sugestao_alunos = NULL
  WHERE aluno_id IS NULL AND match_tipo IN ('ambiguo', 'sem_match', 'ignorado')
    AND trim(regexp_replace(lower(public.unaccent(nome_origem)), '[^a-z ]', ' ', 'g')) = k;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.legado_revisao_ignorar(p_nome text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer; k text := trim(regexp_replace(lower(public.unaccent(p_nome)), '[^a-z ]', ' ', 'g'));
BEGIN
  IF NOT pode_editar_aluno() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  UPDATE public.ac_historico_legado SET match_tipo = 'ignorado'
  WHERE aluno_id IS NULL AND match_tipo IN ('ambiguo', 'sem_match')
    AND trim(regexp_replace(lower(public.unaccent(nome_origem)), '[^a-z ]', ' ', 'g')) = k;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

GRANT EXECUTE ON FUNCTION public.legado_revisao_listar() TO authenticated;
GRANT EXECUTE ON FUNCTION public.legado_revisao_ligar(text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.legado_revisao_ignorar(text) TO authenticated;
