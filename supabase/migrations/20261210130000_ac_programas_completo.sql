-- Curso completo no Acadêmico (mesmas informações do cadastro de curso do Sponte): dados, matriz, autorização,
-- perfil/currículo, planos financeiros, horas complementares e documentos de matrícula.
alter table public.ac_programas
  add column if not exists sigla text,
  add column if not exists modular boolean not null default false,
  add column if not exists n_modulos int,
  add column if not exists vagas int,
  add column if not exists pt_equilibrio int,
  add column if not exists idade_minima int,
  add column if not exists min_matriculas int,
  add column if not exists max_dependencias int,
  add column if not exists tempo_max_anos int,
  add column if not exists requisitos text[] not null default '{}',
  add column if not exists coordenador text,
  add column if not exists diretores text,
  add column if not exists autorizacao jsonb not null default '{}',
  add column if not exists perfil_egresso text,
  add column if not exists curriculo text,
  add column if not exists horas_complementares int;

create table if not exists public.ac_programa_disciplinas (
  id bigserial primary key,
  programa_id bigint not null references public.ac_programas(id) on delete cascade,
  modulo int not null default 1,
  nome text not null,
  carga_horaria int,
  optativa boolean not null default false,
  ordem int not null default 0
);
create table if not exists public.ac_programa_planos (
  id bigserial primary key,
  programa_id bigint not null references public.ac_programas(id) on delete cascade,
  modulo int not null default 1,
  descricao text not null,
  ativo boolean not null default true,
  padrao boolean not null default false,
  dados jsonb not null default '{}',
  matricula_web jsonb not null default '{}'
);
create table if not exists public.ac_programa_documentos (
  id bigserial primary key,
  programa_id bigint not null references public.ac_programas(id) on delete cascade,
  nome text not null,
  obrigatorio boolean not null default true
);
create index if not exists ac_prog_disc_idx on public.ac_programa_disciplinas (programa_id, modulo, ordem);
create index if not exists ac_prog_planos_idx on public.ac_programa_planos (programa_id);
create index if not exists ac_prog_docs_idx on public.ac_programa_documentos (programa_id);

do $$ declare t text; begin
  foreach t in array array['ac_programa_disciplinas','ac_programa_planos','ac_programa_documentos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t||'_sel', t);
    execute format('create policy %I on public.%I for select using (public.is_staff())', t||'_sel', t);
    execute format('drop policy if exists %I on public.%I', t||'_adm', t);
    execute format('create policy %I on public.%I for all using (public.is_admin()) with check (public.is_admin())', t||'_adm', t);
  end loop;
end $$;
