-- Vigia: cliente esperando em "IA Atendendo" sem resposta da IA nem de atendente por mais de 30 min vai para a Entrada
-- (mantém o dono). Rede de segurança contra qualquer falha da IA/webhook (caso 18–21/12: 5 leads parados por 3 dias).
CREATE OR REPLACE FUNCTION public.ia_sem_resposta_vigia() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN
    SELECT l.id FROM leads l
    WHERE l.stage_id = 9
      AND COALESCE((SELECT w.origin FROM widechat_messages w WHERE w.lead_id = l.id AND w.interno = false AND w.provider IN ('vivaconnect','email')
                    ORDER BY w.created_at DESC LIMIT 1), 'channel') = 'channel'
      AND COALESCE((SELECT max(w.created_at) FROM widechat_messages w WHERE w.lead_id = l.id AND w.interno = false AND w.origin = 'channel'), l.stage_entry_date) < now() - interval '30 minutes'
      AND l.stage_entry_date < now() - interval '30 minutes'
      AND NOT EXISTS (SELECT 1 FROM vivaconnect_outbox o WHERE o.lead_id = l.id AND o.status IN ('queued','sending') AND o.created_at > now() - interval '2 hours')
  LOOP
    UPDATE ai_lead_sessions SET status = 'handed_off', handed_off_at = now(), updated_at = now(), handoff_reason = 'Vigia: cliente sem resposta da IA'
      WHERE lead_id = r.id AND status = 'active';
    UPDATE leads SET stage_id = 1, stage_entry_date = now(), updated_at = now() WHERE id = r.id AND stage_id = 9;
    INSERT INTO lead_notes (lead_id, note, created_at) VALUES (r.id, '⚠️ Cliente esperando resposta em IA Atendendo há mais de 30 min sem a IA responder: passado para a Entrada (vigia automático).', now());
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.ia_sem_resposta_vigia() FROM PUBLIC, anon, authenticated;
SELECT cron.schedule('ia-sem-resposta-vigia', '*/10 * * * *', 'select public.ia_sem_resposta_vigia()');
