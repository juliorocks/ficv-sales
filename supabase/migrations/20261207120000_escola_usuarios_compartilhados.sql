-- Escola e Faculdade compartilham auth.users. Estes helpers deixam as funções da Escola
-- (escola-users-admin, escola-portal-convite) darem acesso a quem já tem login sem mexer na conta alheia.
-- Só a service role executa: o navegador nunca chama.

create or replace function escola.auth_id_por_email(p_email text)
returns uuid language sql security definer stable set search_path = escola, public, extensions as $$
  select id from auth.users where lower(email) = lower(p_email) limit 1;
$$;

-- A conta também é da Faculdade (equipe ou aluno)? Então a Escola não troca senha/e-mail nem apaga o login.
create or replace function escola.conta_tem_outro_acesso(p_user uuid)
returns boolean language sql security definer stable set search_path = escola, public, extensions as $$
  select exists (select 1 from public.profiles where id = p_user)
      or exists (select 1 from public.alunos where id = p_user);
$$;

revoke all on function escola.auth_id_por_email(text) from public, anon, authenticated;
revoke all on function escola.conta_tem_outro_acesso(uuid) from public, anon, authenticated;
grant execute on function escola.auth_id_por_email(text) to service_role;
grant execute on function escola.conta_tem_outro_acesso(uuid) to service_role;
