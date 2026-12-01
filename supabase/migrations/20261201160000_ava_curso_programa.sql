-- Disciplina criada pela equipe dentro de um curso (card): guarda a qual curso pertence, sem depender do nome do Moodle.
ALTER TABLE public.ava_cursos ADD COLUMN IF NOT EXISTS programa_chave text;
CREATE INDEX IF NOT EXISTS ava_cursos_programa_idx ON public.ava_cursos (programa_chave) WHERE programa_chave IS NOT NULL;
