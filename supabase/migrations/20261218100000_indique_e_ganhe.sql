-- Indique e Ganhe (graduação): aluno indica, cada indicado vira lead (fonte "Indicação") e o desconto é acompanhado aqui.
create table if not exists public.ind_config (
  id int primary key default 1 check (id = 1),
  ativa boolean not null default true,
  inicio date not null default '2026-12-18',
  fim date not null default '2027-02-01',
  valor_desconto numeric(10,2) not null default 100,
  max_indicacoes int not null default 4
);
insert into public.ind_config (id) values (1) on conflict do nothing;

create table if not exists public.ind_codigos (
  aluno_id uuid primary key,
  codigo text not null unique,
  criado_em timestamptz not null default now()
);

create table if not exists public.ind_indicacoes (
  id bigserial primary key,
  indicador_aluno_id uuid not null,
  indicador_nome text not null,
  indicador_cpf text,
  indicador_curso text,
  nome text not null,
  telefone text not null,
  email text,
  curso_interesse text,
  avisou boolean,
  origem text not null default 'formulario' check (origem in ('formulario','link')),
  lead_id bigint,
  lead_ja_existia boolean not null default false,
  status text not null default 'indicado' check (status in ('indicado','matriculado','pago','cancelada')),
  desconto_aplicado_em timestamptz,
  obs text,
  criado_em timestamptz not null default now()
);
create unique index if not exists ind_indicacoes_unica on public.ind_indicacoes (indicador_aluno_id, right(regexp_replace(telefone,'\D','','g'), 8));
create index if not exists ind_indicacoes_lead on public.ind_indicacoes (lead_id);

alter table public.ind_config enable row level security;
alter table public.ind_codigos enable row level security;
alter table public.ind_indicacoes enable row level security;
drop policy if exists ind_config_ler on public.ind_config;
create policy ind_config_ler on public.ind_config for select to authenticated using (true);
drop policy if exists ind_config_adm on public.ind_config;
create policy ind_config_adm on public.ind_config for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists ind_indicacoes_ler on public.ind_indicacoes;
create policy ind_indicacoes_ler on public.ind_indicacoes for select to authenticated using (public.is_staff());
drop policy if exists ind_indicacoes_adm on public.ind_indicacoes;
create policy ind_indicacoes_adm on public.ind_indicacoes for update to authenticated using (public.is_admin()) with check (public.is_admin());
