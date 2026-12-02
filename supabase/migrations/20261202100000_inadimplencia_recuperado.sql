-- Recuperado na inadimplência: parcela que venceu e foi paga DEPOIS do vencimento (pagamento em atraso).
-- Só vencimentos de 2026 em diante (antes disso o espelho só trouxe parcela paga, sem as pendentes).
-- "regua" = o aluno recebeu cobrança de atraso da régua (WhatsApp enviado depois do vencimento e até o dia do pagamento).
CREATE OR REPLACE FUNCTION public.inadimplencia_recuperado()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE r jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin','agent','secretaria','coordenador')) THEN
    RAISE EXCEPTION 'sem permissão';
  END IF;

  WITH mat AS (
    SELECT DISTINCT ON (aluno_id) aluno_id, aluno, nome_turma, nome_curso, (situacao_id = 1) AS vigente
    FROM sponte_matriculas
    ORDER BY aluno_id, (situacao_id = 1) DESC, data_matricula DESC NULLS LAST
  ), env AS (
    SELECT aluno_id, conta_receber_id, numero_parcela, (created_at AT TIME ZONE 'America/Sao_Paulo')::date AS dia
    FROM regua_cobranca_envios WHERE status = 'enviado'
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'aluno_id', p.aluno_id,
    'nome', coalesce(m.aluno, p.sacado),
    'turma', m.nome_turma,
    'curso', m.nome_curso,
    'vigente', coalesce(m.vigente, false),
    'vencimento', p.vencimento,
    'pagamento', p.data_pagamento,
    'valor', p.valor_parcela,
    'pago', p.valor_pago,
    'forma', p.forma_cobranca,
    'categoria', p.categoria,
    'regua', EXISTS (
      SELECT 1 FROM env e
      WHERE e.aluno_id = p.aluno_id AND e.dia > p.vencimento AND e.dia <= p.data_pagamento
        AND (e.conta_receber_id IS NULL OR (e.conta_receber_id = p.conta_receber_id AND e.numero_parcela IS NOT DISTINCT FROM p.numero_parcela)))
  ) ORDER BY p.data_pagamento DESC), '[]'::jsonb)
  INTO r
  FROM sponte_parcelas p LEFT JOIN mat m ON m.aluno_id = p.aluno_id
  WHERE p.situacao_parcela = 'Quitada' AND p.aluno_id IS NOT NULL
    AND p.vencimento >= DATE '2026-01-01' AND p.data_pagamento > p.vencimento;
  RETURN r;
END $function$;

REVOKE ALL ON FUNCTION public.inadimplencia_recuperado() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.inadimplencia_recuperado() TO authenticated;
