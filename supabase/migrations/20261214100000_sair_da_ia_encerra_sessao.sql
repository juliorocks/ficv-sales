-- Lead que sai de "IA Atendendo" (arrastado no Kanban, botão, qualquer caminho) deixa de ser conduzido pela Vivi:
-- a sessão de IA era mantida ativa e os follow-ups automáticos seguiam saindo (caso Enzo, 2026-12-14).
CREATE OR REPLACE FUNCTION public.leads_saiu_da_ia() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE ai_lead_sessions
     SET status = 'handed_off', handoff_reason = COALESCE(handoff_reason, 'Lead tirado de IA Atendendo (movido para outra etapa)'),
         handed_off_at = now(), updated_at = now()
   WHERE lead_id = NEW.id AND status = 'active';
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_leads_saiu_da_ia ON public.leads;
CREATE TRIGGER trg_leads_saiu_da_ia AFTER UPDATE OF stage_id ON public.leads
  FOR EACH ROW WHEN (OLD.stage_id = 9 AND NEW.stage_id IS DISTINCT FROM 9)
  EXECUTE FUNCTION public.leads_saiu_da_ia();

-- sessões que já ficaram ativas com o lead fora da IA (exceto lead criado há menos de 1 h)
UPDATE ai_lead_sessions s
   SET status = 'handed_off', handoff_reason = 'Lead tirado de IA Atendendo (movido para outra etapa)', handed_off_at = now(), updated_at = now()
  FROM leads l
 WHERE l.id = s.lead_id AND s.status = 'active' AND l.stage_id <> 9 AND l.stage_entry_date < now() - interval '1 hour';
