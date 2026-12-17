-- Rematrícula: modo de teste (só os RAs listados veem; ignoram a data e a matrícula já feita).
alter table public.portal_rematricula
  add column if not exists somente_teste boolean not null default true,
  add column if not exists teste_ras text[] not null default '{}',
  add column if not exists teste_estado text check (teste_estado in ('liberada','inadimplente'));
update public.portal_rematricula set somente_teste = true, teste_ras = array['2005822'] where id = 1;
