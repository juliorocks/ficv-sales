-- Histórico anterior (Prime e Sponte antigo): notas de alunos antigos guardadas no nosso banco.
-- Fica em tabela própria (não mistura com ac_historico, que é a carga do Sponte atual). Cada linha guarda de onde veio
-- e como foi ligada ao aluno (match_tipo); linha sem aluno_id é a fila de revisão da secretaria.

CREATE TABLE IF NOT EXISTS public.ac_historico_legado (
  id               bigserial PRIMARY KEY,
  chave            text NOT NULL UNIQUE,          -- md5 de fonte+origem+turma+ciclo+disciplina (carga idempotente)
  fonte            text NOT NULL,                 -- prime_historico | prime_notas | prime_parciais | sponte_historico | sponte_retroativo
  id_origem        text,                          -- ID do aluno no sistema de origem
  ra_origem        text,
  nome_origem      text,
  aluno_id         integer,                       -- AlunoID atual (ac_alunos); nulo = sem ligação
  match_tipo       text NOT NULL,                 -- id | ra | nome | nome_curso | nome_cpf | ambiguo | sem_match
  sugestao_alunos  integer[],                     -- candidatos quando não deu para decidir
  curso            text,
  turma            text,
  ciclo            text,
  ano              integer,
  semestre         integer,
  disciplina       text,
  nota             numeric,
  frequencia       numeric,
  situacao         text,
  carga_horaria    numeric,
  detalhes         jsonb,
  importado_em     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ac_historico_legado_aluno_idx ON public.ac_historico_legado (aluno_id);
CREATE INDEX IF NOT EXISTS ac_historico_legado_revisao_idx ON public.ac_historico_legado (match_tipo) WHERE aluno_id IS NULL;
ALTER TABLE public.ac_historico_legado ENABLE ROW LEVEL SECURITY;
-- sem policies: só service role e RPCs

CREATE OR REPLACE FUNCTION public.aluno_historico_legado(p_aluno_id integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT pode_ver_prontuario() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(to_jsonb(h) - 'id' - 'chave' - 'sugestao_alunos' - 'importado_em'
                     ORDER BY h.curso, h.ano, h.semestre, h.turma, h.disciplina)
    FROM public.ac_historico_legado h WHERE h.aluno_id = p_aluno_id), '[]'::jsonb);
END $$;
GRANT EXECUTE ON FUNCTION public.aluno_historico_legado(integer) TO authenticated;
