-- Prontuário: a secretaria edita o cadastro do aluno no nosso banco (o Sponte continua sem ser alterado).
-- Campo editado fica protegido: a carga do Sponte (service role) não o sobrescreve mais.
ALTER TABLE public.ac_alunos ADD COLUMN IF NOT EXISTS campos_editados text[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS public.ac_alunos_edicoes (
  id bigserial PRIMARY KEY,
  aluno_id integer NOT NULL,
  campo text NOT NULL,
  anterior text,
  novo text,
  por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ac_alunos_edicoes_aluno_idx ON public.ac_alunos_edicoes (aluno_id, em DESC);
ALTER TABLE public.ac_alunos_edicoes ENABLE ROW LEVEL SECURITY;  -- sem policies: só pelas RPCs

CREATE OR REPLACE FUNCTION public.pode_editar_aluno() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin','secretaria','coordenador'));
$$;

-- a carga do Sponte não desfaz o que a equipe corrigiu
CREATE OR REPLACE FUNCTION public.ac_alunos_proteger_editados() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE c text;
BEGIN
  IF coalesce(current_setting('app.aluno_editar', true), '') = 'on' OR coalesce(array_length(OLD.campos_editados, 1), 0) = 0 THEN
    RETURN NEW;
  END IF;
  FOREACH c IN ARRAY OLD.campos_editados LOOP
    NEW := jsonb_populate_record(NEW, jsonb_build_object(c, to_jsonb(OLD) -> c));
  END LOOP;
  NEW.campos_editados := OLD.campos_editados;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_ac_alunos_proteger ON public.ac_alunos;
CREATE TRIGGER trg_ac_alunos_proteger BEFORE UPDATE ON public.ac_alunos FOR EACH ROW EXECUTE FUNCTION public.ac_alunos_proteger_editados();

CREATE OR REPLACE FUNCTION public.aluno_editar(p_aluno_id integer, p_campos jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  permitidos text[] := ARRAY['nome','cpf','rg','data_nascimento','sexo','email','telefone','celular','cep','endereco','numero_endereco','bairro','cidade','cidade_natal','observacao'];
  k text; novo text; antigo text; n int := 0; dig text;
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
  END LOOP;
  RETURN jsonb_build_object('alterados', n);
END $$;
GRANT EXECUTE ON FUNCTION public.aluno_editar(integer, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.aluno_edicoes(p_aluno_id integer)
RETURNS TABLE(campo text, anterior text, novo text, por text, em timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT pode_ver_prontuario() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  RETURN QUERY SELECT e.campo, e.anterior, e.novo, p.full_name, e.em
    FROM ac_alunos_edicoes e LEFT JOIN profiles p ON p.id = e.por
   WHERE e.aluno_id = p_aluno_id ORDER BY e.em DESC LIMIT 100;
END $$;
GRANT EXECUTE ON FUNCTION public.aluno_edicoes(integer) TO authenticated;
