-- Matrícula interna → lead no Kanban do Comercial.
-- Quem começa a matrícula no site e não paga aparece em Entrada (sem dono) para a equipe acompanhar;
-- ao confirmar o pagamento o card vai para Matriculado. Lead de outra pessoa não é movido para trás nem reatribuído.
INSERT INTO lead_sources (id, name, icon, color)
SELECT (SELECT coalesce(max(id), 0) + 1 FROM lead_sources), 'Matrícula online', 'ClipboardList', '#16a34a'
WHERE NOT EXISTS (SELECT 1 FROM lead_sources WHERE name = 'Matrícula online');

CREATE OR REPLACE FUNCTION public.mat_matricula_para_lead() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_digits text := regexp_replace(coalesce(NEW.aluno->>'telefone', ''), '\D', '', 'g');
  v_email text := nullif(lower(trim(coalesce(NEW.aluno->>'email', ''))), '');
  v_id bigint;
  v_stage int;
  v_oferta text;
  v_curso int;
  v_src int;
  v_msg text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status = OLD.status THEN RETURN NEW; END IF;
  IF NEW.status NOT IN ('aguardando_aceite', 'aguardando_pagamento', 'ativa') THEN RETURN NEW; END IF;

  IF length(v_digits) IN (10, 11) THEN v_digits := '55' || v_digits; END IF;
  IF length(v_digits) < 12 THEN v_digits := NULL; END IF;

  SELECT nome INTO v_oferta FROM mat_ofertas WHERE id = NEW.oferta_id;
  v_msg := CASE NEW.status
    WHEN 'aguardando_aceite' THEN 'Começou a matrícula online e ainda não assinou o contrato'
    WHEN 'aguardando_pagamento' THEN 'Assinou o contrato da matrícula online e falta o pagamento'
    ELSE 'Pagamento da matrícula online confirmado' END;
  v_msg := to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') || ' · ' || v_msg
           || ' (matrícula ' || NEW.numero || ', ' || coalesce(v_oferta, 'curso') || ')';

  IF NEW.lead_id IS NOT NULL AND EXISTS (SELECT 1 FROM leads WHERE id = NEW.lead_id) THEN
    v_id := NEW.lead_id;
  ELSE
    IF v_digits IS NOT NULL THEN
      SELECT id INTO v_id FROM leads
       WHERE right(regexp_replace(coalesce(telefone, ''), '\D', '', 'g'), 8) = right(v_digits, 8)
       ORDER BY id DESC LIMIT 1;
    END IF;
    IF v_id IS NULL AND v_email IS NOT NULL THEN
      SELECT id INTO v_id FROM leads WHERE lower(email) = v_email ORDER BY id DESC LIMIT 1;
    END IF;
  END IF;

  IF v_id IS NULL THEN
    SELECT id INTO v_curso FROM courses WHERE lower(name) = lower(coalesce(v_oferta, '')) LIMIT 1;
    SELECT id INTO v_src FROM lead_sources WHERE name = 'Matrícula online' LIMIT 1;
    -- sem preferred_contact: o gatilho da Vivi manda saudação para lead novo com 'whatsapp'
    INSERT INTO leads (nome_completo, telefone, email, curso_interesse, curso_interesse_nome, fonte_lead, source_id,
                       observacoes, stage_id, stage_entry_date, data_entrada, temperatura, from_marketing_form)
    VALUES (NEW.aluno->>'nome', v_digits, v_email, v_curso, v_oferta, 'Matrícula online', v_src,
            v_msg, CASE WHEN NEW.status = 'ativa' THEN 6 ELSE 1 END, now(), now(), 'quente', false)
    RETURNING id INTO v_id;
  ELSE
    SELECT stage_id INTO v_stage FROM leads WHERE id = v_id;
    UPDATE leads SET observacoes = concat_ws(E'\n', nullif(observacoes, ''), v_msg),
                     stage_id = CASE WHEN NEW.status = 'ativa' THEN 6 ELSE stage_id END,
                     stage_entry_date = CASE WHEN NEW.status = 'ativa' AND v_stage <> 6 THEN now() ELSE stage_entry_date END
     WHERE id = v_id;
  END IF;

  IF NEW.lead_id IS DISTINCT FROM v_id THEN
    UPDATE mat_matriculas SET lead_id = v_id WHERE id = NEW.id;
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'mat_matricula_para_lead: %', SQLERRM;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_mat_matricula_para_lead ON public.mat_matriculas;
CREATE TRIGGER trg_mat_matricula_para_lead AFTER INSERT OR UPDATE OF status ON public.mat_matriculas
  FOR EACH ROW EXECUTE FUNCTION public.mat_matricula_para_lead();
