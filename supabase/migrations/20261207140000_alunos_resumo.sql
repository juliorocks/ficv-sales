-- Tela "Alunos": números-resumo da base (cadastro do Sponte + matrículas + Portal).
CREATE OR REPLACE FUNCTION public.alunos_resumo() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE r jsonb;
BEGIN
  IF NOT pode_ver_prontuario() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  WITH base AS (
    SELECT aluno_id FROM ac_alunos
    UNION SELECT aluno_id FROM sponte_matriculas WHERE aluno_id IS NOT NULL
  ), principal AS (  -- situação "principal" do aluno: Vigente > Pré > Trancado > Encerrado > Rescindido > Cancelado
    SELECT DISTINCT ON (m.aluno_id) m.aluno_id, m.situacao_id, m.nome_curso
      FROM sponte_matriculas m WHERE m.aluno_id IS NOT NULL
     ORDER BY m.aluno_id,
              CASE m.situacao_id WHEN 1 THEN 1 WHEN 6 THEN 2 WHEN 5 THEN 3 WHEN 2 THEN 4 WHEN 3 THEN 5 ELSE 6 END,
              m.data_matricula DESC NULLS LAST
  ), vig AS (
    SELECT DISTINCT ON (aluno_id) aluno_id, nome_curso FROM sponte_matriculas WHERE situacao_id = 1
     ORDER BY aluno_id, data_matricula DESC NULLS LAST
  )
  SELECT jsonb_build_object(
    'total_base',      (SELECT count(*) FROM base),
    'cadastro_ativo',  (SELECT count(*) FROM ac_alunos WHERE situacao = 'Ativo'),
    'cadastro_inativo',(SELECT count(*) FROM ac_alunos WHERE situacao IS DISTINCT FROM 'Ativo'),
    'novos_30d',       (SELECT count(*) FROM ac_alunos WHERE data_cadastro >= current_date - 30),
    'sem_matricula',   (SELECT count(*) FROM base b WHERE NOT EXISTS (SELECT 1 FROM principal p WHERE p.aluno_id = b.aluno_id)),
    'vigentes',        (SELECT count(*) FROM principal WHERE situacao_id = 1),
    'pre_matricula',   (SELECT count(*) FROM principal WHERE situacao_id = 6),
    'trancados',       (SELECT count(*) FROM principal WHERE situacao_id = 5),
    'encerrados',      (SELECT count(*) FROM principal WHERE situacao_id = 2),
    'rescindidos',     (SELECT count(*) FROM principal WHERE situacao_id = 3),
    'cancelados',      (SELECT count(*) FROM principal WHERE situacao_id = 4),
    'vigentes_pos',    (SELECT count(*) FROM vig WHERE unaccent(lower(nome_curso)) LIKE 'pos%'),
    'vigentes_graduacao', (SELECT count(*) FROM vig WHERE unaccent(lower(coalesce(nome_curso,''))) NOT LIKE 'pos%'),
    'vigentes_com_portal', (SELECT count(*) FROM vig v WHERE EXISTS (SELECT 1 FROM alunos a WHERE a.sponte_aluno_id = v.aluno_id)),
    'vigentes_inadimplentes', (SELECT count(*) FROM vig v WHERE EXISTS (
        SELECT 1 FROM sponte_parcelas s WHERE s.aluno_id = v.aluno_id AND s.situacao_parcela = 'Pendente' AND s.vencimento < current_date)),
    'vigentes_sem_email', (SELECT count(*) FROM vig v LEFT JOIN ac_alunos a ON a.aluno_id = v.aluno_id WHERE coalesce(btrim(a.email), '') = ''),
    'vigentes_sem_cpf',   (SELECT count(*) FROM vig v LEFT JOIN ac_alunos a ON a.aluno_id = v.aluno_id WHERE coalesce(btrim(a.cpf), '') = ''),
    'atualizado_em',   (SELECT max(synced_at) FROM ac_alunos)
  ) INTO r;
  RETURN r;
END $$;
GRANT EXECUTE ON FUNCTION public.alunos_resumo() TO authenticated;
