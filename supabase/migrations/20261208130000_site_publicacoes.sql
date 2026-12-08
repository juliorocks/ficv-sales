-- Pedidos de publicação do site: o painel registra, um agendador no servidor gera o site e marca o resultado.
CREATE TABLE IF NOT EXISTS public.site_publicacoes (
  id bigserial PRIMARY KEY,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','gerando','ok','erro')),
  pedido_em timestamptz NOT NULL DEFAULT now(),
  pedido_por uuid DEFAULT auth.uid(),
  iniciado_em timestamptz,
  concluido_em timestamptz,
  paginas integer,
  mensagem text
);
CREATE INDEX IF NOT EXISTS site_publicacoes_pedido_idx ON public.site_publicacoes (pedido_em DESC);
ALTER TABLE public.site_publicacoes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS site_publicacoes_ler ON public.site_publicacoes;
CREATE POLICY site_publicacoes_ler ON public.site_publicacoes FOR SELECT TO authenticated USING (public.is_staff());

-- Só admin pede; não empilha pedido enquanto há um pendente ou gerando.
CREATE OR REPLACE FUNCTION public.site_publicar()
RETURNS public.site_publicacoes LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.site_publicacoes;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Só administrador publica o site.'; END IF;
  SELECT * INTO r FROM site_publicacoes
   WHERE status IN ('pendente','gerando') AND pedido_em > now() - interval '15 minutes' ORDER BY id DESC LIMIT 1;
  IF FOUND THEN RETURN r; END IF;
  INSERT INTO site_publicacoes DEFAULT VALUES RETURNING * INTO r;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.site_publicar() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.site_publicar() TO authenticated;
