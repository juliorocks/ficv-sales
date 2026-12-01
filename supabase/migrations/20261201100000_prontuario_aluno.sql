-- Prontuário do aluno (Acadêmico, fase 1): cadastro completo e histórico de notas do Sponte espelhados no nosso banco,
-- mais RPCs que juntam tudo que o sistema sabe do aluno numa tela só (secretaria, coordenação, admin, agente).

CREATE TABLE IF NOT EXISTS public.ac_alunos (
  aluno_id        integer PRIMARY KEY,            -- AlunoID do Sponte
  nome            text,
  cpf             text,
  rg              text,
  data_nascimento date,
  sexo            text,
  email           text,
  telefone        text,
  celular         text,
  cep             text,
  endereco        text,
  numero_endereco text,
  bairro          text,
  cidade          text,
  cidade_natal    text,
  ra              text,
  situacao        text,
  origem          text,
  observacao      text,
  data_cadastro   date,
  inadimplente_sponte boolean,
  responsavel_financeiro_id integer,
  responsavel_didatico_id   integer,
  synced_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ac_alunos_cpf_idx ON public.ac_alunos (cpf);
CREATE INDEX IF NOT EXISTS ac_alunos_nome_idx ON public.ac_alunos (lower(nome));
ALTER TABLE public.ac_alunos ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.ac_historico (
  aluno_id       integer NOT NULL,
  turma_id       integer NOT NULL,
  disciplina_id  integer NOT NULL,
  nome_turma     text,
  disciplina     text,
  modulo         integer,
  nota1 text, nota2 text, nota3 text, nota4 text,
  media          text,
  exame_final    text,
  faltas         text,
  situacao       text,
  synced_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (aluno_id, turma_id, disciplina_id)
);
CREATE INDEX IF NOT EXISTS ac_historico_aluno_idx ON public.ac_historico (aluno_id);
ALTER TABLE public.ac_historico ENABLE ROW LEVEL SECURITY;

-- controle da carga do histórico (uma linha por aluno×turma lida)
CREATE TABLE IF NOT EXISTS public.ac_historico_lido (
  aluno_id integer NOT NULL, turma_id integer NOT NULL, lido_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (aluno_id, turma_id)
);
ALTER TABLE public.ac_historico_lido ENABLE ROW LEVEL SECURITY;
-- sem policies: só service role (nenhum acesso direto do navegador). ac_alunos e ac_historico também só pelas RPCs.

CREATE OR REPLACE FUNCTION public.pode_ver_prontuario() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin','agent','secretaria','coordenador'));
$$;
GRANT EXECUTE ON FUNCTION public.pode_ver_prontuario() TO authenticated;

-- Busca por nome, CPF, RA ou AlunoID. Junta o cadastro espelhado com as matrículas (alunos ainda não lidos pelo GetAlunos aparecem pelo nome da matrícula).
CREATE OR REPLACE FUNCTION public.aluno_buscar(p_q text)
RETURNS TABLE (aluno_id integer, nome text, cpf text, ra text, situacao text, curso text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE q text := btrim(coalesce(p_q,'')); dig text := regexp_replace(q, '\D', '', 'g');
BEGIN
  IF NOT pode_ver_prontuario() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  IF length(q) < 2 THEN RETURN; END IF;
  RETURN QUERY
  WITH base AS (
    SELECT m.aluno_id, max(m.aluno) AS nome FROM sponte_matriculas m WHERE m.aluno_id IS NOT NULL GROUP BY m.aluno_id
  ), todos AS (
    SELECT b.aluno_id, coalesce(a.nome, b.nome) AS nome, a.cpf, a.ra
      FROM base b LEFT JOIN ac_alunos a ON a.aluno_id = b.aluno_id
    UNION
    SELECT a.aluno_id, a.nome, a.cpf, a.ra FROM ac_alunos a
  )
  SELECT t.aluno_id, t.nome, t.cpf, t.ra,
         (SELECT m.situacao FROM sponte_matriculas m WHERE m.aluno_id = t.aluno_id
            ORDER BY (m.situacao_id = 1) DESC, m.data_matricula DESC NULLS LAST LIMIT 1),
         (SELECT m.nome_curso FROM sponte_matriculas m WHERE m.aluno_id = t.aluno_id
            ORDER BY (m.situacao_id = 1) DESC, m.data_matricula DESC NULLS LAST LIMIT 1)
    FROM todos t
   WHERE unaccent(lower(t.nome)) LIKE '%' || unaccent(lower(q)) || '%'
      OR (length(dig) >= 4 AND (regexp_replace(coalesce(t.cpf,''),'\D','','g') LIKE dig || '%' OR t.ra = dig OR t.aluno_id::text = dig))
   ORDER BY t.nome LIMIT 30;
END $$;
GRANT EXECUTE ON FUNCTION public.aluno_buscar(text) TO authenticated;

-- A vida inteira do aluno num JSON só.
CREATE OR REPLACE FUNCTION public.aluno_prontuario(p_aluno_id integer)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE r jsonb; portal uuid; cpf_d text;
BEGIN
  IF NOT pode_ver_prontuario() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  SELECT id INTO portal FROM alunos WHERE sponte_aluno_id = p_aluno_id LIMIT 1;
  SELECT regexp_replace(coalesce(cpf,''),'\D','','g') INTO cpf_d FROM ac_alunos WHERE aluno_id = p_aluno_id;

  SELECT jsonb_build_object(
    'cadastro', (SELECT to_jsonb(a) FROM ac_alunos a WHERE a.aluno_id = p_aluno_id),
    'portal', (SELECT jsonb_build_object('tem_conta', true, 'email', p.email, 'ra', p.ra, 'telefone', p.telefone,
                  'ultimo_acesso', p.last_login_at, 'app_instalado_em', p.app_instalado_em, 'nivel', p.nivel)
                 FROM alunos p WHERE p.id = portal),
    'matriculas', coalesce((SELECT jsonb_agg(to_jsonb(m) - 'celular' ORDER BY m.data_matricula DESC NULLS LAST)
                 FROM sponte_matriculas m WHERE m.aluno_id = p_aluno_id), '[]'::jsonb),
    'historico', coalesce((SELECT jsonb_agg(to_jsonb(h) - 'synced_at' ORDER BY h.nome_turma, h.modulo NULLS LAST, h.disciplina)
                 FROM ac_historico h WHERE h.aluno_id = p_aluno_id), '[]'::jsonb),
    'parcelas', coalesce((SELECT jsonb_agg(jsonb_build_object('numero', p.numero_parcela, 'situacao', p.situacao_parcela,
                  'vencimento', p.vencimento, 'pagamento', p.data_pagamento, 'valor', p.valor_parcela, 'pago', p.valor_pago,
                  'forma', p.forma_cobranca, 'categoria', p.categoria, 'bolsa', p.bolsa_associada) ORDER BY p.vencimento DESC)
                 FROM sponte_parcelas p WHERE p.aluno_id = p_aluno_id AND p.situacao_parcela IN ('Quitada','Pendente','Renegociada')), '[]'::jsonb),
    'chamados', coalesce((SELECT jsonb_agg(jsonb_build_object('id', t.id, 'protocolo', t.protocolo, 'titulo', t.titulo,
                  'categoria', t.categoria, 'status', t.status, 'criado', t.created_at, 'resolvido', t.resolved_at) ORDER BY t.created_at DESC)
                 FROM tickets t WHERE portal IS NOT NULL AND t.aluno_id = portal), '[]'::jsonb),
    'leads', coalesce((SELECT jsonb_agg(jsonb_build_object('id', l.id, 'nome', l.nome_completo, 'etapa', s.name, 'criado', l.data_entrada) ORDER BY l.data_entrada DESC)
                 FROM leads l LEFT JOIN stages s ON s.id = l.stage_id WHERE l.sponte_aluno_id = p_aluno_id), '[]'::jsonb),
    'avaliacoes_cpa', coalesce((SELECT jsonb_agg(jsonb_build_object('contexto', c.contexto, 'em', c.respondido_em) ORDER BY c.respondido_em DESC)
                 FROM cpa_participacoes c WHERE c.aluno_id = p_aluno_id), '[]'::jsonb)
  ) INTO r;
  RETURN r;
END $$;
GRANT EXECUTE ON FUNCTION public.aluno_prontuario(integer) TO authenticated;
