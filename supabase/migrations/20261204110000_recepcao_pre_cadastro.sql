-- Recepção: pré-cadastro de quem chega perguntando sobre a faculdade (papel `recepcao`).
-- Fica fora de `leads` de propósito: não dispara a saudação da Vivi nem entra no funil sem decisão da equipe.
CREATE TABLE IF NOT EXISTS public.pre_cadastros (
  id bigserial PRIMARY KEY,
  nome text NOT NULL,
  telefone text,
  email text,
  cpf text,
  cidade text,
  nivel text,
  curso_interesse text,
  motivo text,
  como_conheceu text,
  observacoes text,
  quer_atendimento boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando','em_atendimento','atendido','sem_atendimento')),
  atendido_por uuid REFERENCES public.profiles(id),
  atendido_em timestamptz,
  lead_id bigint,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pre_cadastros_created_idx ON public.pre_cadastros (created_at DESC);
CREATE INDEX IF NOT EXISTS pre_cadastros_status_idx ON public.pre_cadastros (status) WHERE status IN ('aguardando','em_atendimento');
ALTER TABLE public.pre_cadastros ENABLE ROW LEVEL SECURITY;

-- quem vê tudo: admin, secretaria, coordenador e o Comercial (agent, inclusive extra)
CREATE OR REPLACE FUNCTION public.pode_ver_pre_cadastros() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid()
                 AND (role IN ('admin','agent','secretaria','coordenador') OR 'agent' = ANY(papeis_extra)));
$$;
CREATE OR REPLACE FUNCTION public.is_recepcao() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'recepcao');
$$;

-- recepção vê só o dia de hoje (todas as recepcionistas, para a troca de turno); equipe vê tudo
DROP POLICY IF EXISTS pre_cadastros_sel ON public.pre_cadastros;
CREATE POLICY pre_cadastros_sel ON public.pre_cadastros FOR SELECT USING (
  public.pode_ver_pre_cadastros()
  OR (public.is_recepcao() AND created_at >= date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo')
);
DROP POLICY IF EXISTS pre_cadastros_ins ON public.pre_cadastros;
CREATE POLICY pre_cadastros_ins ON public.pre_cadastros FOR INSERT WITH CHECK (
  created_by = auth.uid() AND (public.is_recepcao() OR public.pode_ver_pre_cadastros())
);
-- recepção corrige só o que ela mesma cadastrou hoje; equipe atualiza status/observações
DROP POLICY IF EXISTS pre_cadastros_upd ON public.pre_cadastros;
CREATE POLICY pre_cadastros_upd ON public.pre_cadastros FOR UPDATE USING (
  public.pode_ver_pre_cadastros()
  OR (public.is_recepcao() AND created_by = auth.uid() AND created_at >= now() - interval '12 hours')
) WITH CHECK (
  public.pode_ver_pre_cadastros()
  OR (public.is_recepcao() AND created_by = auth.uid())
);
DROP POLICY IF EXISTS pre_cadastros_del ON public.pre_cadastros;
CREATE POLICY pre_cadastros_del ON public.pre_cadastros FOR DELETE USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.pre_cadastros_touch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS trg_pre_cadastros_touch ON public.pre_cadastros;
CREATE TRIGGER trg_pre_cadastros_touch BEFORE UPDATE ON public.pre_cadastros FOR EACH ROW EXECUTE FUNCTION public.pre_cadastros_touch();
