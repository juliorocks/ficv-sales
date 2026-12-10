-- Achar o login (auth.users) pelo e-mail: a matrícula interna reaproveita login órfão (sem cadastro em alunos), como os que vieram
-- da cópia da produção. Só a service role executa.
CREATE OR REPLACE FUNCTION public.mat_auth_id_por_email(p_email text)
RETURNS uuid LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public, auth AS $$
  SELECT id FROM auth.users WHERE lower(email) = lower(p_email) LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.mat_auth_id_por_email(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mat_auth_id_por_email(text) TO service_role;
