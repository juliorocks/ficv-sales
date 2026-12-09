-- Chamado enviado da Secretaria para o Comercial vira LEAD na Entrada (com o histórico do chamado)
-- e o chamado é encerrado ('fechado': não manda e-mail nem NPS ao aluno). Só service role.
INSERT INTO lead_sources (id, name) SELECT (SELECT max(id) + 1 FROM lead_sources), 'Secretaria' WHERE NOT EXISTS (SELECT 1 FROM lead_sources WHERE name = 'Secretaria');

CREATE OR REPLACE FUNCTION public.ticket_enviar_comercial(p_ticket_id bigint, p_user uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  t tickets%ROWTYPE;
  a alunos%ROWTYPE;
  v_digits text;
  v_id bigint;
  v_criado boolean := false;
  v_stage int;
  v_owner uuid;
  v_nova int;
  v_src int;
  v_curso int;
  v_agente text;
  v_hist text;
  v_acao text;
BEGIN
  SELECT * INTO t FROM tickets WHERE id = p_ticket_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Chamado não encontrado'; END IF;
  IF t.aluno_id IS NOT NULL THEN SELECT * INTO a FROM alunos WHERE id = t.aluno_id; END IF;
  SELECT coalesce(full_name, 'Equipe FICV') INTO v_agente FROM profiles WHERE id = p_user;
  v_agente := coalesce(v_agente, 'Equipe FICV');

  v_digits := regexp_replace(coalesce(a.telefone, ''), '\D', '', 'g');
  IF length(v_digits) IN (10, 11) THEN v_digits := '55' || v_digits; END IF;
  IF length(v_digits) < 12 THEN v_digits := NULL; END IF;

  -- lead já ligado ao chamado, ou achado pelo vínculo do Sponte, telefone (8 últimos dígitos) ou e-mail
  IF t.lead_id IS NOT NULL AND EXISTS (SELECT 1 FROM leads WHERE id = t.lead_id) THEN v_id := t.lead_id; END IF;
  IF v_id IS NULL AND a.sponte_aluno_id IS NOT NULL THEN
    SELECT id INTO v_id FROM leads WHERE sponte_aluno_id = a.sponte_aluno_id ORDER BY id DESC LIMIT 1;
  END IF;
  IF v_id IS NULL AND v_digits IS NOT NULL THEN
    SELECT id INTO v_id FROM leads
     WHERE right(regexp_replace(coalesce(telefone, ''), '\D', '', 'g'), 8) = right(v_digits, 8) ORDER BY id DESC LIMIT 1;
  END IF;
  IF v_id IS NULL AND coalesce(t.aluno_email, '') <> '' THEN
    SELECT id INTO v_id FROM leads WHERE lower(email) = lower(t.aluno_email) ORDER BY id DESC LIMIT 1;
  END IF;

  IF v_id IS NULL THEN
    SELECT id INTO v_src FROM lead_sources WHERE name = 'Secretaria' LIMIT 1;
    v_curso := t.curso_id;
    -- sem preferred_contact: o gatilho da Vivi manda saudação para lead novo com 'whatsapp'
    INSERT INTO leads (nome_completo, telefone, email, curso_interesse, curso_interesse_nome, fonte_lead, source_id, perfil,
                       observacoes, stage_id, stage_entry_date, data_entrada, temperatura, from_marketing_form)
    VALUES (coalesce(t.aluno_nome, a.nome, 'Aluno'), v_digits, nullif(coalesce(t.aluno_email, a.email), ''), v_curso, t.curso_nome,
            'Secretaria', v_src, CASE WHEN t.aluno_id IS NOT NULL THEN 'aluno' END,
            'Veio da Secretaria (chamado ' || t.protocolo || '): ' || t.titulo, 1, now(), now(), 'morno', false)
    RETURNING id INTO v_id;
    v_criado := true;
    v_acao := 'criado na Entrada';
    INSERT INTO audit_logs (user_id, action, details)
    VALUES (p_user, 'lead_created', jsonb_build_object('lead_id', v_id, 'origem', 'secretaria', 'ticket_id', t.id));
  ELSE
    SELECT stage_id, assigned_to_id INTO v_stage, v_owner FROM leads WHERE id = v_id;
    v_nova := NULL;
    IF v_owner IS NULL AND (v_stage IS NULL OR v_stage IN (2, 8, 9, 10)) THEN v_nova := 1;       -- fila compartilhada da Entrada
    ELSIF v_owner IS NOT NULL AND v_stage IN (8, 9, 10) THEN v_nova := 2;                          -- reabre com o dono (Em Contato)
    END IF;
    IF v_nova IS NOT NULL THEN
      IF v_stage = 9 THEN
        UPDATE ai_lead_sessions SET status = 'handed_off' WHERE lead_id = v_id AND status = 'active';
      END IF;
      UPDATE leads SET stage_id = v_nova, stage_entry_date = now(), updated_at = now() WHERE id = v_id;
      v_acao := CASE WHEN v_nova = 1 THEN 'movido para a Entrada' ELSE 'reaberto em Em Contato com o atendente' END;
    ELSE
      v_acao := 'já estava no Kanban (etapa mantida)';
    END IF;
  END IF;

  -- histórico do chamado (visível ao aluno e interno) como nota do lead
  SELECT string_agg('[' || to_char(m.created_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM HH24:MI') || '] '
                    || CASE WHEN m.interno THEN '(nota interna) ' ELSE '' END || m.autor_nome || ': ' || m.conteudo,
                    E'\n' ORDER BY m.created_at)
    INTO v_hist
    FROM (SELECT * FROM ticket_messages WHERE ticket_id = t.id AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 40) m;
  INSERT INTO lead_notes (lead_id, note, created_by, created_at)
  VALUES (v_id, '📨 Veio da Secretaria: chamado ' || t.protocolo || ' (' || t.titulo || '), enviado por ' || v_agente || E'.\n\n'
                || coalesce('Histórico do chamado:' || E'\n' || v_hist, 'Chamado sem mensagens.'), p_user, now());

  INSERT INTO ticket_messages (ticket_id, autor_id, autor_nome, autor_role, conteudo, interno)
  VALUES (t.id, p_user, v_agente, 'agent', '➡️ Enviado ao Comercial por ' || v_agente || ': lead #' || v_id || ' ' || v_acao
          || '. Chamado encerrado aqui; o atendimento segue no Kanban.', true);
  UPDATE tickets SET status = 'fechado', lead_id = v_id, atendente_id = NULL WHERE id = t.id;

  RETURN jsonb_build_object('lead_id', v_id, 'criado', v_criado, 'acao', v_acao);
END $function$;

REVOKE ALL ON FUNCTION public.ticket_enviar_comercial(bigint, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ticket_enviar_comercial(bigint, uuid) TO service_role;
