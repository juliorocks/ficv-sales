-- Pré-cadastro da recepção → lead do Comercial (Entrada, sem dono) + aviso em tempo real.
INSERT INTO lead_sources (id, name, icon, color)
SELECT 12, 'Recepção', 'UserPlus', '#0ea5e9'
WHERE NOT EXISTS (SELECT 1 FROM lead_sources WHERE name = 'Recepção');

CREATE OR REPLACE FUNCTION public.pre_cadastro_enviar_comercial(p_id bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  p pre_cadastros%ROWTYPE;
  v_digits text;
  v_lead record;
  v_id bigint;
  v_criado boolean := false;
  v_curso int;
  v_src int;
  v_obs text;
BEGIN
  IF v_uid IS NULL OR NOT public.pode_ver_pre_cadastros() THEN
    RAISE EXCEPTION 'Sem acesso' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO p FROM pre_cadastros WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pré-cadastro não encontrado'; END IF;

  v_digits := regexp_replace(coalesce(p.telefone, ''), '\D', '', 'g');
  IF length(v_digits) IN (10, 11) THEN v_digits := '55' || v_digits; END IF;
  IF length(v_digits) < 12 THEN v_digits := NULL; END IF;

  IF p.lead_id IS NOT NULL AND EXISTS (SELECT 1 FROM leads WHERE id = p.lead_id) THEN
    v_id := p.lead_id;
  ELSE
    IF v_digits IS NOT NULL THEN
      SELECT id INTO v_lead FROM leads
       WHERE right(regexp_replace(coalesce(telefone, ''), '\D', '', 'g'), 8) = right(v_digits, 8)
       ORDER BY id DESC LIMIT 1;
      v_id := v_lead.id;
    END IF;
    IF v_id IS NULL AND p.email IS NOT NULL THEN
      SELECT id INTO v_id FROM leads WHERE lower(email) = lower(p.email) ORDER BY id DESC LIMIT 1;
    END IF;
    IF v_id IS NULL THEN
      SELECT id INTO v_curso FROM courses WHERE name = p.curso_interesse LIMIT 1;
      SELECT id INTO v_src FROM lead_sources WHERE name = 'Recepção' LIMIT 1;
      v_obs := concat_ws(E'\n', 'Veio pela recepção em ' || to_char(p.created_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'),
                         CASE WHEN p.nivel IS NOT NULL THEN 'Nível: ' || p.nivel END,
                         CASE WHEN p.motivo IS NOT NULL THEN 'Motivo: ' || p.motivo END,
                         CASE WHEN p.cidade IS NOT NULL THEN 'Cidade: ' || p.cidade END,
                         CASE WHEN p.como_conheceu IS NOT NULL THEN 'Como conheceu: ' || p.como_conheceu END,
                         p.observacoes);
      -- sem preferred_contact: o gatilho da Vivi manda saudação para lead novo com 'whatsapp'
      INSERT INTO leads (nome_completo, telefone, email, curso_interesse, curso_interesse_nome, fonte_lead, source_id,
                         observacoes, stage_id, stage_entry_date, data_entrada, temperatura, from_marketing_form)
      VALUES (p.nome, v_digits, p.email, v_curso, p.curso_interesse, 'Recepção', v_src,
              v_obs, 1, now(), now(), 'morno', false)
      RETURNING id INTO v_id;
      v_criado := true;
      INSERT INTO audit_logs (user_id, action, details)
      VALUES (v_uid, 'lead_created', jsonb_build_object('lead_id', v_id, 'origem', 'recepcao', 'pre_cadastro_id', p_id));
    END IF;
  END IF;

  UPDATE pre_cadastros SET lead_id = v_id WHERE id = p_id;
  RETURN jsonb_build_object('lead_id', v_id, 'criado', v_criado);
END $$;
GRANT EXECUTE ON FUNCTION public.pre_cadastro_enviar_comercial(bigint) TO authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.pre_cadastros;
