-- Retorno do Amazon SES: endereços que não devem mais receber e-mail e registro dos eventos.
CREATE TABLE IF NOT EXISTS public.email_supressao (
    email text PRIMARY KEY,
    tipo text NOT NULL,                 -- bounce | complaint
    detalhe text,
    criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.email_eventos (
    id bigserial PRIMARY KEY,
    sns_id text UNIQUE,
    tipo text NOT NULL,                 -- Bounce, Complaint, Delivery, Reject, recebido...
    email text,
    message_id text,
    detalhe jsonb,
    criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_eventos_email_idx ON public.email_eventos (email, criado_em DESC);
ALTER TABLE public.email_supressao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_eventos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS email_supressao_admin ON public.email_supressao;
CREATE POLICY email_supressao_admin ON public.email_supressao FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS email_eventos_admin ON public.email_eventos;
CREATE POLICY email_eventos_admin ON public.email_eventos FOR SELECT TO authenticated USING (public.is_admin());
