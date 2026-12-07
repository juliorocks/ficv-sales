-- O aluno também troca a foto pelo Portal (origem 'portal'); vale a última gravação, secretaria ou aluno.
ALTER TABLE public.ac_alunos_foto DROP CONSTRAINT IF EXISTS ac_alunos_foto_origem_check;
ALTER TABLE public.ac_alunos_foto ADD CONSTRAINT ac_alunos_foto_origem_check CHECK (origem IN ('sponte','moodle','secretaria','portal'));
