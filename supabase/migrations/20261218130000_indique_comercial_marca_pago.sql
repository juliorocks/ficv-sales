-- Indique e Ganhe: o Comercial (is_staff) também corrige a situação (ex.: marcar "pagou"); só o admin marca o desconto aplicado.
drop policy if exists ind_indicacoes_adm on public.ind_indicacoes;
drop policy if exists ind_indicacoes_upd on public.ind_indicacoes;
create policy ind_indicacoes_upd on public.ind_indicacoes for update to authenticated using (public.is_staff()) with check (public.is_staff());

create or replace function public.ind_indicacoes_guarda() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.desconto_aplicado_em is distinct from old.desconto_aplicado_em
       or new.indicador_aluno_id is distinct from old.indicador_aluno_id or new.nome is distinct from old.nome
       or new.telefone is distinct from old.telefone or new.lead_id is distinct from old.lead_id then
      raise exception 'Só o admin altera esse campo.' using errcode = '42501';
    end if;
  end if;
  if new.status = 'pago' and old.status <> 'pago' and new.pago_em is null then new.pago_em := (now() at time zone 'America/Sao_Paulo')::date; end if;
  if new.status in ('matriculado','pago') and old.status = 'indicado' and new.matriculado_em is null then new.matriculado_em := (now() at time zone 'America/Sao_Paulo')::date; end if;
  return new;
end $$;
drop trigger if exists trg_ind_indicacoes_guarda on public.ind_indicacoes;
create trigger trg_ind_indicacoes_guarda before update on public.ind_indicacoes for each row execute function public.ind_indicacoes_guarda();
