-- Checkout da matrícula com pagamento SIMULADO (demonstração; sem gateway). Nada aqui movimenta dinheiro.
-- O simulador só funciona com mat_config.simulador_pagamento = true (desligado por padrão: na produção ninguém ativa matrícula sem pagar).
ALTER TABLE public.mat_config ADD COLUMN IF NOT EXISTS simulador_pagamento boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.mat_pagamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  matricula_id uuid NOT NULL REFERENCES public.mat_matriculas(id) ON DELETE CASCADE,
  forma text NOT NULL CHECK (forma IN ('pix','boleto','cartao')),
  parcelas int NOT NULL DEFAULT 1,
  valor numeric(12,2) NOT NULL,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','pago','recusado','cancelado')),
  simulado boolean NOT NULL DEFAULT true,
  dados jsonb NOT NULL DEFAULT '{}',          -- pix: código; boleto: linha digitável/vencimento; cartão: só bandeira e final (nunca o número)
  criado_em timestamptz NOT NULL DEFAULT now(),
  pago_em timestamptz
);
CREATE INDEX IF NOT EXISTS mat_pagamentos_matricula ON public.mat_pagamentos (matricula_id);
ALTER TABLE public.mat_pagamentos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mat_pagamentos_leitura ON public.mat_pagamentos;
CREATE POLICY mat_pagamentos_leitura ON public.mat_pagamentos FOR SELECT TO authenticated USING (public.is_staff());
