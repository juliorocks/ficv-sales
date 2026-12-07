-- Foto do aluno no prontuário: a do app do Sponte (a mesma do Portal) e, na falta, a do Moodle.
-- Guardada como data URL (JPEG/PNG) no nosso banco; sem acesso direto, só pela RPC.
CREATE TABLE IF NOT EXISTS public.ac_alunos_foto (
  aluno_id integer PRIMARY KEY,
  foto text,
  origem text CHECK (origem IN ('sponte','moodle')),
  lida_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ac_alunos_foto ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.aluno_foto(p_aluno_id integer)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT pode_ver_prontuario() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  RETURN (SELECT jsonb_build_object('foto', f.foto, 'origem', f.origem) FROM ac_alunos_foto f WHERE f.aluno_id = p_aluno_id AND f.foto IS NOT NULL);
END $$;
REVOKE ALL ON FUNCTION public.aluno_foto(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aluno_foto(integer) TO authenticated;
