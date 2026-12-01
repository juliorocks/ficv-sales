-- Prontuário: espelho do Moodle (acessos, progresso e nota final por curso). Só leitura pelas RPCs.
CREATE TABLE IF NOT EXISTS public.ac_moodle_usuarios (
  aluno_id integer PRIMARY KEY, moodle_user_id integer, usuario text, primeiro_acesso timestamptz, ultimo_acesso timestamptz,
  suspenso boolean, encontrado boolean NOT NULL DEFAULT true, sincronizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.ac_moodle_cursos (
  aluno_id integer NOT NULL, curso_id integer NOT NULL, nome text, inicio timestamptz, fim timestamptz,
  progresso numeric, concluido boolean, ultimo_acesso timestamptz, nota_final text,
  sincronizado_em timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (aluno_id, curso_id)
);
ALTER TABLE public.ac_moodle_usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ac_moodle_cursos ENABLE ROW LEVEL SECURITY;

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
    'moodle', (SELECT jsonb_build_object('usuario', to_jsonb(u) - 'sincronizado_em',
                  'cursos', coalesce((SELECT jsonb_agg(to_jsonb(c) - 'aluno_id' - 'sincronizado_em' ORDER BY c.inicio DESC NULLS LAST, c.nome)
                     FROM ac_moodle_cursos c WHERE c.aluno_id = p_aluno_id), '[]'::jsonb))
                 FROM ac_moodle_usuarios u WHERE u.aluno_id = p_aluno_id),
    'avaliacoes_cpa', coalesce((SELECT jsonb_agg(jsonb_build_object('contexto', c.contexto, 'em', c.respondido_em) ORDER BY c.respondido_em DESC)
                 FROM cpa_participacoes c WHERE c.aluno_id = p_aluno_id), '[]'::jsonb)
  ) INTO r;
  RETURN r;
END $$;
GRANT EXECUTE ON FUNCTION public.aluno_prontuario(integer) TO authenticated;
