-- Alerta de cliente esperando resposta: minutos de expediente (seg–sex 8h–17h30, Brasília) entre dois instantes
CREATE OR REPLACE FUNCTION public.minutos_uteis(a timestamptz, b timestamptz) RETURNS numeric
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE d date; total numeric := 0; abre timestamptz; fecha timestamptz;
BEGIN
  IF b <= a THEN RETURN 0; END IF;
  FOR d IN SELECT generate_series((a AT TIME ZONE 'America/Sao_Paulo')::date, LEAST((b AT TIME ZONE 'America/Sao_Paulo')::date, (a AT TIME ZONE 'America/Sao_Paulo')::date + 31), interval '1 day')::date LOOP
    IF extract(isodow FROM d) >= 6 THEN CONTINUE; END IF;
    abre := (d + time '08:00') AT TIME ZONE 'America/Sao_Paulo';
    fecha := (d + time '17:30') AT TIME ZONE 'America/Sao_Paulo';
    total := total + GREATEST(0, extract(epoch FROM LEAST(b, fecha) - GREATEST(a, abre)) / 60);
  END LOOP;
  RETURN total;
END $$;

-- Leads do atendente (e da fila sem dono) com fala do cliente sem resposta há mais de p_minutos de expediente.
-- Não conta agradecimento/"ok"/"agora não" (não pedem resposta) nem lead com IA ativa (a view já exclui).
CREATE OR REPLACE FUNCTION public.respostas_atrasadas(p_minutos integer DEFAULT 30)
RETURNS TABLE (lead_id integer, nome text, assigned_to_id uuid, sem_dono boolean, minutos integer, ultima text, pergunta boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT is_staff() THEN RETURN; END IF;
  RETURN QUERY
  SELECT l.id, l.nome_completo, l.assigned_to_id, l.assigned_to_id IS NULL,
         round(minutos_uteis(p.last_inbound_at, now()))::integer, left(regexp_replace(u.message, '\s+', ' ', 'g'), 120), position('?' in u.message) > 0
  FROM lead_pending_replies p
  JOIN leads l ON l.id = p.lead_id
  JOIN LATERAL (SELECT w.message FROM widechat_messages w WHERE w.lead_id = l.id AND w.origin = 'channel' AND NOT w.interno ORDER BY w.created_at DESC LIMIT 1) u ON true
  WHERE (l.assigned_to_id = v_uid OR l.assigned_to_id IS NULL OR is_admin())
    AND minutos_uteis(p.last_inbound_at, now()) >= p_minutos
    AND p.last_inbound_at > now() - interval '3 days'
    AND coalesce(u.message, '') <> ''
    AND NOT (length(u.message) <= 90 AND position('?' in u.message) = 0
             AND lower(unaccent(regexp_replace(u.message, '[^[:alnum:] ]', ' ', 'g'))) ~ '^\s*(ok+|okay|certo|certinho|combinado|blz|beleza|entendi|entendido|obrigad[oa]s?|muito obrigad[oa]s?|valeu|show|perfeito|otimo|legal|agora nao|nao agora|vou (avaliar|analisar|ver|pensar)|qualquer coisa)')
  ORDER BY p.last_inbound_at;
END $$;
REVOKE ALL ON FUNCTION public.respostas_atrasadas(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respostas_atrasadas(integer) TO authenticated;
