-- Cursos que aparecem na página pública do polo (slugs de site_cursos). Nulo ou vazio = todos.
ALTER TABLE public.polos ADD COLUMN IF NOT EXISTS site_cursos text[];
