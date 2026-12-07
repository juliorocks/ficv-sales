-- Históricos escolares conferidos à mão pela secretaria (cabeçalho + todas as linhas do modelo). Valem mais que qualquer
-- geração automática: o Histórico Escolar abre com eles. Sem policies (service role e RPC).
CREATE TABLE IF NOT EXISTS public.ac_historico_manual (
  aluno_id     integer NOT NULL,
  curso        text NOT NULL DEFAULT 'direito',
  arquivo      text,
  cabecalho    jsonb NOT NULL DEFAULT '{}'::jsonb,
  linhas       jsonb NOT NULL DEFAULT '[]'::jsonb,  -- [{periodo, semestre, disciplina, ch, freq, media, sit}]
  importado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (aluno_id, curso)
);
ALTER TABLE public.ac_historico_manual ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.aluno_historico_manual(p_aluno_id integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT pode_ver_prontuario() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object('curso', curso, 'arquivo', arquivo, 'cabecalho', cabecalho, 'linhas', linhas))
                   FROM public.ac_historico_manual WHERE aluno_id = p_aluno_id), '[]'::jsonb);
END $$;
GRANT EXECUTE ON FUNCTION public.aluno_historico_manual(integer) TO authenticated;
