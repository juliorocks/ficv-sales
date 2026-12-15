-- Registro de quem alterou nota/situação na prévia do Histórico Escolar (a secretaria ajusta antes de emitir)
CREATE TABLE IF NOT EXISTS public.ac_historico_alteracoes (
  id bigserial PRIMARY KEY,
  aluno_id bigint,
  curso text,
  disciplina text NOT NULL,
  campo text NOT NULL,
  anterior text,
  novo text,
  por uuid,
  em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ac_historico_alteracoes_aluno_idx ON public.ac_historico_alteracoes (aluno_id, em DESC);
ALTER TABLE public.ac_historico_alteracoes ENABLE ROW LEVEL SECURITY; -- sem policies: só pelas RPCs

CREATE OR REPLACE FUNCTION public.historico_notas_registrar(p_aluno_id bigint, p_curso text, p_alteracoes jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); n integer := 0; a jsonb;
BEGIN
  IF v_uid IS NULL OR NOT pode_editar_aluno() THEN RAISE EXCEPTION 'Sem permissão' USING ERRCODE = '42501'; END IF;
  FOR a IN SELECT * FROM jsonb_array_elements(COALESCE(p_alteracoes, '[]'::jsonb)) LOOP
    INSERT INTO ac_historico_alteracoes (aluno_id, curso, disciplina, campo, anterior, novo, por)
    VALUES (p_aluno_id, p_curso, COALESCE(a->>'disciplina', ''), COALESCE(a->>'campo', ''), a->>'de', a->>'para', v_uid);
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.historico_notas_alteracoes(p_aluno_id bigint)
RETURNS TABLE (em timestamptz, por_nome text, curso text, disciplina text, campo text, anterior text, novo text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT pode_ver_prontuario() THEN RAISE EXCEPTION 'Sem permissão' USING ERRCODE = '42501'; END IF;
  RETURN QUERY SELECT h.em, p.full_name, h.curso, h.disciplina, h.campo, h.anterior, h.novo
    FROM ac_historico_alteracoes h LEFT JOIN profiles p ON p.id = h.por WHERE h.aluno_id = p_aluno_id ORDER BY h.em DESC LIMIT 200;
END $$;
REVOKE ALL ON FUNCTION public.historico_notas_registrar(bigint, text, jsonb), public.historico_notas_alteracoes(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.historico_notas_registrar(bigint, text, jsonb), public.historico_notas_alteracoes(bigint) TO authenticated;
