-- Rematrícula no Portal do Aluno (graduação): configuração em linha única.
create table if not exists public.portal_rematricula (
  id int primary key default 1 check (id = 1),
  ativa boolean not null default true,
  semestre text not null default '2027.1',
  link text not null default 'https://bit.ly/SejaFICV',
  popup_desde date not null default '2026-12-18',
  atualizado_em timestamptz not null default now()
);
insert into public.portal_rematricula (id) values (1) on conflict do nothing;
alter table public.portal_rematricula enable row level security;
drop policy if exists portal_rematricula_ler on public.portal_rematricula;
create policy portal_rematricula_ler on public.portal_rematricula for select to authenticated using (true);
drop policy if exists portal_rematricula_escrever on public.portal_rematricula;
create policy portal_rematricula_escrever on public.portal_rematricula for all to authenticated using (public.is_admin()) with check (public.is_admin());
