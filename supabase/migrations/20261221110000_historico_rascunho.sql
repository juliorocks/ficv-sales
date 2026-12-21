-- Edições da secretaria na prévia do histórico escolar / desempenho (por aluno e curso). Sem acesso direto; só pelas RPCs.
CREATE TABLE IF NOT EXISTS public.ac_historico_rascunho (
  aluno_id bigint NOT NULL,
  curso text NOT NULL,
  dados jsonb NOT NULL,
  atualizado_por uuid,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (aluno_id, curso)
);
ALTER TABLE public.ac_historico_rascunho ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.historico_rascunho_ler(p_aluno_id bigint, p_curso text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r jsonb;
BEGIN
  IF NOT public.pode_ver_prontuario() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  SELECT jsonb_build_object('dados', dados, 'atualizado_em', atualizado_em) INTO r
    FROM public.ac_historico_rascunho WHERE aluno_id = p_aluno_id AND curso = p_curso;
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.historico_rascunho_salvar(p_aluno_id bigint, p_curso text, p_dados jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.pode_editar_aluno() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  INSERT INTO public.ac_historico_rascunho (aluno_id, curso, dados, atualizado_por, atualizado_em)
  VALUES (p_aluno_id, p_curso, p_dados, auth.uid(), now())
  ON CONFLICT (aluno_id, curso) DO UPDATE SET dados = EXCLUDED.dados, atualizado_por = auth.uid(), atualizado_em = now();
END $$;

CREATE OR REPLACE FUNCTION public.historico_rascunho_apagar(p_aluno_id bigint, p_curso text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.pode_editar_aluno() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  DELETE FROM public.ac_historico_rascunho WHERE aluno_id = p_aluno_id AND curso = p_curso;
END $$;

REVOKE ALL ON FUNCTION public.historico_rascunho_ler(bigint, text), public.historico_rascunho_salvar(bigint, text, jsonb), public.historico_rascunho_apagar(bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.historico_rascunho_ler(bigint, text), public.historico_rascunho_salvar(bigint, text, jsonb), public.historico_rascunho_apagar(bigint, text) TO authenticated;
