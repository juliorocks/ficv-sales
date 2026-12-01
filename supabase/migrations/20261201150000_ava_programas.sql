-- Gestão do AVA por curso: cada curso (Teologia EAD, Direito, Pós · LC...) é um card com nome, capa e situação.
-- A chave é calculada a partir do nome do curso no Moodle (utils/cursoNome.ts); aqui só ficam os ajustes feitos pela equipe.
CREATE TABLE IF NOT EXISTS public.ava_programas (
  chave      text PRIMARY KEY,
  nome       text,
  capa_url   text,
  ativo      boolean,           -- nulo = automático (tem disciplina nos 2 semestres mais recentes)
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ava_programas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ava_programas_admin ON public.ava_programas;
CREATE POLICY ava_programas_admin ON public.ava_programas FOR SELECT USING (public.is_staff() OR public.is_admin());

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('ava-capas', 'ava-capas', true, 3145728, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO NOTHING;
DROP POLICY IF EXISTS ava_capas_insert ON storage.objects;
DROP POLICY IF EXISTS ava_capas_update ON storage.objects;
DROP POLICY IF EXISTS ava_capas_delete ON storage.objects;
CREATE POLICY ava_capas_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'ava-capas' AND (public.is_admin() OR public.my_role() = 'coordenador'));
CREATE POLICY ava_capas_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'ava-capas' AND (public.is_admin() OR public.my_role() = 'coordenador'))
  WITH CHECK (bucket_id = 'ava-capas' AND (public.is_admin() OR public.my_role() = 'coordenador'));
CREATE POLICY ava_capas_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'ava-capas' AND (public.is_admin() OR public.my_role() = 'coordenador'));
