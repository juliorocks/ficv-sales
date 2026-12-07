-- Documentos oficiais emitidos pela FICV (histórico escolar etc.): cada emissão ganha um código único, o hash SHA-256 do
-- conteúdo, IP, agente e quem emitiu, para dar validade e permitir a verificação pública (/verificar/<código>).
-- Imutável: só a revogação pode mudar. Sem policies (service role); a página pública lê pela edge function.
CREATE TABLE IF NOT EXISTS public.documentos_emitidos (
  id            bigserial PRIMARY KEY,
  codigo        text NOT NULL UNIQUE,            -- XXXX-XXXX-XXXX (público, impossível de adivinhar)
  tipo          text NOT NULL,                   -- historico_escolar
  aluno_id      integer,
  aluno_nome    text NOT NULL,
  curso         text,
  conteudo      jsonb NOT NULL,                  -- cópia exata do que foi impresso
  hash          text NOT NULL,                   -- sha256 do conteúdo canônico
  emitido_por   uuid,
  emitido_por_nome text,
  emitido_em    timestamptz NOT NULL DEFAULT now(),
  ip            text,
  agente        text,
  revogado_em   timestamptz,
  revogado_motivo text
);
CREATE INDEX IF NOT EXISTS documentos_emitidos_aluno_idx ON public.documentos_emitidos (aluno_id, emitido_em DESC);
ALTER TABLE public.documentos_emitidos ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.documentos_emitidos_imutavel() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'documento emitido não pode ser apagado'; END IF;
  IF (to_jsonb(NEW) - 'revogado_em' - 'revogado_motivo') IS DISTINCT FROM (to_jsonb(OLD) - 'revogado_em' - 'revogado_motivo') THEN
    RAISE EXCEPTION 'documento emitido é imutável (só a revogação pode mudar)';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_documentos_emitidos_imutavel ON public.documentos_emitidos;
CREATE TRIGGER trg_documentos_emitidos_imutavel BEFORE UPDATE OR DELETE ON public.documentos_emitidos
  FOR EACH ROW EXECUTE FUNCTION public.documentos_emitidos_imutavel();
