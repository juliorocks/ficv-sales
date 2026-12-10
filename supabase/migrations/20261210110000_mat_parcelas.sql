-- Financeiro da matrícula interna (sem Sponte): uma linha por parcela, lançada quando o pagamento é confirmado.
-- O Portal do Aluno lê daqui para quem não tem sponte_aluno_id (função aluno-portal, service role).
CREATE TABLE IF NOT EXISTS public.mat_parcelas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  matricula_id uuid NOT NULL REFERENCES public.mat_matriculas(id) ON DELETE CASCADE,
  numero int NOT NULL,
  categoria text NOT NULL DEFAULT 'Mensalidade',   -- Matrícula (parcela 1) | Mensalidade
  vencimento date NOT NULL,
  valor numeric(12,2) NOT NULL,                    -- valor de tabela
  valor_pago numeric(12,2),
  data_pagamento date,
  situacao text NOT NULL DEFAULT 'Pendente' CHECK (situacao IN ('Pendente','Quitada','Cancelada')),
  forma text,
  desconto_pct numeric(5,2),
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (matricula_id, numero)
);
CREATE INDEX IF NOT EXISTS mat_parcelas_venc ON public.mat_parcelas (vencimento) WHERE situacao = 'Pendente';
ALTER TABLE public.mat_parcelas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mat_parcelas_leitura ON public.mat_parcelas;
CREATE POLICY mat_parcelas_leitura ON public.mat_parcelas FOR SELECT TO authenticated USING (public.is_staff());
