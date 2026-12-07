-- aluno_editar também atualiza e-mail e telefone da conta do Portal (alunos.email / alunos.telefone).
CREATE OR REPLACE FUNCTION public.aluno_editar(p_aluno_id integer, p_campos jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  permitidos text[] := ARRAY['nome','cpf','rg','data_nascimento','sexo','email','telefone','celular','cep','endereco','numero_endereco','bairro','cidade','cidade_natal','observacao'];
  k text; novo text; antigo text; n int := 0; dig text; portal int := 0; lin int; p_email text; p_tel text; e_email boolean := false; e_tel boolean := false;
BEGIN
  IF v_uid IS NULL OR NOT pode_editar_aluno() THEN RAISE EXCEPTION 'Sem permissão para editar cadastro' USING ERRCODE = '42501'; END IF;
  INSERT INTO ac_alunos (aluno_id, nome)
  SELECT p_aluno_id, max(m.aluno) FROM sponte_matriculas m WHERE m.aluno_id = p_aluno_id
  ON CONFLICT (aluno_id) DO NOTHING;
  IF NOT EXISTS (SELECT 1 FROM ac_alunos WHERE aluno_id = p_aluno_id) THEN RAISE EXCEPTION 'Aluno não encontrado'; END IF;
  PERFORM set_config('app.aluno_editar', 'on', true);

  FOR k IN SELECT jsonb_object_keys(p_campos) LOOP
    IF NOT (k = ANY (permitidos)) THEN RAISE EXCEPTION 'Campo não editável: %', k; END IF;
    novo := nullif(btrim(p_campos ->> k), '');
    IF k = 'nome' AND (novo IS NULL OR length(novo) < 3) THEN RAISE EXCEPTION 'Informe o nome do aluno'; END IF;
    IF k = 'cpf' AND novo IS NOT NULL THEN
      dig := regexp_replace(novo, '\D', '', 'g');
      IF length(dig) <> 11 THEN RAISE EXCEPTION 'CPF precisa ter 11 dígitos'; END IF;
      novo := substr(dig,1,3) || '.' || substr(dig,4,3) || '.' || substr(dig,7,3) || '-' || substr(dig,10,2);
    END IF;
    IF k = 'email' AND novo IS NOT NULL AND novo !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'E-mail inválido'; END IF;
    IF k = 'data_nascimento' AND novo IS NOT NULL AND novo !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Data de nascimento inválida'; END IF;

    EXECUTE format('SELECT %I::text FROM ac_alunos WHERE aluno_id = $1', k) INTO antigo USING p_aluno_id;
    IF antigo IS NOT DISTINCT FROM novo THEN CONTINUE; END IF;
    IF k = 'data_nascimento' THEN
      EXECUTE 'UPDATE ac_alunos SET data_nascimento = $1::date WHERE aluno_id = $2' USING novo, p_aluno_id;
    ELSE
      EXECUTE format('UPDATE ac_alunos SET %I = $1 WHERE aluno_id = $2', k) USING novo, p_aluno_id;
    END IF;
    UPDATE ac_alunos SET campos_editados = (SELECT array_agg(DISTINCT x) FROM unnest(campos_editados || k) x) WHERE aluno_id = p_aluno_id;
    INSERT INTO ac_alunos_edicoes (aluno_id, campo, anterior, novo, por) VALUES (p_aluno_id, k, antigo, novo, v_uid);
    n := n + 1;
    IF k = 'email' THEN e_email := true; p_email := novo; END IF;
    IF k = 'celular' THEN e_tel := true; p_tel := novo; END IF;
  END LOOP;

  -- conta do Portal: e-mail e telefone de contato (login e senha seguem o CPF e não mudam)
  IF e_email THEN
    UPDATE alunos SET email = coalesce(lower(p_email), '') WHERE sponte_aluno_id = p_aluno_id;
    GET DIAGNOSTICS lin = ROW_COUNT; portal := portal + lin;
  END IF;
  IF e_tel THEN
    UPDATE alunos SET telefone = p_tel WHERE sponte_aluno_id = p_aluno_id;
    GET DIAGNOSTICS lin = ROW_COUNT; portal := portal + lin;
  END IF;
  RETURN jsonb_build_object('alterados', n, 'portal', portal > 0);
END $$;
GRANT EXECUTE ON FUNCTION public.aluno_editar(integer, jsonb) TO authenticated;
