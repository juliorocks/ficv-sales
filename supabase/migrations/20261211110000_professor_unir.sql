-- Une dois cadastros do mesmo professor: passa as disciplinas (e os dados em branco) da origem para o destino e apaga a origem.
create or replace function public.ac_professor_unir(p_origem bigint, p_destino bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Somente administrador.'; end if;
  if p_origem = p_destino then raise exception 'Escolha outro professor.'; end if;
  delete from ac_oferta_professores o using ac_oferta_professores d
    where o.professor_id = p_origem and d.professor_id = p_destino and d.oferta_id = o.oferta_id;
  update ac_oferta_professores set professor_id = p_destino where professor_id = p_origem;
  update ac_professores d set
    email = coalesce(d.email, o.email), foto_url = coalesce(d.foto_url, o.foto_url), moodle_user_id = coalesce(d.moodle_user_id, o.moodle_user_id),
    profile_id = coalesce(d.profile_id, o.profile_id)
    from ac_professores o where o.id = p_origem and d.id = p_destino;
  delete from ac_professores where id = p_origem;
end $$;
revoke all on function public.ac_professor_unir(bigint, bigint) from public, anon;
grant execute on function public.ac_professor_unir(bigint, bigint) to authenticated;
