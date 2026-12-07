-- Pendentes e carrinho abandonado da matrícula interna: contagem de lembretes, pagamento e liga/desliga.
ALTER TABLE public.mat_matriculas
  ADD COLUMN IF NOT EXISTS lembretes int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ultimo_lembrete_em timestamptz,
  ADD COLUMN IF NOT EXISTS pago_em timestamptz,
  ADD COLUMN IF NOT EXISTS forma_pagamento text,
  ADD COLUMN IF NOT EXISTS cancelado_motivo text;
CREATE INDEX IF NOT EXISTS mat_matriculas_pendentes ON public.mat_matriculas (status) WHERE status IN ('aguardando_aceite','aguardando_pagamento');

-- uma matrícula aberta por aluno (CPF) e oferta: evita duplicar quando o aluno volta e começa de novo
CREATE UNIQUE INDEX IF NOT EXISTS mat_matriculas_aberta_unica ON public.mat_matriculas (oferta_id, (aluno->>'cpf'))
  WHERE status IN ('aguardando_aceite','aguardando_pagamento','ativa');

CREATE TABLE IF NOT EXISTS public.mat_config (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  lembretes_ativo boolean NOT NULL DEFAULT false,   -- só o envio automático (cron); o manual sempre funciona
  max_lembretes int NOT NULL DEFAULT 4,
  expira_dias int NOT NULL DEFAULT 14
);
INSERT INTO public.mat_config (id) VALUES (1) ON CONFLICT DO NOTHING;
ALTER TABLE public.mat_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mat_config_leitura ON public.mat_config;
CREATE POLICY mat_config_leitura ON public.mat_config FOR SELECT TO authenticated USING (public.is_staff());
DROP POLICY IF EXISTS mat_config_escrita ON public.mat_config;
CREATE POLICY mat_config_escrita ON public.mat_config FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
