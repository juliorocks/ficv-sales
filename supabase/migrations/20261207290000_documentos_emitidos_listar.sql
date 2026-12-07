-- Lista dos documentos emitidos (tela "Documentos emitidos"): busca por aluno/código, filtro de tipo, paginação.
-- Só quem edita aluno (admin, secretaria, coordenador). O conteúdo e o hash completos ficam fora da lista (peso); revogar é pela edge function.
CREATE OR REPLACE FUNCTION public.documentos_emitidos_listar(p_q text DEFAULT NULL, p_tipo text DEFAULT NULL, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_q text := NULLIF(trim(coalesce(p_q, '')), ''); r jsonb;
BEGIN
  IF NOT pode_editar_aluno() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  WITH f AS (
    SELECT * FROM documentos_emitidos d
    WHERE (p_tipo IS NULL OR d.tipo = p_tipo)
      AND (v_q IS NULL OR unaccent(lower(d.aluno_nome)) LIKE '%' || unaccent(lower(v_q)) || '%' OR replace(upper(d.codigo), '-', '') LIKE '%' || regexp_replace(upper(v_q), '[^A-Z0-9]', '', 'g') || '%')
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM f),
    'itens', coalesce((SELECT jsonb_agg(jsonb_build_object('codigo', x.codigo, 'tipo', x.tipo, 'aluno_id', x.aluno_id, 'aluno_nome', x.aluno_nome, 'curso', x.curso,
        'emitido_por', x.emitido_por_nome, 'emitido_em', x.emitido_em, 'ip', x.ip, 'revogado_em', x.revogado_em, 'revogado_motivo', x.revogado_motivo, 'hash', x.hash)
        ORDER BY x.emitido_em DESC)
      FROM (SELECT * FROM f ORDER BY emitido_em DESC LIMIT LEAST(GREATEST(p_limit, 1), 200) OFFSET GREATEST(p_offset, 0)) x), '[]'::jsonb)
  ) INTO r;
  RETURN r;
END $$;
GRANT EXECUTE ON FUNCTION public.documentos_emitidos_listar(text, text, integer, integer) TO authenticated;
