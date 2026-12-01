-- Matrícula interna (sem Sponte): ofertas de curso/turma, modelos de contrato versionados,
-- matrículas e aceites eletrônicos. Escrita só pela service role (edge functions) e admin nas ofertas.

CREATE TABLE IF NOT EXISTS public.mat_ofertas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa text NOT NULL DEFAULT 'faculdade' CHECK (empresa IN ('faculdade','escola')),
  slug text UNIQUE,
  nome text NOT NULL,
  nivel text NOT NULL CHECK (nivel IN ('graduacao','pos')),
  modalidade text,
  turno text,
  carga_horaria int,
  semestre_letivo text,
  periodo_letivo text,
  programa_id bigint REFERENCES public.ac_programas(id) ON DELETE SET NULL,
  turma_id bigint REFERENCES public.ac_turmas(id) ON DELETE SET NULL,
  data_inicio date,
  data_termino date,
  valor_total numeric(12,2),
  num_parcelas int,
  valor_parcela numeric(12,2),
  dia_vencimento int CHECK (dia_vencimento BETWEEN 1 AND 28),
  desconto_pontualidade_pct numeric(5,2),
  min_alunos int,
  prazo_min_alunos date,
  prazo_restituicao_dias int,
  vagas int,
  ativo boolean NOT NULL DEFAULT false,
  conferido boolean NOT NULL DEFAULT false,
  origem text NOT NULL DEFAULT 'manual',
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mat_ofertas_turma ON public.mat_ofertas (turma_id) WHERE turma_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.contrato_modelos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa text NOT NULL DEFAULT 'faculdade',
  codigo text NOT NULL,
  versao int NOT NULL,
  titulo text NOT NULL,
  corpo text NOT NULL,
  anexos jsonb NOT NULL DEFAULT '[]',
  hash text NOT NULL,
  publicado_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa, codigo, versao)
);

CREATE TABLE IF NOT EXISTS public.mat_matriculas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero bigint GENERATED ALWAYS AS IDENTITY (START 5000000),
  oferta_id uuid NOT NULL REFERENCES public.mat_ofertas(id),
  lead_id bigint,
  status text NOT NULL DEFAULT 'aguardando_aceite'
    CHECK (status IN ('aguardando_aceite','aguardando_pagamento','ativa','cancelada','expirada')),
  aluno jsonb NOT NULL,
  responsavel jsonb,
  responsavel_e_aluno boolean NOT NULL DEFAULT true,
  condicoes jsonb NOT NULL,
  cupom text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mat_matriculas_oferta ON public.mat_matriculas (oferta_id);
CREATE INDEX IF NOT EXISTS mat_matriculas_lead ON public.mat_matriculas (lead_id);

CREATE TABLE IF NOT EXISTS public.contrato_aceites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  matricula_id uuid NOT NULL REFERENCES public.mat_matriculas(id),
  modelo_id uuid NOT NULL REFERENCES public.contrato_modelos(id),
  papel text NOT NULL CHECK (papel IN ('aluno','responsavel')),
  nome text NOT NULL,
  cpf text NOT NULL,
  email text,
  ip text,
  user_agent text,
  aceito_em timestamptz NOT NULL DEFAULT now(),
  texto text NOT NULL,
  texto_hash text NOT NULL,
  pdf_path text,
  email_enviado_em timestamptz,
  UNIQUE (matricula_id, papel)
);

-- Aceite e modelo publicado não mudam depois de gravados (só o caminho do PDF e o envio do e-mail)
CREATE OR REPLACE FUNCTION public.contrato_aceites_imutavel() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'aceite não pode ser apagado'; END IF;
  IF (to_jsonb(NEW) - 'pdf_path' - 'email_enviado_em') IS DISTINCT FROM (to_jsonb(OLD) - 'pdf_path' - 'email_enviado_em') THEN
    RAISE EXCEPTION 'aceite não pode ser alterado';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_contrato_aceites_imutavel ON public.contrato_aceites;
CREATE TRIGGER trg_contrato_aceites_imutavel BEFORE UPDATE OR DELETE ON public.contrato_aceites
  FOR EACH ROW EXECUTE FUNCTION public.contrato_aceites_imutavel();

CREATE OR REPLACE FUNCTION public.contrato_modelos_imutavel() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.publicado_em IS NOT NULL THEN RAISE EXCEPTION 'modelo publicado não pode ser apagado'; END IF;
    RETURN OLD;
  END IF;
  IF OLD.publicado_em IS NOT NULL AND (NEW.corpo, NEW.hash, NEW.anexos, NEW.versao, NEW.codigo) IS DISTINCT FROM (OLD.corpo, OLD.hash, OLD.anexos, OLD.versao, OLD.codigo) THEN
    RAISE EXCEPTION 'modelo publicado não pode ser alterado: crie uma nova versão';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_contrato_modelos_imutavel ON public.contrato_modelos;
CREATE TRIGGER trg_contrato_modelos_imutavel BEFORE UPDATE OR DELETE ON public.contrato_modelos
  FOR EACH ROW EXECUTE FUNCTION public.contrato_modelos_imutavel();

ALTER TABLE public.mat_ofertas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contrato_modelos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mat_matriculas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contrato_aceites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mat_ofertas_leitura ON public.mat_ofertas;
CREATE POLICY mat_ofertas_leitura ON public.mat_ofertas FOR SELECT TO authenticated USING (public.is_staff());
DROP POLICY IF EXISTS mat_ofertas_escrita ON public.mat_ofertas;
CREATE POLICY mat_ofertas_escrita ON public.mat_ofertas FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS contrato_modelos_leitura ON public.contrato_modelos;
CREATE POLICY contrato_modelos_leitura ON public.contrato_modelos FOR SELECT TO authenticated USING (public.is_staff());
DROP POLICY IF EXISTS mat_matriculas_leitura ON public.mat_matriculas;
CREATE POLICY mat_matriculas_leitura ON public.mat_matriculas FOR SELECT TO authenticated USING (public.is_staff());
DROP POLICY IF EXISTS contrato_aceites_leitura ON public.contrato_aceites;
CREATE POLICY contrato_aceites_leitura ON public.contrato_aceites FOR SELECT TO authenticated USING (public.is_staff());

-- Primeira carga das ofertas a partir do Sponte: turmas ativas com aluno Vigente.
-- Valor e dia = moda das mensalidades dos alunos vigentes da turma (jul/2026 em diante), SÓ SUGESTÃO:
-- desconto de bolsa/cupom distorce, e número de parcelas e valor total não existem no espelho. Ficam inativas e
-- "não conferidas" até a equipe revisar.
INSERT INTO public.mat_ofertas (nome, nivel, modalidade, programa_id, turma_id, data_inicio, data_termino, semestre_letivo, periodo_letivo,
                                valor_parcela, dia_vencimento, ativo, conferido, origem)
SELECT t.nome, COALESCE(pr.nivel, CASE WHEN t.modalidade = 'pos' THEN 'pos' ELSE 'graduacao' END), t.modalidade, t.programa_id, t.id,
       t.data_inicio, t.data_termino, t.semestre, t.periodo,
       (SELECT mode() WITHIN GROUP (ORDER BY pa.valor_parcela) FROM public.sponte_matriculas m
          JOIN public.sponte_parcelas pa ON pa.aluno_id = m.aluno_id AND pa.categoria ILIKE 'mensalidade%'
           AND pa.situacao_parcela IN ('Pendente','Quitada') AND pa.vencimento >= '2026-07-01'
         WHERE m.turma_id = t.sponte_turma_id AND m.situacao_id = 1),
       (SELECT LEAST(28, mode() WITHIN GROUP (ORDER BY EXTRACT(day FROM pa.vencimento)::int)) FROM public.sponte_matriculas m
          JOIN public.sponte_parcelas pa ON pa.aluno_id = m.aluno_id AND pa.categoria ILIKE 'mensalidade%'
           AND pa.situacao_parcela IN ('Pendente','Quitada') AND pa.vencimento >= '2026-07-01'
         WHERE m.turma_id = t.sponte_turma_id AND m.situacao_id = 1),
       false, false, 'sponte'
  FROM public.ac_turmas t
  LEFT JOIN public.ac_programas pr ON pr.id = t.programa_id
 WHERE t.ativo AND t.data_termino >= current_date
   AND EXISTS (SELECT 1 FROM public.sponte_matriculas m WHERE m.turma_id = t.sponte_turma_id AND m.situacao_id = 1)
ON CONFLICT (turma_id) WHERE turma_id IS NOT NULL DO NOTHING;
