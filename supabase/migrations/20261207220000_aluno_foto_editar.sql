-- A secretaria pode trocar ou remover a foto do aluno no prontuário; a carga automática não sobrescreve (origem 'secretaria').
ALTER TABLE public.ac_alunos_foto DROP CONSTRAINT IF EXISTS ac_alunos_foto_origem_check;
ALTER TABLE public.ac_alunos_foto ADD CONSTRAINT ac_alunos_foto_origem_check CHECK (origem IN ('sponte','moodle','secretaria'));

CREATE OR REPLACE FUNCTION public.aluno_foto_salvar(p_aluno_id integer, p_foto text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT pode_editar_aluno() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  IF p_foto IS NOT NULL AND (p_foto !~ '^data:image/(jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$' OR length(p_foto) > 900000) THEN
    RAISE EXCEPTION 'foto inválida';
  END IF;
  INSERT INTO ac_alunos_foto (aluno_id, foto, origem, lida_em) VALUES (p_aluno_id, p_foto, 'secretaria', now())
  ON CONFLICT (aluno_id) DO UPDATE SET foto = EXCLUDED.foto, origem = 'secretaria', lida_em = now();
END $$;
REVOKE ALL ON FUNCTION public.aluno_foto_salvar(integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aluno_foto_salvar(integer, text) TO authenticated;
