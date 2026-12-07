-- Detalhe de cada parcela na ficha do aluno (clique na linha do Financeiro): conta de destino, ID no Sponte, bolsa,
-- sacado e baixa externa (Super Live/Guru). Comprovante não existe no Sponte: só o que o banco guarda.
CREATE OR REPLACE FUNCTION public.aluno_parcelas_detalhe(p_aluno_id integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT pode_ver_prontuario() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'conta_receber_id', p.conta_receber_id, 'numero', p.numero_parcela, 'situacao', p.situacao_parcela,
      'vencimento', p.vencimento, 'pagamento', p.data_pagamento, 'valor', p.valor_parcela, 'pago', p.valor_pago,
      'forma', p.forma_cobranca, 'categoria', p.categoria, 'bolsa', p.bolsa_associada, 'sacado', p.sacado,
      'conta_creditar', p.conta_creditar, 'sincronizado', p.synced_at,
      'baixa_externa', (SELECT jsonb_build_object('origem', b.origem, 'pedido', b.pedido_codigo, 'valor', b.valor, 'pago_em', b.pago_em, 'registrado', b.created_at)
                        FROM sponte_baixas_externas b WHERE b.conta_receber_id = p.conta_receber_id ORDER BY b.created_at DESC LIMIT 1)
    ) ORDER BY p.vencimento DESC)
    FROM sponte_parcelas p WHERE p.aluno_id = p_aluno_id AND p.situacao_parcela IN ('Quitada','Pendente','Renegociada')), '[]'::jsonb);
END $$;
GRANT EXECUTE ON FUNCTION public.aluno_parcelas_detalhe(integer) TO authenticated;
