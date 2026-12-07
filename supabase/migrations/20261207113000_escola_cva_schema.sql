-- ============================================================
-- Escola (Connect Academy / CVA) dentro do banco único, no schema `escola`.
-- Gerada a partir das 59 migrations do CVA (2026-12-07), com estas mudanças:
--  * tudo vive em `escola` (profiles, teams, sponte_* e is_admin/is_staff NÃO colidem com o `public` da Faculdade);
--  * sem gatilho em auth.users: quem acessa a Escola é quem tem linha em escola.profiles (criada pelo admin);
--  * sem promoção de todos os usuários a admin, sem pg_cron/pg_net (crons criados à parte, desligados);
--  * buckets renomeados com prefixo escola- (escola-avatars, escola-conversas-anexos);
--  * toda função fixa search_path = escola, public, extensions (senão enxergaria o profiles da Faculdade).
-- ============================================================
create schema if not exists escola;
set search_path = escola, public, extensions;


-- ===== 20260926120000_integrations.sql =====
-- ============================================================
-- Connect Academy — área de integrações (conexões API)
-- Tabela central de integrações + tabelas de dados do Sponte.
--
-- `integrations.credentials` guarda segredos (token/senha de API).
-- Por isso NÃO há policy de RLS para `anon`/`authenticated` aqui —
-- só o service_role (usado pelas Edge Functions) acessa a tabela.
-- O frontend nunca lê essa tabela direto: sempre via Edge Function,
-- que devolve os dados já mascarados.
-- ============================================================

create table if not exists integrations (
  id                uuid primary key default gen_random_uuid(),
  provider          text not null unique,
  display_name      text not null,
  status            text not null default 'disconnected'
                       check (status in ('disconnected', 'connected', 'error')),
  credentials       jsonb not null default '{}'::jsonb,
  last_sync_at      timestamptz,
  last_sync_status  text,
  last_error        text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

alter table integrations enable row level security;

create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_integrations_updated_at on integrations;
create trigger trg_integrations_updated_at
  before update on integrations
  for each row execute function set_updated_at();

insert into integrations (provider, display_name, status)
values ('sponte', 'Sponte', 'disconnected')
on conflict (provider) do nothing;

-- ============================================================
-- Dados sincronizados do Sponte CRM (matrículas e parcelas)
-- ============================================================

create table if not exists sponte_matriculas (
  id                      uuid default gen_random_uuid() primary key,
  contrato_id             integer not null unique,
  aluno_id                integer not null,
  aluno                   text,
  turma_id                integer,
  nome_turma              text,
  nome_curso              text,
  curso_id                text,
  situacao_id             integer,
  situacao                text,
  data_matricula          date,
  data_inicio             date,
  data_termino            date,
  data_encerramento       date,
  contratante             text,
  numero_contrato         text,
  financeiro_lancado      text,
  nome_matriz_curricular  text,
  tipo_contrato_id        integer,
  celular                 text,
  synced_at               timestamptz default now(),
  created_at              timestamptz default now()
);

create index if not exists idx_sponte_mat_data     on sponte_matriculas(data_matricula);
create index if not exists idx_sponte_mat_turma    on sponte_matriculas(turma_id);
create index if not exists idx_sponte_mat_curso    on sponte_matriculas(nome_curso);
create index if not exists idx_sponte_mat_situacao on sponte_matriculas(situacao_id);

create table if not exists sponte_parcelas (
  id                uuid default gen_random_uuid() primary key,
  conta_receber_id  bigint not null,
  numero_parcela    text,
  aluno_id          integer,
  situacao_parcela  text,
  data_pagamento    date,
  vencimento        date,
  valor_parcela     numeric(12,2),
  valor_pago        numeric(12,2),
  forma_cobranca    text,
  categoria         text,
  categoria_id      integer,
  sacado            text,
  conta_creditar    text,
  synced_at         timestamptz default now(),
  unique(conta_receber_id, numero_parcela)
);

create index if not exists idx_sponte_parc_pagamento  on sponte_parcelas(data_pagamento);
create index if not exists idx_sponte_parc_vencimento on sponte_parcelas(vencimento);
create index if not exists idx_sponte_parc_aluno      on sponte_parcelas(aluno_id);
create index if not exists idx_sponte_parc_situacao   on sponte_parcelas(situacao_parcela);

alter table sponte_matriculas enable row level security;
alter table sponte_parcelas   enable row level security;

create policy "authenticated_read_sponte_mat" on sponte_matriculas
  for select using (auth.role() = 'authenticated');

create policy "authenticated_read_sponte_parc" on sponte_parcelas
  for select using (auth.role() = 'authenticated');

-- ===== 20260927100000_users_teams_roles.sql =====
-- ============================================================
-- Connect Academy — usuários, equipes e roles
--
-- role: apenas 'admin' | 'agent' por enquanto (texto simples + CHECK,
-- igual ao ficv-sales-1 — trocar por uma tabela de roles só quando
-- surgir um terceiro papel de verdade).
-- ============================================================

create table if not exists teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  color       text not null default '#5551FF',
  icon        text not null default '👥',
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists trg_teams_updated_at on teams;
create trigger trg_teams_updated_at
  before update on teams
  for each row execute function set_updated_at();

create table if not exists profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text,
  full_name  text,
  role       text not null default 'agent' check (role in ('admin', 'agent')),
  team_id    uuid references teams(id) on delete set null,
  avatar_url text,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on profiles;
create trigger trg_profiles_updated_at
  before update on profiles
  for each row execute function set_updated_at();

-- ── Helpers de RLS (SECURITY DEFINER: evita recursão nas próprias
--    policies de `profiles`, já que a função enxerga a tabela sem RLS) ──

create or replace function is_staff()
returns boolean as $$
  select exists (
    select 1 from profiles where id = auth.uid() and role in ('admin', 'agent') and active
  );
$$ language sql security definer stable;

create or replace function is_admin()
returns boolean as $$
  select exists (
    select 1 from profiles where id = auth.uid() and role = 'admin' and active
  );
$$ language sql security definer stable;

-- ── Cria o profile automaticamente quando um usuário é criado no Auth ──

create or replace function handle_new_auth_user()
returns trigger as $$
begin
  insert into escola.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', new.email), 'agent')
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer set search_path = escola, public, extensions;

-- (gatilho em auth.users removido: banco compartilhado)

-- Backfill do usuário já criado manualmente (antes deste trigger existir)
-- e promoção a admin — é o primeiro/único usuário do sistema até aqui.
-- (promoção em massa a admin removida)

-- ── Trava campos sensíveis: só admin (ou o service_role das Edge
--    Functions) pode mudar role/team_id/active de um profile. Sem isso,
--    a policy de UPDATE "self" abaixo permitiria um usuário se promover.

create or replace function protect_profile_privileged_fields()
returns trigger as $$
begin
  if auth.role() <> 'service_role' and not is_admin() then
    if new.role is distinct from old.role
       or new.active is distinct from old.active
       or new.team_id is distinct from old.team_id then
      raise exception 'Apenas administradores podem alterar role, active ou team_id';
    end if;
  end if;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists trg_protect_profile_privileged on profiles;
create trigger trg_protect_profile_privileged
  before update on profiles
  for each row execute function protect_profile_privileged_fields();

-- ── RLS ──

alter table profiles enable row level security;
alter table teams    enable row level security;

create policy "profiles_select_staff_or_self" on profiles
  for select using (is_staff() or id = auth.uid());

-- Só o próprio usuário edita seu profile por aqui (full_name/avatar_url);
-- role/team_id/active de outros usuários passam pela Edge Function
-- `users-admin` (service_role, ignora RLS).
create policy "profiles_update_self" on profiles
  for update using (id = auth.uid());

create policy "teams_select_staff" on teams
  for select using (is_staff());

create policy "teams_write_admin" on teams
  for all using (is_admin()) with check (is_admin());

-- ============================================================
-- Avatares dos usuários (bucket público — só a foto, nada sensível;
-- cada usuário só escreve dentro da sua própria pasta `<user_id>/`)
-- ============================================================

insert into storage.buckets (id, name, public)
values ('escola-avatars', 'escola-avatars', true)
on conflict (id) do nothing;

create policy "escola_avatars_self_write" on storage.objects
  for all
  using (bucket_id = 'escola-avatars' and name like auth.uid()::text || '/%')
  with check (bucket_id = 'escola-avatars' and name like auth.uid()::text || '/%');

-- ===== 20260928090000_team_icon_lucide.sql =====
-- `teams.icon` passa a guardar o nome de um ícone lucide-react (ex.: "Users",
-- "Briefcase") em vez de um emoji solto, pra dar pra escolher visualmente.
alter table teams alter column icon set default 'Users';

update teams set icon = 'Users' where icon = '👥';

-- ===== 20260929120000_lista_espera.sql =====
-- ============================================================
-- Connect Academy — Lista de Espera
--
-- Substitui a planilha manual "Lista de Espera — Ano Letivo 2027..." da
-- Cidade Viva Academy como fonte de verdade. NÃO vem do Sponte: quem entra
-- na lista e para qual turma é decisão humana (secretaria/comercial),
-- lançada direto nesta tabela.
--
-- Campos de funil (prioridade, status de contato) e turno são `text` livre
-- com opções curadas no front (ver src/lib/lista-espera-options.ts) — não
-- enum/check rígido no banco — pra secretaria poder ajustar o texto de um
-- estágio sem precisar de deploy/migration, e pra não quebrar a importação
-- do histórico (que tem lixo de digitação em TURNO, ex: "TURMA A").
--
-- `sponte_aluno_id` é um vínculo opcional, preenchido à mão pelo staff ao
-- achar o aluno em `sponte_matriculas`. Nenhum sync escreve nele, e nada
-- lê esse vínculo pra sobrescrever `status`/`contato_status` automaticamente
-- — o Sponte só empresta sinais (adimplência, matrícula vigente) pra tela,
-- a decisão do funil continua sendo humana.
-- ============================================================

create table if not exists lista_espera (
  id                uuid primary key default gen_random_uuid(),
  status            text not null default 'Ativo'
                       check (status in ('Ativo', 'Inativo')),
  serie             text not null,
  turno             text not null default 'Qualquer',
  ano_letivo        integer not null,
  data_entrada      date not null default current_date,
  nome_aluno        text not null,
  nome_responsavel  text,
  telefone          text,
  email             text,
  adicionado_por    text,
  prioridade        text not null default 'Não tem prioridade',
  contato_status    text not null default 'Não contatado',
  observacoes       text,
  sponte_aluno_id   integer,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists idx_lista_espera_ano_status_serie on lista_espera(ano_letivo, status, serie);
create index if not exists idx_lista_espera_data_entrada      on lista_espera(data_entrada);
create index if not exists idx_lista_espera_sponte_aluno      on lista_espera(sponte_aluno_id)
  where sponte_aluno_id is not null;

drop trigger if exists trg_lista_espera_updated_at on lista_espera;
create trigger trg_lista_espera_updated_at
  before update on lista_espera
  for each row execute function set_updated_at();

alter table lista_espera enable row level security;

-- Operação do dia a dia da secretaria/comercial — não é admin-only.
create policy "lista_espera_all_staff" on lista_espera
  for all using (is_staff()) with check (is_staff());

-- ============================================================
-- Agregações pro dashboard, calculadas no Postgres — evita trazer milhares
-- de linhas pro browser só pra somar.
--
-- `security_invoker = true` é obrigatório: sem isso a view roda com o
-- privilégio de quem a criou (bypassa RLS) em vez de checar `is_staff()`
-- para o usuário autenticado que está de fato consultando.
-- ============================================================

create or replace view lista_espera_stats_turma
  with (security_invoker = true) as
select
  ano_letivo,
  serie,
  count(*) filter (where status = 'Ativo')   as ativos,
  count(*) filter (where status = 'Inativo') as inativos,
  count(*)                                    as total
from lista_espera
group by ano_letivo, serie;

-- "Tempo na lista" em baldes, cruzado por turma. Function (não view) porque
-- precisa parametrizar por ano letivo. SECURITY INVOKER é o default (sem
-- `security definer`), então a RLS de `lista_espera` é respeitada.
create or replace function get_lista_espera_tempo_na_lista(p_ano_letivo integer default null)
returns table (
  serie  text,
  bucket text,
  total  integer
)
language sql
stable
as $$
  select
    serie,
    case
      when (current_date - data_entrada) <= 30  then 'Até 30 dias'
      when (current_date - data_entrada) <= 90  then '31-90 dias'
      when (current_date - data_entrada) <= 180 then '91-180 dias'
      when (current_date - data_entrada) <= 365 then '181-365 dias'
      else 'Mais de 365 dias'
    end as bucket,
    count(*)::integer as total
  from lista_espera
  where status = 'Ativo'
    and (p_ano_letivo is null or ano_letivo = p_ano_letivo)
  group by serie, bucket;
$$;

-- ===== 20260929130000_lista_espera_stats_int_cast.sql =====
-- `count(*)` no Postgres é `bigint`, e o PostgREST serializa `bigint` como
-- STRING no JSON (pra não perder precisão em números grandes) — o que faz o
-- Recharts receber "118" em vez de 118 e não desenhar as barras. A function
-- `get_lista_espera_tempo_na_lista` já fazia `::integer`; faltava aqui.
--
-- `create or replace view` não permite mudar o tipo de uma coluna existente,
-- então precisa dropar e recriar.

drop view if exists lista_espera_stats_turma;

create view lista_espera_stats_turma
  with (security_invoker = true) as
select
  ano_letivo,
  serie,
  count(*) filter (where status = 'Ativo')::integer   as ativos,
  count(*) filter (where status = 'Inativo')::integer as inativos,
  count(*)::integer                                    as total
from lista_espera
group by ano_letivo, serie;

-- ===== 20260929140000_lista_espera_dashboard_filters.sql =====
-- Dashboard da Lista de Espera ganha os mesmos filtros da tela de gestão
-- (ano letivo, série, status, turno). A view `lista_espera_stats_turma` só
-- agrupava por ano — vira function parametrizável; `get_lista_espera_tempo_na_lista`
-- ganha os mesmos 3 filtros novos além do que já tinha.
--
-- `create or replace function` não permite mudar a lista de parâmetros (isso
-- cria uma sobrecarga, não substitui) — por isso o drop explícito antes.

drop view if exists lista_espera_stats_turma;
drop function if exists get_lista_espera_tempo_na_lista(integer);

create function get_lista_espera_stats_turma(
  p_ano_letivo integer default null,
  p_serie      text    default null,
  p_turno      text    default null,
  p_status     text    default null
)
returns table (
  serie    text,
  ativos   integer,
  inativos integer,
  total    integer
)
language sql
stable
as $$
  select
    serie,
    count(*) filter (where status = 'Ativo')::integer   as ativos,
    count(*) filter (where status = 'Inativo')::integer as inativos,
    count(*)::integer                                    as total
  from lista_espera
  where (p_ano_letivo is null or ano_letivo = p_ano_letivo)
    and (p_serie is null or serie = p_serie)
    and (p_turno is null or turno = p_turno)
    and (p_status is null or status = p_status)
  group by serie;
$$;

create function get_lista_espera_tempo_na_lista(
  p_ano_letivo integer default null,
  p_serie      text    default null,
  p_turno      text    default null,
  p_status     text    default null
)
returns table (
  serie  text,
  bucket text,
  total  integer
)
language sql
stable
as $$
  select
    serie,
    case
      when (current_date - data_entrada) <= 30  then 'Até 30 dias'
      when (current_date - data_entrada) <= 90  then '31-90 dias'
      when (current_date - data_entrada) <= 180 then '91-180 dias'
      when (current_date - data_entrada) <= 365 then '181-365 dias'
      else 'Mais de 365 dias'
    end as bucket,
    count(*)::integer as total
  from lista_espera
  where (p_ano_letivo is null or ano_letivo = p_ano_letivo)
    and (p_serie is null or serie = p_serie)
    and (p_turno is null or turno = p_turno)
    and (p_status is null or status = p_status)
  group by serie, bucket;
$$;

-- ===== 20260929150000_capacidade_turmas.sql =====
-- ============================================================
-- Capacidade de Turmas — vagas/capacidade por turma, sincronizadas do Sponte
-- (GetTurmas já traz MaxAlunos e VagasOcupadas nativos e atualizados), mais
-- um overlay manual só pra "Capacidade Legal" (regra própria da escola, não
-- existe no Sponte — confirmado com o usuário).
--
-- Escopo desta etapa (combinado com o usuário): capacidade real + vagas
-- ocupadas + matrículas por dia, tudo derivado do que o Sponte já sincroniza.
-- Novato/veterano, vagas p/ veteranos e índice de rematrícula ficam pra uma
-- próxima etapa (dependem de mapear qual turma de um ano vira qual no ano
-- seguinte — ainda não definido).
-- ============================================================

create table if not exists sponte_turmas (
  id                      uuid default gen_random_uuid() primary key,
  turma_id                integer not null unique,
  nome                    text,
  sigla                   text,
  situacao                text,
  turno                   text,
  curso_id                integer,
  curso                   text,
  ano_letivo              integer,
  data_inicio             date,
  data_termino            date,
  max_alunos              integer,
  vagas_ocupadas          integer,
  matriz_curricular       text,
  observacao              text,
  horario                 text,
  professor_regente       text,
  synced_at               timestamptz default now(),
  created_at              timestamptz default now()
);

create index if not exists idx_sponte_turmas_ano on sponte_turmas(ano_letivo);

alter table sponte_turmas enable row level security;

create policy "authenticated_read_sponte_turmas" on sponte_turmas
  for select using (auth.role() = 'authenticated');

-- Overlay manual: só a capacidade legal, editável pelo staff. 1:1 com a turma
-- do Sponte (turma_id), sem duplicar nenhum campo que o Sponte já fornece.
create table if not exists turma_capacidade_legal (
  turma_id          integer primary key references sponte_turmas(turma_id) on delete cascade,
  capacidade_legal  integer not null,
  updated_at        timestamptz not null default now()
);

drop trigger if exists trg_turma_capacidade_legal_updated_at on turma_capacidade_legal;
create trigger trg_turma_capacidade_legal_updated_at
  before update on turma_capacidade_legal
  for each row execute function set_updated_at();

alter table turma_capacidade_legal enable row level security;

create policy "turma_capacidade_legal_all_staff" on turma_capacidade_legal
  for all using (is_staff()) with check (is_staff());

-- ===== 20260929160000_matriculas_por_dia.sql =====
-- "Matrículas por dia" — contagem real de matrículas do Sponte por data,
-- pras turmas de um ano letivo. Derivado 100% do que já é sincronizado
-- (sponte_matriculas.turma_id -> sponte_turmas.ano_letivo), sem entrada manual.
create or replace function get_matriculas_por_dia(p_ano_letivo integer)
returns table (
  dia   date,
  total integer
)
language sql
stable
as $$
  select
    m.data_matricula as dia,
    count(*)::integer as total
  from sponte_matriculas m
  where m.turma_id in (select turma_id from sponte_turmas where ano_letivo = p_ano_letivo)
    and m.data_matricula is not null
  group by m.data_matricula
  order by m.data_matricula;
$$;

-- ===== 20260929170000_lista_espera_origem_novatos.sql =====
-- "Origem dos Alunos Novatos" + "Como os Novatos Conheceram a EICV" — confirmado
-- com o usuário: preenchido junto com a própria Lista de Espera, no momento em
-- que o registro vira matrícula (não é uma tela/fonte separada). Dois campos
-- novos, opcionais, na mesma tabela.
--
-- `escola_origem` fica `text` livre (a lista de escolas anteriores cresce sem
-- limite, não é um catálogo fechado). `como_conheceu` tem opções curadas no
-- front (mesmo padrão de `prioridade`/`contato_status`), então também fica
-- `text` livre aqui.

alter table lista_espera
  add column if not exists escola_origem text,
  add column if not exists como_conheceu text;

-- Duas agregações pro dashboard, com os mesmos 4 filtros dos outros widgets.
-- Só conta quem de fato tem o campo preenchido (staff preenche só nos
-- registros que viraram matrícula de aluno novo).

create or replace function get_lista_espera_por_escola_origem(
  p_ano_letivo integer default null,
  p_serie      text    default null,
  p_turno      text    default null,
  p_status     text    default null
)
returns table (escola_origem text, total integer)
language sql
stable
as $$
  select escola_origem, count(*)::integer as total
  from lista_espera
  where escola_origem is not null and escola_origem <> ''
    and (p_ano_letivo is null or ano_letivo = p_ano_letivo)
    and (p_serie is null or serie = p_serie)
    and (p_turno is null or turno = p_turno)
    and (p_status is null or status = p_status)
  group by escola_origem
  order by total desc;
$$;

create or replace function get_lista_espera_por_como_conheceu(
  p_ano_letivo integer default null,
  p_serie      text    default null,
  p_turno      text    default null,
  p_status     text    default null
)
returns table (como_conheceu text, total integer)
language sql
stable
as $$
  select como_conheceu, count(*)::integer as total
  from lista_espera
  where como_conheceu is not null and como_conheceu <> ''
    and (p_ano_letivo is null or ano_letivo = p_ano_letivo)
    and (p_serie is null or serie = p_serie)
    and (p_turno is null or turno = p_turno)
    and (p_status is null or status = p_status)
  group by como_conheceu
  order by total desc;
$$;

-- ===== 20260929180000_dashboard_periodo_e_drilldown.sql =====
-- ============================================================
-- Dashboard: correção do filtro de Ano Letivo + período flexível pra
-- "Matrículas por dia" + drilldown de quem matriculou.
-- ============================================================

-- Bug real: os selects de ano letivo buscavam todas as linhas de lista_espera
-- só pra deduplicar no cliente — com 1665+ linhas, isso é frágil (qualquer
-- limite de linha no meio do caminho esconde anos com poucos registros, ex:
-- 2029 com só 7 linhas). DISTINCT de verdade no banco resolve de vez.
create or replace function get_dashboard_anos_letivos()
returns table (ano_letivo integer)
language sql
stable
as $$
  select ano_letivo from lista_espera where ano_letivo is not null
  union
  select ano_letivo from sponte_turmas where ano_letivo is not null
  order by 1;
$$;

-- "Matrículas por dia" por período de calendário (hoje/ontem/semana/mês/
-- semestre/ano/personalizado), não mais preso a um ano letivo só — junta com
-- sponte_turmas (inner join) pra contar só matrícula de turma de verdade,
-- não contratos de atividade extra (oficina, evento, aula campo etc.) que
-- também aparecem em sponte_matriculas.
create or replace function get_matriculas_por_dia_periodo(
  p_start date,
  p_end   date
)
returns table (
  dia   date,
  total integer
)
language sql
stable
as $$
  select m.data_matricula as dia, count(*)::integer as total
  from sponte_matriculas m
  join sponte_turmas t on t.turma_id = m.turma_id
  where m.data_matricula between p_start and p_end
  group by m.data_matricula
  order by m.data_matricula;
$$;

-- Drilldown: quem matriculou num período (opcionalmente filtrado por turma,
-- turno e busca por nome) — alimenta a tabela "Matriculados" do dashboard.
create or replace function get_matriculados_periodo(
  p_start  date,
  p_end    date,
  p_serie  text default null,
  p_turno  text default null,
  p_busca  text default null
)
returns table (
  aluno          text,
  nome_turma     text,
  nome_curso     text,
  turno          text,
  situacao       text,
  data_matricula date
)
language sql
stable
as $$
  select m.aluno, m.nome_turma, t.curso as nome_curso, t.turno, m.situacao, m.data_matricula
  from sponte_matriculas m
  join sponte_turmas t on t.turma_id = m.turma_id
  where m.data_matricula between p_start and p_end
    and (p_serie is null or t.curso = p_serie)
    and (p_turno is null or t.turno = p_turno)
    and (p_busca is null or m.aluno ilike '%' || p_busca || '%')
  order by m.data_matricula desc, m.aluno;
$$;

-- ===== 20260929190000_matriculados_aluno_id.sql =====
-- Adiciona aluno_id no retorno de get_matriculados_periodo — necessário pra
-- agrupar as várias matrículas de um mesmo aluno no drilldown do dashboard
-- (agrupar só pelo nome arriscaria juntar duas pessoas homônimas).
--
-- `create or replace function` não permite mudar o RETURNS TABLE de uma
-- function existente — precisa dropar antes.
drop function if exists get_matriculados_periodo(date, date, text, text, text);

create function get_matriculados_periodo(
  p_start  date,
  p_end    date,
  p_serie  text default null,
  p_turno  text default null,
  p_busca  text default null
)
returns table (
  aluno_id       integer,
  aluno          text,
  nome_turma     text,
  nome_curso     text,
  turno          text,
  situacao       text,
  data_matricula date
)
language sql
stable
as $$
  select m.aluno_id, m.aluno, m.nome_turma, t.curso as nome_curso, t.turno, m.situacao, m.data_matricula
  from sponte_matriculas m
  join sponte_turmas t on t.turma_id = m.turma_id
  where m.data_matricula between p_start and p_end
    and (p_serie is null or t.curso = p_serie)
    and (p_turno is null or t.turno = p_turno)
    and (p_busca is null or m.aluno ilike '%' || p_busca || '%')
  order by m.data_matricula desc, m.aluno;
$$;

-- ===== 20260930100000_sponte_sync_cron.sql =====
-- ============================================================
-- Sincronização automática do Sponte a cada 15 minutos.
--
-- Até aqui, `sponte-sync` só rodava quando alguém clicava em
-- "Sincronizar agora" (Integrações) — dashboards como "Matrículas por
-- dia" pareciam ao vivo mas na prática só refletiam a última vez que
-- alguém apertou o botão. pg_cron + pg_net chamam a Edge Function
-- sozinhos, sem depender de infra externa (GitHub Actions, servidor).
--
-- A anon key usada pra chamar a função fica no Vault (`sponte_sync_anon_key`,
-- criada via `vault.create_secret` fora desta migration) — nunca commitada
-- em texto puro. mode "full" cobre matrículas + parcelas + turmas; os
-- defaults de cada sync (últimos 3 dias pra matrículas/parcelas) já são
-- leves o bastante pra rodar nessa frequência.
-- ============================================================




-- (cron removido: criado à parte na AWS)

-- ===== 20260930110000_comparativo_dia_sequencial.sql =====
-- ============================================================
-- Comparativo de matrículas por "dia sequencial" (dia útil desde a
-- abertura da campanha de cada ano letivo) + taxa de rematrícula.
--
-- "Dia sequencial" pula fim de semana (a planilha do usuário confirma:
-- 03/10 -> 06/10, pulando sáb/dom), então é contagem de dias úteis
-- (seg-sex) desde a abertura, não dias corridos. A "abertura" de cada
-- ano letivo é aproximada pela primeira matrícula real sincronizada
-- daquele ano (não temos uma data configurada em lugar nenhum) —
-- funciona bem porque é exatamente isso que a coluna "1º dia" da
-- planilha do usuário também parece assumir.
--
-- "Novato" não existe no Sponte — aproximado por "primeira matrícula
-- que esse aluno_id já teve em todo o histórico sincronizado". Só é
-- confiável a partir de quando a sincronização começou (meados de
-- 2025); alguém que é veterano de antes disso pode aparecer como
-- novato até a base de histórico ficar mais funda.
-- ============================================================

create or replace function get_matriculas_dia_sequencial()
returns table (
  ano_letivo     integer,
  dia            date,
  dia_sequencial integer,
  total          integer,
  novatos        integer
)
language sql
stable
as $$
  with primeiro_por_aluno as (
    select aluno_id, min(data_matricula) as primeira_data
    from sponte_matriculas
    where data_matricula is not null
    group by aluno_id
  ),
  dia_ano as (
    select
      t.ano_letivo,
      m.data_matricula as dia,
      count(distinct m.aluno_id) as total,
      count(distinct m.aluno_id) filter (
        where exists (
          select 1 from primeiro_por_aluno p
          where p.aluno_id = m.aluno_id and p.primeira_data = m.data_matricula
        )
      ) as novatos
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where m.data_matricula is not null
    group by t.ano_letivo, m.data_matricula
  ),
  abertura as (
    select ano_letivo, min(dia) as data_abertura
    from dia_ano
    group by ano_letivo
  )
  select
    d.ano_letivo,
    d.dia,
    (
      select count(*)::integer
      from generate_series(a.data_abertura, d.dia, interval '1 day') s(x)
      where extract(isodow from s.x) < 6
    ) as dia_sequencial,
    d.total::integer,
    d.novatos::integer
  from dia_ano d
  join abertura a on a.ano_letivo = d.ano_letivo
  order by d.ano_letivo, d.dia;
$$;

-- Taxa de rematrícula: dos alunos Vigentes no ano anterior, quantos %
-- têm qualquer matrícula no ano atual (em qualquer turma — não exige
-- mapear qual turma "vira" qual, que ainda não está definido).
create or replace function get_taxa_rematricula(p_ano_anterior integer, p_ano_atual integer)
returns table (
  veteranos_esperados     integer,
  veteranos_matriculados  integer,
  taxa                    numeric
)
language sql
stable
as $$
  with ano_anterior_vigentes as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_anterior and m.situacao = 'Vigente'
  ),
  ano_atual_matriculados as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_atual
  ),
  rematriculados as (
    select a.aluno_id
    from ano_anterior_vigentes a
    where a.aluno_id in (select aluno_id from ano_atual_matriculados)
  )
  select
    (select count(*) from ano_anterior_vigentes)::integer as veteranos_esperados,
    (select count(*) from rematriculados)::integer as veteranos_matriculados,
    case when (select count(*) from ano_anterior_vigentes) = 0 then 0
      else round(100.0 * (select count(*) from rematriculados) / (select count(*) from ano_anterior_vigentes), 1)
    end as taxa;
$$;

-- ===== 20260930120000_fix_dia_sequencial_fds.sql =====
-- Fix: existem matrículas reais registradas em fim de semana no Sponte
-- (processamento administrativo fora de hora, provavelmente). A versão
-- anterior contava dia útil "até a data", então sábado/domingo colidiam
-- com o dia_sequencial da sexta-feira anterior SEM somar os totais —
-- cada um virava uma linha própria com o mesmo dia_sequencial, quebrando
-- o gráfico (dois pontos empilhados no mesmo X). Agora dobra sábado/
-- domingo pro dia útil anterior (sexta) e soma tudo junto nesse balde.
drop function if exists get_matriculas_dia_sequencial();

create function get_matriculas_dia_sequencial()
returns table (
  ano_letivo     integer,
  dia            date,
  dia_sequencial integer,
  total          integer,
  novatos        integer
)
language sql
stable
as $$
  with primeiro_por_aluno as (
    select aluno_id, min(data_matricula) as primeira_data
    from sponte_matriculas
    where data_matricula is not null
    group by aluno_id
  ),
  mapeado as (
    select
      t.ano_letivo,
      m.aluno_id,
      m.data_matricula,
      case extract(isodow from m.data_matricula)
        when 6 then m.data_matricula - 1  -- sábado -> sexta-feira
        when 7 then m.data_matricula - 2  -- domingo -> sexta-feira
        else m.data_matricula
      end as dia_util
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where m.data_matricula is not null
  ),
  dia_ano as (
    select
      ano_letivo,
      dia_util as dia,
      count(distinct aluno_id) as total,
      count(distinct aluno_id) filter (
        where exists (
          select 1 from primeiro_por_aluno p
          where p.aluno_id = mapeado.aluno_id and p.primeira_data = mapeado.data_matricula
        )
      ) as novatos
    from mapeado
    group by ano_letivo, dia_util
  ),
  abertura as (
    select ano_letivo, min(dia) as data_abertura
    from dia_ano
    group by ano_letivo
  )
  select
    d.ano_letivo,
    d.dia,
    (
      select count(*)::integer
      from generate_series(a.data_abertura, d.dia, interval '1 day') s(x)
      where extract(isodow from s.x) < 6
    ) as dia_sequencial,
    d.total::integer,
    d.novatos::integer
  from dia_ano d
  join abertura a on a.ano_letivo = d.ano_letivo
  order by d.ano_letivo, d.dia;
$$;

-- ===== 20261006100000_transferencias.sql =====
-- ============================================================
-- Transferências — solicitações de transferência/saída de alunos,
-- substitui a planilha "Transferência 2026/2027" da Cidade Viva Academy.
--
-- Não vem do Sponte (é controle manual da secretaria/coordenação, como a
-- Lista de Espera foi). Vínculo com `sponte_matriculas` é opcional, feito
-- por busca de nome (não existe RA/NumeroMatricula no GetMatriculas que já
-- sincronizamos — só no GetAlunos, que ainda não sincronizamos).
--
-- Campos de WHO?/WHERE? da planilha original (pessoa + "Canva") viraram um
-- único campo livre `responsavel_caso` — confirmado com o usuário que pode
-- simplificar, não precisa duplicar ferramenta/local.
-- ============================================================

create table if not exists transferencias (
  id                      uuid primary key default gen_random_uuid(),
  status                  text not null default 'Em Produção',
  ano_letivo              integer not null,
  aluno_nome              text not null,
  ra                      text,
  ultima_turma            text,
  responsavel_nome        text,
  telefone                text,
  ano_ingresso            integer,
  data_solicitacao        date not null default current_date,
  motivo                  text,
  desconto_atual          numeric(5,2),
  observacoes             text,
  feedback_coordenacao    text,
  resultado               text,
  responsavel_caso        text,
  sponte_aluno_id         integer,
  adicionado_por          text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create index if not exists idx_transferencias_ano_status on transferencias(ano_letivo, status);
create index if not exists idx_transferencias_resultado   on transferencias(resultado);

drop trigger if exists trg_transferencias_updated_at on transferencias;
create trigger trg_transferencias_updated_at
  before update on transferencias
  for each row execute function set_updated_at();

alter table transferencias enable row level security;

create policy "transferencias_all_staff" on transferencias
  for all using (is_staff()) with check (is_staff());

-- ===== 20261015100000_roles_admin_supervisor_agente.sql =====
-- ============================================================
-- Papéis de usuário: admin | supervisor | agente (antes: admin | agent).
--
-- Regras:
--  - admin: tudo, inclusive gestão de usuários e equipes.
--  - supervisor: opera todos os módulos e pode excluir registros.
--  - agente: opera todos os módulos, mas só cria e edita (não exclui).
-- Usuários de Gestão (Usuários/Equipes) continuam só para admin.
-- ============================================================

-- 1) Renomeia os papéis existentes e troca o CHECK
alter table profiles drop constraint if exists profiles_role_check;
update profiles set role = 'agente' where role = 'agent';
alter table profiles alter column role set default 'agente';
alter table profiles add constraint profiles_role_check check (role in ('admin', 'supervisor', 'agente'));

-- 2) Trigger de novo usuário: papel padrão agora é 'agente'
create or replace function handle_new_auth_user()
returns trigger as $$
begin
  insert into escola.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', new.email), 'agente')
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer set search_path = escola, public, extensions;

-- 3) Helpers de RLS
create or replace function is_staff()
returns boolean as $$
  select exists (
    select 1 from profiles where id = auth.uid() and role in ('admin', 'supervisor', 'agente') and active
  );
$$ language sql security definer stable;

create or replace function is_supervisor_or_admin()
returns boolean as $$
  select exists (
    select 1 from profiles where id = auth.uid() and role in ('admin', 'supervisor') and active
  );
$$ language sql security definer stable;

-- 4) Exclusão de registros: só admin/supervisor (agente cria e edita).
--    Lista de Espera
drop policy if exists "lista_espera_all_staff" on lista_espera;
create policy "lista_espera_select_staff" on lista_espera for select using (is_staff());
create policy "lista_espera_insert_staff" on lista_espera for insert with check (is_staff());
create policy "lista_espera_update_staff" on lista_espera for update using (is_staff()) with check (is_staff());
create policy "lista_espera_delete_supervisor" on lista_espera for delete using (is_supervisor_or_admin());

--    Transferências
drop policy if exists "transferencias_all_staff" on transferencias;
create policy "transferencias_select_staff" on transferencias for select using (is_staff());
create policy "transferencias_insert_staff" on transferencias for insert with check (is_staff());
create policy "transferencias_update_staff" on transferencias for update using (is_staff()) with check (is_staff());
create policy "transferencias_delete_supervisor" on transferencias for delete using (is_supervisor_or_admin());

-- ===== 20261015120000_dia_sequencial_so_validas.sql =====
-- Matrículas válidas para o comparativo e o relatório: contratos Cancelados
-- ou Rescindidos não são matrícula. Antes eles entravam na contagem (ex.: em
-- 16/12/2025 eram 112 de 955). Mantém o alinhamento por dia útil e a regra de
-- fim de semana já existentes.
create or replace function get_matriculas_dia_sequencial()
returns table (
  ano_letivo     integer,
  dia            date,
  dia_sequencial integer,
  total          integer,
  novatos        integer
)
language sql
stable
as $$
  with primeiro_por_aluno as (
    select aluno_id, min(data_matricula) as primeira_data
    from sponte_matriculas
    where data_matricula is not null
    group by aluno_id
  ),
  validas as (
    select
      t.ano_letivo,
      m.aluno_id,
      m.data_matricula,
      case extract(isodow from m.data_matricula)
        when 6 then m.data_matricula - 1  -- sábado -> sexta-feira
        when 7 then m.data_matricula - 2  -- domingo -> sexta-feira
        else m.data_matricula
      end as dia_util
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where m.data_matricula is not null
      and m.situacao not in ('Cancelado', 'Rescindido')
  ),
  dia_ano as (
    select
      ano_letivo,
      dia_util as dia,
      count(distinct aluno_id) as total,
      count(distinct aluno_id) filter (
        where exists (
          select 1 from primeiro_por_aluno p
          where p.aluno_id = validas.aluno_id and p.primeira_data = validas.data_matricula
        )
      ) as novatos
    from validas
    group by ano_letivo, dia_util
  ),
  abertura as (
    select ano_letivo, min(dia) as data_abertura
    from dia_ano
    group by ano_letivo
  )
  select
    d.ano_letivo,
    d.dia,
    (
      select count(*)::integer
      from generate_series(a.data_abertura, d.dia, interval '1 day') s(x)
      where extract(isodow from s.x) < 6
    ) as dia_sequencial,
    d.total::integer,
    d.novatos::integer
  from dia_ano d
  join abertura a on a.ano_letivo = d.ano_letivo
  order by d.ano_letivo, d.dia;
$$;

-- ===== 20261015130000_motivos_transferencia.sql =====
-- ============================================================
-- Motivos de transferência padronizados (para metrificar).
--
-- Antes, o motivo era texto livre ("Mudança de Cidade", "Mudança de cidade",
-- nome de outra escola...). Agora há uma lista de motivos cadastrável, e
-- toda transferência usa um deles. Outro colégio citado vira "Mudança de escola".
--
-- Permissões: staff cadastra e edita; excluir é só admin/supervisor.
-- Motivos em uso não são apagados — desative (ativo = false) para sumir da lista.
-- ============================================================

create table if not exists motivos_transferencia (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null unique,
  ativo       boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists trg_motivos_transferencia_updated_at on motivos_transferencia;
create trigger trg_motivos_transferencia_updated_at
  before update on motivos_transferencia
  for each row execute function set_updated_at();

alter table motivos_transferencia enable row level security;

create policy "motivos_select_staff" on motivos_transferencia for select using (is_staff());
create policy "motivos_insert_staff" on motivos_transferencia for insert with check (is_staff());
create policy "motivos_update_staff" on motivos_transferencia for update using (is_staff()) with check (is_staff());
create policy "motivos_delete_supervisor" on motivos_transferencia for delete using (is_supervisor_or_admin());

-- Lista padrão inicial
insert into motivos_transferencia (nome) values
  ('Mudança de escola'),
  ('Mudança de cidade'),
  ('Mudança de estado'),
  ('Mudança de país'),
  ('Financeiro'),
  ('Insatisfação com a escola'),
  ('Insatisfação com o pedagógico'),
  ('Adaptação ao período integral'),
  ('Convivência / exclusão na turma'),
  ('Homeschooling'),
  ('Logística familiar'),
  ('Dependência (reprovação)'),
  ('Progressão de série'),
  ('Preparação para o Enem'),
  ('Força maior'),
  ('Superlotação'),
  ('Não informado'),
  ('Outros')
on conflict (nome) do nothing;

-- Migra as transferências já cadastradas para a lista padrão.
update transferencias set motivo = case
  when motivo is null or trim(motivo) = '' then 'Não informado'
  when lower(motivo) = 'mudança de cidade' then 'Mudança de cidade'
  when motivo = 'Insatisfação' then 'Insatisfação com a escola'
  when motivo = 'Foco para o Enem e Financeiro' then 'Preparação para o Enem'
  when motivo = 'Não se adaptou ao integral' then 'Adaptação ao período integral'
  else motivo
end
where motivo is null or motivo not in (select nome from motivos_transferencia);

-- ===== 20261015140000_matriculas_efetivas_e_pre.sql =====
-- Matrículas separadas por situação, por dia útil da campanha:
--  - pre_matriculas: contrato com situação "Pré Matrícula" (ainda não efetivado)
--  - efetivadas: demais contratos válidos (exclui Cancelado e Rescindido)
-- Mesma regra de dia útil (fim de semana vai para a sexta) e de abertura da campanha
-- usadas em get_matriculas_dia_sequencial.
create or replace function get_matriculas_status_dia_sequencial()
returns table (
  ano_letivo     integer,
  dia_sequencial integer,
  efetivadas     integer,
  pre_matriculas integer
)
language sql
stable
as $$
  with validas as (
    select
      t.ano_letivo,
      m.aluno_id,
      m.situacao,
      case extract(isodow from m.data_matricula)
        when 6 then m.data_matricula - 1
        when 7 then m.data_matricula - 2
        else m.data_matricula
      end as dia_util
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where m.data_matricula is not null
      and m.situacao not in ('Cancelado', 'Rescindido')
  ),
  dia_ano as (
    select
      ano_letivo,
      dia_util as dia,
      count(distinct aluno_id) filter (where situacao is distinct from 'Pré Matrícula') as efetivadas,
      count(distinct aluno_id) filter (where situacao = 'Pré Matrícula') as pre_matriculas
    from validas
    group by ano_letivo, dia_util
  ),
  abertura as (
    select ano_letivo, min(dia) as data_abertura
    from dia_ano
    group by ano_letivo
  )
  select
    d.ano_letivo,
    (
      select count(*)::integer
      from generate_series(a.data_abertura, d.dia, interval '1 day') s(x)
      where extract(isodow from s.x) < 6
    ) as dia_sequencial,
    d.efetivadas::integer,
    d.pre_matriculas::integer
  from dia_ano d
  join abertura a on a.ano_letivo = d.ano_letivo
  order by d.ano_letivo, d.dia;
$$;

-- ===== 20261015150000_matriculas_periodo_efetivas_pre.sql =====
-- Matrículas por dia (Visão Geral) e resumo do período: só contratos válidos
-- (efetivadas + pré-matrícula). Cancelados e rescindidos saem do total do gráfico.
-- A lista de quem matriculou (drilldown) continua mostrando todas as situações.
create or replace function get_matriculas_por_dia_periodo(
  p_start date,
  p_end   date
)
returns table (
  dia   date,
  total integer
)
language sql
stable
as $$
  select m.data_matricula as dia, count(*)::integer as total
  from sponte_matriculas m
  join sponte_turmas t on t.turma_id = m.turma_id
  where m.data_matricula between p_start and p_end
    and m.situacao not in ('Cancelado', 'Rescindido')
  group by m.data_matricula
  order by m.data_matricula;
$$;

create or replace function get_resumo_matriculas_periodo(
  p_start date,
  p_end   date
)
returns table (
  efetivadas     integer,
  pre_matriculas integer
)
language sql
stable
as $$
  select
    (count(*) filter (where m.situacao is distinct from 'Pré Matrícula'
                        and m.situacao not in ('Cancelado', 'Rescindido')))::integer as efetivadas,
    (count(*) filter (where m.situacao = 'Pré Matrícula'))::integer as pre_matriculas
  from sponte_matriculas m
  join sponte_turmas t on t.turma_id = m.turma_id
  where m.data_matricula between p_start and p_end;
$$;

-- ===== 20261016100000_novatos_tipo_e_contagem_por_aluno.sql =====
-- Duas correções no comparativo e no relatório executivo:
--
-- 1) Novatos = contrato de tipo "Matrícula" presencial no Sponte
--    (tipo_contrato_id = -1), o mesmo critério da planilha do Sponte.
--    Antes era "primeira matrícula do aluno no banco", o que contava como
--    veterano quem tinha contrato antigo já encerrado/rescindido.
--    Códigos: -1 Matrícula, -2 Rematrícula, -3 Matrícula Web.
--
-- 2) Cada aluno conta uma única vez por ano letivo, no primeiro dia útil em que
--    aparece. Antes a soma era por dia, e um aluno com contratos em dias
--    diferentes (ex.: aluno 2681, em 24/09 e 14/10) entrava duas vezes no acumulado.
--    Na situação, vale efetivada se houver ao menos um contrato válido que não
--    seja Pré-matrícula; senão, conta como pré-matrícula.

create or replace function get_matriculas_dia_sequencial()
returns table (
  ano_letivo     integer,
  dia            date,
  dia_sequencial integer,
  total          integer,
  novatos        integer
)
language sql
stable
as $$
  with validas as (
    select
      t.ano_letivo,
      m.aluno_id,
      m.tipo_contrato_id,
      case extract(isodow from m.data_matricula)
        when 6 then m.data_matricula - 1  -- sábado -> sexta-feira
        when 7 then m.data_matricula - 2  -- domingo -> sexta-feira
        else m.data_matricula
      end as dia_util
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where m.data_matricula is not null
      and m.situacao not in ('Cancelado', 'Rescindido')
  ),
  por_aluno as (
    select
      ano_letivo,
      aluno_id,
      min(dia_util) as dia,
      bool_or(tipo_contrato_id = -1) as novato
    from validas
    group by ano_letivo, aluno_id
  ),
  dia_ano as (
    select
      ano_letivo,
      dia,
      count(*) as total,
      count(*) filter (where novato) as novatos
    from por_aluno
    group by ano_letivo, dia
  ),
  abertura as (
    select ano_letivo, min(dia) as data_abertura
    from dia_ano
    group by ano_letivo
  )
  select
    d.ano_letivo,
    d.dia,
    (
      select count(*)::integer
      from generate_series(a.data_abertura, d.dia, interval '1 day') s(x)
      where extract(isodow from s.x) < 6
    ) as dia_sequencial,
    d.total::integer,
    d.novatos::integer
  from dia_ano d
  join abertura a on a.ano_letivo = d.ano_letivo
  order by d.ano_letivo, d.dia;
$$;

create or replace function get_matriculas_status_dia_sequencial()
returns table (
  ano_letivo     integer,
  dia_sequencial integer,
  efetivadas     integer,
  pre_matriculas integer
)
language sql
stable
as $$
  with validas as (
    select
      t.ano_letivo,
      m.aluno_id,
      m.situacao,
      case extract(isodow from m.data_matricula)
        when 6 then m.data_matricula - 1
        when 7 then m.data_matricula - 2
        else m.data_matricula
      end as dia_util
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where m.data_matricula is not null
      and m.situacao not in ('Cancelado', 'Rescindido')
  ),
  por_aluno as (
    select
      ano_letivo,
      aluno_id,
      min(dia_util) as dia,
      bool_or(situacao is distinct from 'Pré Matrícula') as efetivada
    from validas
    group by ano_letivo, aluno_id
  ),
  dia_ano as (
    select
      ano_letivo,
      dia,
      count(*) filter (where efetivada) as efetivadas,
      count(*) filter (where not efetivada) as pre_matriculas
    from por_aluno
    group by ano_letivo, dia
  ),
  abertura as (
    select ano_letivo, min(dia) as data_abertura
    from dia_ano
    group by ano_letivo
  )
  select
    d.ano_letivo,
    (
      select count(*)::integer
      from generate_series(a.data_abertura, d.dia, interval '1 day') s(x)
      where extract(isodow from s.x) < 6
    ) as dia_sequencial,
    d.efetivadas::integer,
    d.pre_matriculas::integer
  from dia_ano d
  join abertura a on a.ano_letivo = d.ano_letivo
  order by d.ano_letivo, d.dia;
$$;

-- ===== 20261016110000_matriculas_status_por_dia_periodo.sql =====
-- Matrículas por dia do período, separadas em efetivadas e pré-matrícula.
-- Mesmas regras de get_matriculas_por_dia_periodo e get_resumo_matriculas_periodo:
-- cancelados e rescindidos ficam de fora.
create or replace function get_matriculas_status_por_dia_periodo(
  p_start date,
  p_end   date
)
returns table (
  dia            date,
  efetivadas     integer,
  pre_matriculas integer
)
language sql
stable
as $$
  select
    m.data_matricula as dia,
    (count(*) filter (where m.situacao is distinct from 'Pré Matrícula'))::integer as efetivadas,
    (count(*) filter (where m.situacao = 'Pré Matrícula'))::integer as pre_matriculas
  from sponte_matriculas m
  join sponte_turmas t on t.turma_id = m.turma_id
  where m.data_matricula between p_start and p_end
    and m.situacao not in ('Cancelado', 'Rescindido')
  group by m.data_matricula
  order by m.data_matricula;
$$;

-- ===== 20261020100000_agendamento_responsaveis.sql =====
-- ============================================================
-- Agendamento de reuniões/visitas com os responsáveis (pais).
--
-- Fluxo:
--  1. Staff cadastra o responsável (tabela responsaveis).
--  2. Staff gera um convite (convites_responsavel): o responsável cria a conta
--     pelo link (Edge Function portal-convite). Vale 7 dias, uso único.
--  3. Staff gera um link de agendamento (links_agendamento): vale 36h e permite
--     UM agendamento. Depois de 36h o link expira e a vaga volta para a fila.
--  4. O responsável logado abre o link, escolhe um horário livre e marca a visita
--     (função portal_agendar, que trava o horário para evitar corrida).
--
-- Agenda: atendentes ganham horários (agenda_horarios). O mesmo horário pode existir
-- para atendentes diferentes, então vários agendamentos podem ocupar o mesmo horário
-- de relógio. Cada horário aceita um agendamento ativo.
-- ============================================================

-- 1) Papel do portal
alter table profiles drop constraint if exists profiles_role_check;
alter table profiles add constraint profiles_role_check
  check (role in ('admin', 'supervisor', 'agente', 'responsavel'));

-- 2) Responsáveis
create table if not exists responsaveis (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  email       text not null,
  telefone    text,
  alunos      text,
  observacoes text,
  user_id     uuid unique references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists responsaveis_email_key on responsaveis (lower(email));

drop trigger if exists trg_responsaveis_updated_at on responsaveis;
create trigger trg_responsaveis_updated_at before update on responsaveis
  for each row execute function set_updated_at();

-- 3) Convites para criar conta (uso único, 7 dias)
create table if not exists convites_responsavel (
  id             uuid primary key default gen_random_uuid(),
  token          uuid not null unique default gen_random_uuid(),
  responsavel_id uuid not null references responsaveis(id) on delete cascade,
  expira_em      timestamptz not null default now() + interval '7 days',
  usado_em       timestamptz,
  criado_por     uuid references profiles(id) default auth.uid(),
  created_at     timestamptz not null default now()
);

-- 4) Atendentes
create table if not exists atendentes (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null,
  ativo      boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_atendentes_updated_at on atendentes;
create trigger trg_atendentes_updated_at before update on atendentes
  for each row execute function set_updated_at();

-- 5) Horários de atendimento (um por atendente, data e hora)
create table if not exists agenda_horarios (
  id           uuid primary key default gen_random_uuid(),
  atendente_id uuid not null references atendentes(id) on delete cascade,
  data         date not null,
  hora_inicio  time not null,
  duracao_min  integer not null default 30 check (duracao_min > 0),
  created_at   timestamptz not null default now(),
  unique (atendente_id, data, hora_inicio)
);
create index if not exists idx_agenda_horarios_data on agenda_horarios (data, hora_inicio);

-- 6) Links de agendamento (36h, um agendamento por link)
create table if not exists links_agendamento (
  id             uuid primary key default gen_random_uuid(),
  token          uuid not null unique default gen_random_uuid(),
  responsavel_id uuid not null references responsaveis(id) on delete cascade,
  expira_em      timestamptz not null default now() + interval '36 hours',
  usado_em       timestamptz,
  criado_por     uuid references profiles(id) default auth.uid(),
  created_at     timestamptz not null default now()
);
create index if not exists idx_links_agendamento_resp on links_agendamento (responsavel_id);

-- 7) Agendamentos
create table if not exists agendamentos (
  id             uuid primary key default gen_random_uuid(),
  horario_id     uuid not null references agenda_horarios(id) on delete restrict,
  responsavel_id uuid not null references responsaveis(id) on delete cascade,
  link_id        uuid references links_agendamento(id) on delete set null,
  aluno_nome     text,
  motivo         text,
  status         text not null default 'agendado'
                 check (status in ('agendado', 'cancelado', 'realizado', 'nao_compareceu')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
-- Um horário só tem um agendamento ativo; cancelados/realizados não contam.
create unique index if not exists agendamentos_horario_ativo on agendamentos (horario_id) where status = 'agendado';
create index if not exists idx_agendamentos_resp on agendamentos (responsavel_id);

drop trigger if exists trg_agendamentos_updated_at on agendamentos;
create trigger trg_agendamentos_updated_at before update on agendamentos
  for each row execute function set_updated_at();

-- ============================================================
-- Helpers de RLS
-- ============================================================
create or replace function is_responsavel()
returns boolean as $$
  select exists (
    select 1 from responsaveis where user_id = auth.uid()
  );
$$ language sql security definer stable;

-- ============================================================
-- RLS
-- ============================================================
alter table responsaveis enable row level security;
alter table convites_responsavel enable row level security;
alter table atendentes enable row level security;
alter table agenda_horarios enable row level security;
alter table links_agendamento enable row level security;
alter table agendamentos enable row level security;

-- Responsáveis: staff gerencia; o próprio responsável lê a sua ficha.
create policy "responsaveis_select" on responsaveis for select
  using (is_staff() or user_id = auth.uid());
create policy "responsaveis_insert_staff" on responsaveis for insert with check (is_staff());
create policy "responsaveis_update_staff" on responsaveis for update using (is_staff()) with check (is_staff());
create policy "responsaveis_delete_supervisor" on responsaveis for delete using (is_supervisor_or_admin());

-- Convites: só staff (a Edge Function portal-convite usa service role para aceitar).
create policy "convites_select_staff" on convites_responsavel for select using (is_staff());
create policy "convites_insert_staff" on convites_responsavel for insert with check (is_staff());
create policy "convites_update_staff" on convites_responsavel for update using (is_staff()) with check (is_staff());
create policy "convites_delete_staff" on convites_responsavel for delete using (is_staff());

-- Atendentes: staff lê e gerencia; exclusão só supervisor.
create policy "atendentes_select_staff" on atendentes for select using (is_staff());
create policy "atendentes_insert_staff" on atendentes for insert with check (is_staff());
create policy "atendentes_update_staff" on atendentes for update using (is_staff()) with check (is_staff());
create policy "atendentes_delete_supervisor" on atendentes for delete using (is_supervisor_or_admin());

-- Horários: staff gerencia; responsável só lê (a lista livre vem de portal_horarios_disponiveis).
create policy "horarios_select" on agenda_horarios for select using (is_staff() or is_responsavel());
create policy "horarios_insert_staff" on agenda_horarios for insert with check (is_staff());
create policy "horarios_update_staff" on agenda_horarios for update using (is_staff()) with check (is_staff());
create policy "horarios_delete_staff" on agenda_horarios for delete using (is_staff());

-- Links: staff gera; responsável lê os próprios links.
create policy "links_select" on links_agendamento for select
  using (is_staff() or responsavel_id in (select id from responsaveis where user_id = auth.uid()));
create policy "links_insert_staff" on links_agendamento for insert with check (is_staff());
create policy "links_update_staff" on links_agendamento for update using (is_staff()) with check (is_staff());
create policy "links_delete_supervisor" on links_agendamento for delete using (is_supervisor_or_admin());

-- Agendamentos: staff gerencia; responsável lê os próprios. Escrita do responsável
-- só pelas funções portal_agendar e portal_cancelar.
create policy "agendamentos_select" on agendamentos for select
  using (is_staff() or responsavel_id in (select id from responsaveis where user_id = auth.uid()));
create policy "agendamentos_insert_staff" on agendamentos for insert with check (is_staff());
create policy "agendamentos_update_staff" on agendamentos for update using (is_staff()) with check (is_staff());
create policy "agendamentos_delete_supervisor" on agendamentos for delete using (is_supervisor_or_admin());

-- ============================================================
-- Funções do portal (security definer, validam o responsável logado)
-- ============================================================

-- Horários livres de hoje em diante (sem agendamento ativo e ainda não passados).
create or replace function portal_horarios_disponiveis()
returns table (
  horario_id   uuid,
  data         date,
  hora_inicio  time,
  duracao_min  integer,
  atendente    text
)
language plpgsql security definer set search_path = escola, public, extensions
as $$
begin
  if not is_responsavel() then
    raise exception 'Acesso restrito aos responsáveis.';
  end if;

  return query
  select h.id, h.data, h.hora_inicio, h.duracao_min, a.nome
  from agenda_horarios h
  join atendentes a on a.id = h.atendente_id
  where a.ativo
    and ((h.data + h.hora_inicio) at time zone 'America/Sao_Paulo') > now()
    and not exists (
      select 1 from agendamentos g where g.horario_id = h.id and g.status = 'agendado'
    )
  order by h.data, h.hora_inicio, a.nome;
end;
$$;

-- Marca a visita usando o link do responsável. Trava o horário para evitar corrida.
create or replace function portal_agendar(
  p_token      uuid,
  p_horario_id uuid,
  p_aluno_nome text,
  p_motivo     text
)
returns uuid
language plpgsql security definer set search_path = escola, public, extensions
as $$
declare
  v_link    links_agendamento%rowtype;
  v_inicio  timestamptz;
  v_id      uuid;
begin
  select l.* into v_link
  from links_agendamento l
  join responsaveis r on r.id = l.responsavel_id
  where l.token = p_token and r.user_id = auth.uid();

  if not found then
    raise exception 'Link de agendamento não encontrado.';
  end if;
  if v_link.expira_em <= now() then
    raise exception 'O prazo para agendar este link encerrou. Peça um novo link à escola.';
  end if;
  if v_link.usado_em is not null then
    raise exception 'Este link já foi usado para um agendamento.';
  end if;

  -- Trava o horário: duas pessoas marcando ao mesmo tempo entram em fila.
  perform 1 from agenda_horarios h where h.id = p_horario_id for update;
  if not found then
    raise exception 'Horário não encontrado.';
  end if;

  select (h.data + h.hora_inicio) at time zone 'America/Sao_Paulo' into v_inicio
  from agenda_horarios h where h.id = p_horario_id;
  if v_inicio <= now() then
    raise exception 'Este horário já passou.';
  end if;

  if exists (select 1 from agendamentos g where g.horario_id = p_horario_id and g.status = 'agendado') then
    raise exception 'Este horário acabou de ser preenchido. Escolha outro.';
  end if;

  insert into agendamentos (horario_id, responsavel_id, link_id, aluno_nome, motivo)
  values (p_horario_id, v_link.responsavel_id, v_link.id, nullif(trim(p_aluno_nome), ''), nullif(trim(p_motivo), ''))
  returning id into v_id;

  update links_agendamento set usado_em = now() where id = v_link.id;

  return v_id;
end;
$$;

-- O responsável cancela o próprio agendamento (libera o horário).
create or replace function portal_cancelar(p_agendamento_id uuid)
returns void
language plpgsql security definer set search_path = escola, public, extensions
as $$
begin
  update agendamentos g
  set status = 'cancelado'
  where g.id = p_agendamento_id
    and g.status = 'agendado'
    and g.responsavel_id in (select id from responsaveis where user_id = auth.uid());

  if not found then
    raise exception 'Agendamento não encontrado ou já cancelado.';
  end if;
end;
$$;

grant execute on function portal_horarios_disponiveis() to authenticated;
grant execute on function portal_agendar(uuid, uuid, text, text) to authenticated;
grant execute on function portal_cancelar(uuid) to authenticated;

-- ===== 20261020110000_atendentes_ligados_a_usuarios.sql =====
-- Atendente passa a ser um usuário da equipe (profiles). O nome e a situação
-- acompanham o cadastro do usuário: se o nome mudar em Usuários, muda na agenda.
alter table atendentes add column if not exists profile_id uuid unique references profiles(id) on delete set null;

-- Cópia do nome e da situação do usuário, mantida pelo gatilho abaixo.
create or replace function sync_atendente_com_profile()
returns trigger
language plpgsql security definer set search_path = escola, public, extensions
as $$
begin
  update atendentes
  set nome = coalesce(new.full_name, nome),
      ativo = case when new.active then ativo else false end
  where profile_id = new.id;
  return new;
end;
$$;

drop trigger if exists trg_sync_atendente_profile on profiles;
create trigger trg_sync_atendente_profile
  after update of full_name, active on profiles
  for each row execute function sync_atendente_com_profile();

-- ===== 20261020120000_agenda_bloqueio_horarios.sql =====
-- Horário fechado (não disponível para os responsáveis) sem precisar apagar.
-- Fechar não cancela agendamentos já feitos: eles continuam válidos.
alter table agenda_horarios add column if not exists bloqueado boolean not null default false;

-- Horários fechados não aparecem para o responsável e não podem ser agendados.
create or replace function portal_horarios_disponiveis()
returns table (
  horario_id   uuid,
  data         date,
  hora_inicio  time,
  duracao_min  integer,
  atendente    text
)
language plpgsql security definer set search_path = escola, public, extensions
as $$
begin
  if not is_responsavel() then
    raise exception 'Acesso restrito aos responsáveis.';
  end if;

  return query
  select h.id, h.data, h.hora_inicio, h.duracao_min, a.nome
  from agenda_horarios h
  join atendentes a on a.id = h.atendente_id
  where a.ativo
    and not h.bloqueado
    and ((h.data + h.hora_inicio) at time zone 'America/Sao_Paulo') > now()
    and not exists (
      select 1 from agendamentos g where g.horario_id = h.id and g.status = 'agendado'
    )
  order by h.data, h.hora_inicio, a.nome;
end;
$$;

create or replace function portal_agendar(
  p_token      uuid,
  p_horario_id uuid,
  p_aluno_nome text,
  p_motivo     text
)
returns uuid
language plpgsql security definer set search_path = escola, public, extensions
as $$
declare
  v_link      links_agendamento%rowtype;
  v_inicio    timestamptz;
  v_bloqueado boolean;
  v_id        uuid;
begin
  select l.* into v_link
  from links_agendamento l
  join responsaveis r on r.id = l.responsavel_id
  where l.token = p_token and r.user_id = auth.uid();

  if not found then
    raise exception 'Link de agendamento não encontrado.';
  end if;
  if v_link.expira_em <= now() then
    raise exception 'O prazo para agendar este link encerrou. Peça um novo link à escola.';
  end if;
  if v_link.usado_em is not null then
    raise exception 'Este link já foi usado para um agendamento.';
  end if;

  -- Trava o horário: duas pessoas marcando ao mesmo tempo entram em fila.
  select h.bloqueado, (h.data + h.hora_inicio) at time zone 'America/Sao_Paulo'
    into v_bloqueado, v_inicio
  from agenda_horarios h where h.id = p_horario_id for update;
  if not found then
    raise exception 'Horário não encontrado.';
  end if;
  if v_bloqueado then
    raise exception 'Este horário não está disponível.';
  end if;
  if v_inicio <= now() then
    raise exception 'Este horário já passou.';
  end if;

  if exists (select 1 from agendamentos g where g.horario_id = p_horario_id and g.status = 'agendado') then
    raise exception 'Este horário acabou de ser preenchido. Escolha outro.';
  end if;

  insert into agendamentos (horario_id, responsavel_id, link_id, aluno_nome, motivo)
  values (p_horario_id, v_link.responsavel_id, v_link.id, nullif(trim(p_aluno_nome), ''), nullif(trim(p_motivo), ''))
  returning id into v_id;

  update links_agendamento set usado_em = now() where id = v_link.id;

  return v_id;
end;
$$;

-- ===== 20261020130000_convite_com_agendamento.sql =====
-- Quando o responsável cria a conta pelo convite, o link de agendamento (36h)
-- já é gerado junto. Nasce ligado; a escola pode desligar no próprio convite.
alter table convites_responsavel add column if not exists gerar_link_agendamento boolean not null default true;

-- ===== 20261020140000_realtime_agenda.sql =====
-- Portal dos responsáveis recebe as mudanças de horário na hora (fechar, abrir, excluir).
-- As políticas de RLS continuam valendo: o responsável só recebe o que pode ler.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'agenda_horarios') then
    alter publication supabase_realtime add table agenda_horarios;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'agendamentos') then
    alter publication supabase_realtime add table agendamentos;
  end if;
end $$;

-- ===== 20261020150000_responsavel_le_atendentes.sql =====
-- O responsável precisa ver o nome do atendente da própria visita (tela "Minhas visitas").
-- A tabela só expõe id, nome e situação; o restante fica restrito à equipe.
create policy "atendentes_select_responsavel" on atendentes for select
  using (is_responsavel());

-- ===== 20261021100000_conversas_responsaveis.sql =====
-- Conversas entre responsáveis e a equipe (aparecem no kanban da Agenda e no portal).
--
-- Status (colunas do kanban):
--  ia                      → Tutor virtual (IA) — reservado para o atendimento automático
--  novo                    → ninguém da equipe respondeu ainda
--  em_atendimento          → equipe trabalhando (ou o responsável respondeu)
--  aguardando_responsavel  → equipe respondeu, aguardando o responsável
--  resolvido               → encerrado (se o responsável escrever de novo, volta para "novo")
--
-- As transições de status acontecem nas funções abaixo; o kanban só move o card
-- quando a equipe arrasta ou muda o status manualmente.

create table if not exists conversas (
  id                    uuid primary key default gen_random_uuid(),
  numero                integer generated always as identity unique,
  responsavel_id        uuid not null references responsaveis(id) on delete cascade,
  aluno_nome            text,
  assunto               text not null check (length(trim(assunto)) > 0),
  status                text not null default 'novo'
                        check (status in ('ia', 'novo', 'em_atendimento', 'aguardando_responsavel', 'resolvido')),
  atendente_id          uuid references profiles(id) on delete set null,
  ultimo_autor          text check (ultimo_autor in ('responsavel', 'equipe')),
  ultima_mensagem_em    timestamptz not null default now(),
  resolvido_em          timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index if not exists idx_conversas_status on conversas (status, ultima_mensagem_em desc);
create index if not exists idx_conversas_resp on conversas (responsavel_id);

create table if not exists conversa_mensagens (
  id           uuid primary key default gen_random_uuid(),
  conversa_id  uuid not null references conversas(id) on delete cascade,
  autor_tipo   text not null check (autor_tipo in ('responsavel', 'equipe')),
  autor_nome   text,
  corpo        text not null check (length(trim(corpo)) > 0),
  created_at   timestamptz not null default now()
);
create index if not exists idx_conversa_mensagens on conversa_mensagens (conversa_id, created_at);

drop trigger if exists trg_conversas_updated_at on conversas;
create trigger trg_conversas_updated_at before update on conversas
  for each row execute function set_updated_at();

-- Ao resolver, registra a data; ao reabrir, limpa.
create or replace function conversas_controla_resolucao()
returns trigger language plpgsql as $$
begin
  if new.status = 'resolvido' and old.status is distinct from 'resolvido' then
    new.resolvido_em := now();
  elsif new.status <> 'resolvido' then
    new.resolvido_em := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_conversas_resolucao on conversas;
create trigger trg_conversas_resolucao before update of status on conversas
  for each row execute function conversas_controla_resolucao();

alter table conversas enable row level security;
alter table conversa_mensagens enable row level security;

create policy "conversas_select" on conversas for select
  using (is_staff() or responsavel_id in (select id from responsaveis where user_id = auth.uid()));
create policy "conversas_update_staff" on conversas for update using (is_staff()) with check (is_staff());
create policy "conversas_delete_supervisor" on conversas for delete using (is_supervisor_or_admin());

create policy "mensagens_select" on conversa_mensagens for select
  using (is_staff() or conversa_id in (
    select c.id from conversas c join responsaveis r on r.id = c.responsavel_id where r.user_id = auth.uid()
  ));

-- Escrita só pelas funções abaixo (security definer).

-- Responsável abre uma conversa nova.
create or replace function portal_nova_conversa(p_assunto text, p_aluno_nome text, p_corpo text)
returns uuid
language plpgsql security definer set search_path = escola, public, extensions
as $$
declare
  v_resp responsaveis%rowtype;
  v_id   uuid;
begin
  select * into v_resp from responsaveis where user_id = auth.uid();
  if not found then
    raise exception 'Acesso restrito aos responsáveis.';
  end if;
  if length(trim(coalesce(p_assunto, ''))) = 0 or length(trim(coalesce(p_corpo, ''))) = 0 then
    raise exception 'Escreva o assunto e a mensagem.';
  end if;

  insert into conversas (responsavel_id, aluno_nome, assunto, status, ultimo_autor)
  values (v_resp.id, nullif(trim(p_aluno_nome), ''), trim(p_assunto), 'novo', 'responsavel')
  returning id into v_id;

  insert into conversa_mensagens (conversa_id, autor_tipo, autor_nome, corpo)
  values (v_id, 'responsavel', v_resp.nome, trim(p_corpo));

  return v_id;
end;
$$;

-- Responsável responde uma conversa dele.
create or replace function portal_responder_conversa(p_conversa uuid, p_corpo text)
returns void
language plpgsql security definer set search_path = escola, public, extensions
as $$
declare
  v_resp responsaveis%rowtype;
  v_status text;
begin
  select r.* into v_resp
  from responsaveis r
  where r.user_id = auth.uid();
  if not found then
    raise exception 'Acesso restrito aos responsáveis.';
  end if;
  if length(trim(coalesce(p_corpo, ''))) = 0 then
    raise exception 'Escreva a mensagem.';
  end if;

  select status into v_status from conversas
  where id = p_conversa and responsavel_id = v_resp.id
  for update;
  if not found then
    raise exception 'Conversa não encontrada.';
  end if;

  insert into conversa_mensagens (conversa_id, autor_tipo, autor_nome, corpo)
  values (p_conversa, 'responsavel', v_resp.nome, trim(p_corpo));

  update conversas set
    ultimo_autor = 'responsavel',
    ultima_mensagem_em = now(),
    status = case
      when v_status = 'aguardando_responsavel' then 'em_atendimento'
      when v_status in ('ia', 'resolvido') then 'novo'
      else v_status
    end
  where id = p_conversa;
end;
$$;

-- Equipe responde (ao responder, a conversa passa a "aguardando responsável").
create or replace function equipe_responder_conversa(p_conversa uuid, p_corpo text)
returns void
language plpgsql security definer set search_path = escola, public, extensions
as $$
declare
  v_nome text;
begin
  if not is_staff() then
    raise exception 'Acesso restrito à equipe.';
  end if;
  if length(trim(coalesce(p_corpo, ''))) = 0 then
    raise exception 'Escreva a mensagem.';
  end if;

  select coalesce(full_name, email) into v_nome from profiles where id = auth.uid();

  insert into conversa_mensagens (conversa_id, autor_tipo, autor_nome, corpo)
  values (p_conversa, 'equipe', v_nome, trim(p_corpo));

  update conversas set
    ultimo_autor = 'equipe',
    ultima_mensagem_em = now(),
    status = 'aguardando_responsavel',
    atendente_id = coalesce(atendente_id, auth.uid())
  where id = p_conversa;

  if not found then
    raise exception 'Conversa não encontrada.';
  end if;
end;
$$;

grant execute on function portal_nova_conversa(text, text, text) to authenticated;
grant execute on function portal_responder_conversa(uuid, text) to authenticated;
grant execute on function equipe_responder_conversa(uuid, text) to authenticated;

-- Realtime: kanban e thread do portal atualizam na hora.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'conversas') then
    alter publication supabase_realtime add table conversas;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'conversa_mensagens') then
    alter publication supabase_realtime add table conversa_mensagens;
  end if;
end $$;

-- ===== 20261021110000_conversas_status_kanban.sql =====
-- Colunas do kanban de conversas: Não Contatado, Aguardando, Agendado, Em contato,
-- Sem Resposta e Perdeu o Prazo.
drop trigger if exists trg_conversas_resolucao on conversas;
drop function if exists conversas_controla_resolucao();
alter table conversas drop column if exists resolvido_em;

alter table conversas drop constraint if exists conversas_status_check;
alter table conversas alter column status set default 'nao_contatado';
update conversas set status = case status
  when 'novo' then 'nao_contatado'
  when 'em_atendimento' then 'em_contato'
  when 'aguardando_responsavel' then 'aguardando'
  when 'resolvido' then 'sem_resposta'
  else 'nao_contatado' end;
alter table conversas add constraint conversas_status_check
  check (status in ('nao_contatado', 'aguardando', 'agendado', 'em_contato', 'sem_resposta', 'perdeu_prazo'));

-- Responsável abre uma conversa: entra em "Não Contatado".
create or replace function portal_nova_conversa(p_assunto text, p_aluno_nome text, p_corpo text)
returns uuid
language plpgsql security definer set search_path = escola, public, extensions
as $$
declare
  v_resp responsaveis%rowtype;
  v_id   uuid;
begin
  select * into v_resp from responsaveis where user_id = auth.uid();
  if not found then
    raise exception 'Acesso restrito aos responsáveis.';
  end if;
  if length(trim(coalesce(p_assunto, ''))) = 0 or length(trim(coalesce(p_corpo, ''))) = 0 then
    raise exception 'Escreva o assunto e a mensagem.';
  end if;

  insert into conversas (responsavel_id, aluno_nome, assunto, status, ultimo_autor)
  values (v_resp.id, nullif(trim(p_aluno_nome), ''), trim(p_assunto), 'nao_contatado', 'responsavel')
  returning id into v_id;

  insert into conversa_mensagens (conversa_id, autor_tipo, autor_nome, corpo)
  values (v_id, 'responsavel', v_resp.nome, trim(p_corpo));

  return v_id;
end;
$$;

-- Responsável responde: se a equipe estava esperando, a conversa volta a "Em contato".
create or replace function portal_responder_conversa(p_conversa uuid, p_corpo text)
returns void
language plpgsql security definer set search_path = escola, public, extensions
as $$
declare
  v_resp responsaveis%rowtype;
  v_status text;
begin
  select * into v_resp from responsaveis where user_id = auth.uid();
  if not found then
    raise exception 'Acesso restrito aos responsáveis.';
  end if;
  if length(trim(coalesce(p_corpo, ''))) = 0 then
    raise exception 'Escreva a mensagem.';
  end if;

  select status into v_status from conversas
  where id = p_conversa and responsavel_id = v_resp.id
  for update;
  if not found then
    raise exception 'Conversa não encontrada.';
  end if;

  insert into conversa_mensagens (conversa_id, autor_tipo, autor_nome, corpo)
  values (p_conversa, 'responsavel', v_resp.nome, trim(p_corpo));

  update conversas set
    ultimo_autor = 'responsavel',
    ultima_mensagem_em = now(),
    status = case when v_status in ('aguardando', 'sem_resposta', 'perdeu_prazo') then 'em_contato' else v_status end
  where id = p_conversa;
end;
$$;

-- Equipe responde: a conversa passa para "Aguardando" (a bola está com o responsável).
create or replace function equipe_responder_conversa(p_conversa uuid, p_corpo text)
returns void
language plpgsql security definer set search_path = escola, public, extensions
as $$
declare
  v_nome text;
begin
  if not is_staff() then
    raise exception 'Acesso restrito à equipe.';
  end if;
  if length(trim(coalesce(p_corpo, ''))) = 0 then
    raise exception 'Escreva a mensagem.';
  end if;

  select coalesce(full_name, email) into v_nome from profiles where id = auth.uid();

  insert into conversa_mensagens (conversa_id, autor_tipo, autor_nome, corpo)
  values (p_conversa, 'equipe', v_nome, trim(p_corpo));

  update conversas set
    ultimo_autor = 'equipe',
    ultima_mensagem_em = now(),
    status = 'aguardando',
    atendente_id = coalesce(atendente_id, auth.uid())
  where id = p_conversa;

  if not found then
    raise exception 'Conversa não encontrada.';
  end if;
end;
$$;

-- ===== 20261022100000_convite_redefinir_senha.sql =====
-- Convites passam a servir também para redefinir a senha de quem já tem conta.
alter table convites_responsavel add column if not exists tipo text not null default 'criar_conta'
  check (tipo in ('criar_conta', 'redefinir_senha'));

-- ===== 20261022110000_agendamento_encerra_links.sql =====
-- Um agendamento feito pela equipe (ou por qualquer caminho) encerra os links de escolha
-- em aberto do mesmo responsável: a visita já está marcada, não há o que escolher.
create or replace function encerra_links_ao_agendar()
returns trigger
language plpgsql security definer set search_path = escola, public, extensions
as $$
begin
  if new.status = 'agendado' then
    update links_agendamento
    set usado_em = now()
    where responsavel_id = new.responsavel_id
      and usado_em is null
      and expira_em > now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_encerra_links_ao_agendar on agendamentos;
create trigger trg_encerra_links_ao_agendar
  after insert on agendamentos
  for each row execute function encerra_links_ao_agendar();

-- Corrige os casos que já existem: responsável com visita marcada não deve ter link aberto.
update links_agendamento l
set usado_em = now()
where l.usado_em is null
  and l.expira_em > now()
  and exists (
    select 1 from agendamentos a
    where a.responsavel_id = l.responsavel_id and a.status = 'agendado'
  );

-- ===== 20261023100000_chat_atendimento.sql =====
-- Recursos de chat de atendimento, já preparados para o canal WhatsApp.

-- Canal de origem da conversa e da mensagem (portal hoje; whatsapp/email depois).
alter table conversas add column if not exists canal text not null default 'portal'
  check (canal in ('portal', 'whatsapp', 'email'));

alter table conversa_mensagens
  add column if not exists interna boolean not null default false,
  add column if not exists canal text not null default 'portal' check (canal in ('portal', 'whatsapp', 'email')),
  add column if not exists externo_id text,
  add column if not exists status_envio text not null default 'enviada'
    check (status_envio in ('enviada', 'entregue', 'lida', 'falhou'));

-- Nota interna nunca aparece para o responsável.
drop policy if exists "mensagens_select" on conversa_mensagens;
create policy "mensagens_select" on conversa_mensagens for select
  using (
    is_staff()
    or (
      interna = false
      and conversa_id in (
        select c.id from conversas c join responsaveis r on r.id = c.responsavel_id where r.user_id = auth.uid()
      )
    )
  );

-- Respostas rápidas (modelos de mensagem da equipe).
create table if not exists respostas_rapidas (
  id          uuid primary key default gen_random_uuid(),
  atalho      text not null,
  corpo       text not null check (length(trim(corpo)) > 0),
  ativo       boolean not null default true,
  created_at  timestamptz not null default now()
);
alter table respostas_rapidas enable row level security;
create policy "respostas_rapidas_select" on respostas_rapidas for select using (is_staff());
create policy "respostas_rapidas_write" on respostas_rapidas for all using (is_staff()) with check (is_staff());

insert into respostas_rapidas (atalho, corpo) values
  ('Recebido', 'Olá! Recebemos a sua mensagem e já vamos verificar. Em breve retornamos.'),
  ('Visita confirmada', 'Sua visita está confirmada. Qualquer dúvida, é só responder por aqui.'),
  ('Documento', 'Poderia nos enviar o documento solicitado por aqui, por favor?'),
  ('Fora do horário', 'Nosso atendimento funciona de segunda a sexta, das 8h às 20h. Retornamos no próximo período.'),
  ('Encerramento', 'Podemos encerrar este atendimento? Se precisar de algo mais, é só chamar.');

-- Equipe responde com resposta pública ou nota interna.
-- Nota interna não muda o status nem reatribui a conversa.
drop function if exists equipe_responder_conversa(uuid, text);
create or replace function equipe_responder_conversa(p_conversa uuid, p_corpo text, p_interna boolean default false)
returns void
language plpgsql security definer set search_path = escola, public, extensions
as $$
declare
  v_nome text;
begin
  if not is_staff() then
    raise exception 'Acesso restrito à equipe.';
  end if;
  if length(trim(coalesce(p_corpo, ''))) = 0 then
    raise exception 'Escreva a mensagem.';
  end if;

  select coalesce(full_name, email) into v_nome from profiles where id = auth.uid();

  insert into conversa_mensagens (conversa_id, autor_tipo, autor_nome, corpo, interna)
  values (p_conversa, 'equipe', v_nome, trim(p_corpo), coalesce(p_interna, false));

  if coalesce(p_interna, false) then
    update conversas set ultima_mensagem_em = now() where id = p_conversa;
  else
    update conversas set
      ultimo_autor = 'equipe',
      ultima_mensagem_em = now(),
      status = 'aguardando',
      atendente_id = coalesce(atendente_id, auth.uid())
    where id = p_conversa;
  end if;

  if not found then
    raise exception 'Conversa não encontrada.';
  end if;
end;
$$;
grant execute on function equipe_responder_conversa(uuid, text, boolean) to authenticated;

-- ===== 20261023110000_respostas_rapidas_permissoes.sql =====
-- Respostas rápidas: a equipe cria e edita; excluir é só para supervisor e admin.
drop policy if exists "respostas_rapidas_write" on respostas_rapidas;
create policy "respostas_rapidas_insert_staff" on respostas_rapidas for insert with check (is_staff());
create policy "respostas_rapidas_update_staff" on respostas_rapidas for update using (is_staff()) with check (is_staff());
create policy "respostas_rapidas_delete_supervisor" on respostas_rapidas for delete using (is_supervisor_or_admin());

-- ===== 20261023120000_conversas_automacao_prazos.sql =====
-- Status automáticos das conversas, ligados à agenda e aos links de agendamento.
--  - Visita marcada e ainda no futuro → conversa fica em "Agendado".
--  - Visita cancelada sem outra marcada → volta para "Aguardando".
--  - Visita já passou e continua "agendado" → "Perdeu o Prazo".
--  - "Aguardando" com link de agendamento vencido e sem visita → "Perdeu o Prazo".

-- Ajusta o status das conversas do responsável conforme as visitas dele.
create or replace function sincroniza_conversas_com_agenda(p_responsavel uuid)
returns void
language plpgsql security definer set search_path = escola, public, extensions
as $$
begin
  if exists (
    select 1
    from agendamentos a
    join agenda_horarios h on h.id = a.horario_id
    where a.responsavel_id = p_responsavel
      and a.status = 'agendado'
      and ((h.data + h.hora_inicio) at time zone 'America/Sao_Paulo') > now()
  ) then
    update conversas set status = 'agendado'
    where responsavel_id = p_responsavel
      and status in ('nao_contatado', 'aguardando', 'em_contato', 'sem_resposta', 'perdeu_prazo');
  else
    update conversas set status = 'aguardando'
    where responsavel_id = p_responsavel and status = 'agendado';
  end if;
end;
$$;

create or replace function trg_agendamento_sincroniza_conversas()
returns trigger
language plpgsql security definer set search_path = escola, public, extensions
as $$
begin
  perform sincroniza_conversas_com_agenda(coalesce(new.responsavel_id, old.responsavel_id));
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_agendamento_sincroniza_conversas on agendamentos;
create trigger trg_agendamento_sincroniza_conversas
  after insert or update of status on agendamentos
  for each row execute function trg_agendamento_sincroniza_conversas();

-- Varredura de prazos (rodada pelo pg_cron a cada minuto).
create or replace function conversas_processar_prazos()
returns void
language sql security definer set search_path = escola, public, extensions
as $$
  -- Visita já passou e continua agendada → perdeu o prazo.
  update conversas c set status = 'perdeu_prazo'
  where c.status = 'agendado'
    and not exists (
      select 1 from agendamentos a
      join agenda_horarios h on h.id = a.horario_id
      where a.responsavel_id = c.responsavel_id
        and a.status = 'agendado'
        and ((h.data + h.hora_inicio) at time zone 'America/Sao_Paulo') > now()
    );

  -- Aguardando, sem visita, e o último link de agendamento venceu → perdeu o prazo.
  update conversas c set status = 'perdeu_prazo'
  where c.status = 'aguardando'
    and exists (
      select 1 from links_agendamento l
      where l.responsavel_id = c.responsavel_id and l.usado_em is null and l.expira_em <= now()
    )
    and not exists (
      select 1 from links_agendamento l
      where l.responsavel_id = c.responsavel_id and l.usado_em is null and l.expira_em > now()
    )
    and not exists (
      select 1 from agendamentos a
      where a.responsavel_id = c.responsavel_id and a.status = 'agendado'
    );
$$;

-- (cron removido: criado à parte na AWS)

-- Visão usada pelo kanban: traz o responsável, o atendente e os prazos prontos para mostrar no card.
create or replace view conversas_kanban with (security_invoker = true) as
select
  c.id,
  c.numero,
  c.assunto,
  c.aluno_nome,
  c.status,
  c.canal,
  c.ultimo_autor,
  c.ultima_mensagem_em,
  c.responsavel_id,
  r.nome as responsavel_nome,
  c.atendente_id,
  p.full_name as atendente_nome,
  (
    select min(l.expira_em) from links_agendamento l
    where l.responsavel_id = c.responsavel_id and l.usado_em is null and l.expira_em > now()
  ) as prazo_agendar_ate,
  (
    select min((h.data + h.hora_inicio) at time zone 'America/Sao_Paulo')
    from agendamentos a join agenda_horarios h on h.id = a.horario_id
    where a.responsavel_id = c.responsavel_id and a.status = 'agendado'
      and ((h.data + h.hora_inicio) at time zone 'America/Sao_Paulo') > now()
  ) as visita_em
from conversas c
join responsaveis r on r.id = c.responsavel_id
left join profiles p on p.id = c.atendente_id;

grant select on conversas_kanban to authenticated;

-- ===== 20261023130000_conversa_respeita_agenda.sql =====
-- Enquanto o responsável tiver visita futura marcada, a conversa fica em "Agendado",
-- independentemente de quando a conversa foi criada ou de quem respondeu.
create or replace function conversas_respeita_agenda()
returns trigger
language plpgsql security definer set search_path = escola, public, extensions
as $$
begin
  if new.status in ('nao_contatado', 'aguardando', 'em_contato', 'sem_resposta')
     and exists (
       select 1
       from agendamentos a
       join agenda_horarios h on h.id = a.horario_id
       where a.responsavel_id = new.responsavel_id
         and a.status = 'agendado'
         and ((h.data + h.hora_inicio) at time zone 'America/Sao_Paulo') > now()
     ) then
    new.status := 'agendado';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_conversas_respeita_agenda on conversas;
create trigger trg_conversas_respeita_agenda
  before insert or update of status, responsavel_id on conversas
  for each row execute function conversas_respeita_agenda();

-- Corrige as conversas que já existem.
update conversas c set status = 'agendado'
where c.status in ('nao_contatado', 'aguardando', 'em_contato', 'sem_resposta')
  and exists (
    select 1 from agendamentos a join agenda_horarios h on h.id = a.horario_id
    where a.responsavel_id = c.responsavel_id and a.status = 'agendado'
      and ((h.data + h.hora_inicio) at time zone 'America/Sao_Paulo') > now()
  );

-- ===== 20261023140000_visita_abre_conversa.sql =====
-- Visita marcada sem conversa em andamento abre uma conversa para o responsável.
-- A conversa entra em "Agendado" (regra do trigger conversas_respeita_agenda) e ganha
-- uma nota interna com o horário, para a equipe ter contexto.
create or replace function abre_conversa_para_visita(p_agendamento uuid)
returns void
language plpgsql security definer set search_path = escola, public, extensions
as $$
declare
  v_ag record;
  v_conv uuid;
begin
  select a.responsavel_id, a.aluno_nome, h.data, h.hora_inicio
    into v_ag
  from agendamentos a join agenda_horarios h on h.id = a.horario_id
  where a.id = p_agendamento and a.status = 'agendado';
  if not found then return; end if;

  -- Já existe conversa em andamento para esse responsável: não abre outra.
  if exists (
    select 1 from conversas c
    where c.responsavel_id = v_ag.responsavel_id and c.status <> 'perdeu_prazo'
  ) then
    return;
  end if;

  insert into conversas (responsavel_id, aluno_nome, assunto, status)
  values (v_ag.responsavel_id, v_ag.aluno_nome, 'Visita agendada', 'agendado')
  returning id into v_conv;

  insert into conversa_mensagens (conversa_id, autor_tipo, autor_nome, corpo, interna)
  values (
    v_conv, 'equipe', 'Sistema',
    'Visita marcada para ' || to_char(v_ag.data, 'DD/MM') || ' às ' || to_char(v_ag.hora_inicio, 'HH24:MI') || '. Conversa aberta automaticamente.',
    true
  );
end;
$$;

create or replace function trg_agendamento_abre_conversa()
returns trigger
language plpgsql security definer set search_path = escola, public, extensions
as $$
begin
  perform abre_conversa_para_visita(new.id);
  return new;
end;
$$;

drop trigger if exists trg_agendamento_abre_conversa on agendamentos;
create trigger trg_agendamento_abre_conversa
  after insert on agendamentos
  for each row execute function trg_agendamento_abre_conversa();

-- Visitas já marcadas que ainda não têm conversa.
do $$
declare r record;
begin
  for r in select a.id from agendamentos a
           join agenda_horarios h on h.id = a.horario_id
           where a.status = 'agendado' and ((h.data + h.hora_inicio) at time zone 'America/Sao_Paulo') > now()
  loop
    perform abre_conversa_para_visita(r.id);
  end loop;
end $$;

-- ===== 20261024100000_portal_notificacoes.sql =====
-- Notificação de mensagens novas no portal: a equipe escreve, o responsável ainda não abriu.
alter table conversas add column if not exists visto_pelo_responsavel_em timestamptz;

-- Mensagens da equipe (não notas internas) posteriores à última leitura do responsável.
create or replace function portal_nao_lidas()
returns table (conversa_id uuid, numero integer, assunto text, total integer)
language sql stable security invoker set search_path = escola, public, extensions
as $$
  select c.id, c.numero, c.assunto, count(m.id)::integer
  from conversas c
  join responsaveis r on r.id = c.responsavel_id
  join conversa_mensagens m on m.conversa_id = c.id
  where r.user_id = auth.uid()
    and m.autor_tipo = 'equipe'
    and m.interna = false
    and m.created_at > coalesce(c.visto_pelo_responsavel_em, '-infinity'::timestamptz)
  group by c.id, c.numero, c.assunto
  order by max(m.created_at) desc;
$$;

-- O responsável abriu a conversa: marca como lida até agora.
create or replace function portal_marcar_lida(p_conversa uuid)
returns void
language plpgsql security definer set search_path = escola, public, extensions
as $$
begin
  update conversas c set visto_pelo_responsavel_em = now()
  from responsaveis r
  where c.id = p_conversa
    and r.id = c.responsavel_id
    and r.user_id = auth.uid();
  if not found then
    raise exception 'Conversa não encontrada.';
  end if;
end;
$$;

grant execute on function portal_nao_lidas() to authenticated;
grant execute on function portal_marcar_lida(uuid) to authenticated;

-- ===== 20261024110000_equipe_nao_lidas.sql =====
-- Aviso para a equipe: mensagens do responsável que ainda ninguém abriu.
alter table conversas add column if not exists visto_pela_equipe_em timestamptz;

-- A visão do kanban ganha a contagem de mensagens não vistas pela equipe (coluna nova, no fim).
create or replace view conversas_kanban with (security_invoker = true) as
select
  c.id,
  c.numero,
  c.assunto,
  c.aluno_nome,
  c.status,
  c.canal,
  c.ultimo_autor,
  c.ultima_mensagem_em,
  c.responsavel_id,
  r.nome as responsavel_nome,
  c.atendente_id,
  p.full_name as atendente_nome,
  (
    select min(l.expira_em) from links_agendamento l
    where l.responsavel_id = c.responsavel_id and l.usado_em is null and l.expira_em > now()
  ) as prazo_agendar_ate,
  (
    select min((h.data + h.hora_inicio) at time zone 'America/Sao_Paulo')
    from agendamentos a join agenda_horarios h on h.id = a.horario_id
    where a.responsavel_id = c.responsavel_id and a.status = 'agendado'
      and ((h.data + h.hora_inicio) at time zone 'America/Sao_Paulo') > now()
  ) as visita_em,
  (
    select count(*)::integer from conversa_mensagens m
    where m.conversa_id = c.id
      and m.autor_tipo = 'responsavel'
      and m.created_at > coalesce(c.visto_pela_equipe_em, '-infinity'::timestamptz)
  ) as nao_lidas_equipe
from conversas c
join responsaveis r on r.id = c.responsavel_id
left join profiles p on p.id = c.atendente_id;

grant select on conversas_kanban to authenticated;

-- ===== 20261025100000_conversas_anexos.sql =====
-- Anexos nas conversas (arquivos, imagens, áudio). Ficam num bucket privado;
-- cada arquivo vai numa pasta com o id da conversa: <conversa_id>/<arquivo>.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'escola-conversas-anexos', 'escola-conversas-anexos', false, 20971520,
  array['image/*', 'audio/*', 'video/*', 'application/pdf', 'application/msword',
        'application/vnd.openxmlformats-officedocument.*', 'application/vnd.ms-excel', 'text/plain']
)
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Equipe lê e envia qualquer anexo; o responsável só dentro das próprias conversas.
drop policy if exists "escola_conversas_anexos_select" on storage.objects;
create policy "escola_conversas_anexos_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'escola-conversas-anexos'
    and (
      is_staff()
      or exists (
        select 1 from conversas c join responsaveis r on r.id = c.responsavel_id
        where c.id::text = (storage.foldername(name))[1] and r.user_id = auth.uid()
      )
    )
  );

drop policy if exists "escola_conversas_anexos_insert" on storage.objects;
create policy "escola_conversas_anexos_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'escola-conversas-anexos'
    and (
      is_staff()
      or exists (
        select 1 from conversas c join responsaveis r on r.id = c.responsavel_id
        where c.id::text = (storage.foldername(name))[1] and r.user_id = auth.uid()
      )
    )
  );

-- Mensagem pode ser só anexo (corpo vazio vira o nome do arquivo).
alter table conversa_mensagens
  add column if not exists anexo_path text,
  add column if not exists anexo_nome text,
  add column if not exists anexo_tipo text,
  add column if not exists anexo_tamanho integer;
alter table conversa_mensagens drop constraint if exists conversa_mensagens_corpo_check;
alter table conversa_mensagens add constraint conversa_mensagens_corpo_check
  check (length(trim(corpo)) > 0);

-- Equipe: sem nome cadastrado, aparece como "Equipe" (nunca o e-mail).
drop function if exists equipe_responder_conversa(uuid, text, boolean);
create or replace function equipe_responder_conversa(
  p_conversa uuid,
  p_corpo text,
  p_interna boolean default false,
  p_anexo_path text default null,
  p_anexo_nome text default null,
  p_anexo_tipo text default null,
  p_anexo_tamanho integer default null
)
returns void
language plpgsql security definer set search_path = escola, public, extensions
as $$
declare
  v_nome text;
  v_texto text := nullif(trim(coalesce(p_corpo, '')), '');
begin
  if not is_staff() then
    raise exception 'Acesso restrito à equipe.';
  end if;
  if p_anexo_path is not null and split_part(p_anexo_path, '/', 1) <> p_conversa::text then
    raise exception 'Anexo inválido.';
  end if;
  if v_texto is null and p_anexo_path is null then
    raise exception 'Escreva a mensagem ou anexe um arquivo.';
  end if;

  select coalesce(full_name, 'Equipe') into v_nome from profiles where id = auth.uid();

  insert into conversa_mensagens (conversa_id, autor_tipo, autor_nome, corpo, interna,
                                  anexo_path, anexo_nome, anexo_tipo, anexo_tamanho)
  values (p_conversa, 'equipe', v_nome, coalesce(v_texto, p_anexo_nome), coalesce(p_interna, false),
          p_anexo_path, p_anexo_nome, p_anexo_tipo, p_anexo_tamanho);

  if coalesce(p_interna, false) then
    update conversas set ultima_mensagem_em = now() where id = p_conversa;
  else
    update conversas set
      ultimo_autor = 'equipe',
      ultima_mensagem_em = now(),
      status = 'aguardando',
      atendente_id = coalesce(atendente_id, auth.uid())
    where id = p_conversa;
  end if;

  if not found then
    raise exception 'Conversa não encontrada.';
  end if;
end;
$$;
grant execute on function equipe_responder_conversa(uuid, text, boolean, text, text, text, integer) to authenticated;

-- Responsável: texto e/ou anexo.
drop function if exists portal_responder_conversa(uuid, text);
create or replace function portal_responder_conversa(
  p_conversa uuid,
  p_corpo text,
  p_anexo_path text default null,
  p_anexo_nome text default null,
  p_anexo_tipo text default null,
  p_anexo_tamanho integer default null
)
returns void
language plpgsql security definer set search_path = escola, public, extensions
as $$
declare
  v_resp responsaveis%rowtype;
  v_status text;
  v_texto text := nullif(trim(coalesce(p_corpo, '')), '');
begin
  select * into v_resp from responsaveis where user_id = auth.uid();
  if not found then
    raise exception 'Acesso restrito aos responsáveis.';
  end if;
  if p_anexo_path is not null and split_part(p_anexo_path, '/', 1) <> p_conversa::text then
    raise exception 'Anexo inválido.';
  end if;
  if v_texto is null and p_anexo_path is null then
    raise exception 'Escreva a mensagem ou anexe um arquivo.';
  end if;

  select status into v_status from conversas
  where id = p_conversa and responsavel_id = v_resp.id
  for update;
  if not found then
    raise exception 'Conversa não encontrada.';
  end if;

  insert into conversa_mensagens (conversa_id, autor_tipo, autor_nome, corpo,
                                  anexo_path, anexo_nome, anexo_tipo, anexo_tamanho)
  values (p_conversa, 'responsavel', v_resp.nome, coalesce(v_texto, p_anexo_nome),
          p_anexo_path, p_anexo_nome, p_anexo_tipo, p_anexo_tamanho);

  update conversas set
    ultimo_autor = 'responsavel',
    ultima_mensagem_em = now(),
    status = case when v_status in ('aguardando', 'sem_resposta', 'perdeu_prazo') then 'em_contato' else v_status end
  where id = p_conversa;
end;
$$;
grant execute on function portal_responder_conversa(uuid, text, text, text, text, integer) to authenticated;

-- ===== 20261026100000_corrige_situacao_codificacao.sql =====
-- Algumas situações de matrícula chegaram com texto em dupla codificação
-- ("PrÃ© MatrÃ­cula"). Refaz a leitura: o texto volta a ser o correto ("Pré Matrícula").
update sponte_matriculas
set situacao = convert_from(convert_to(situacao, 'LATIN1'), 'UTF8')
where situacao ~ 'Ã';

-- ===== 20261026110000_sponte_sync_matriculas_diario.sql =====
-- A sincronização de 15 minutos só olha as matrículas dos últimos 3 dias. Contrato mais antigo
-- ficava com a situação congelada no último dia em que entrou nessa janela (ex.: pré-matrícula
-- que virou vigente continuava "Pré"). Esta rotina diária reatualiza todas as matrículas desde
-- o início de 2026, para que a situação de cada contrato acompanhe o Sponte.
-- (cron removido: criado à parte na AWS)

-- ===== 20261026120000_transferencias_sem_situacao.sql =====
-- Situação "Sem situação": transferências da planilha 2027 que ainda não têm situação de histórico.
update transferencias
set status = 'Sem situação'
where ano_letivo = 2027
  and status = 'Em Produção'
  and aluno_nome in (
    'Catarine Pontual Bezerra',
    'Maria Fernanda Almeida Sereno',
    'Pedro Almeida Sereno',
    'Martina Zamberlan Secchi',
    'Giovanna Negreiros Simões Bringhentti Fracaro',
    'Davi Negreiros Simões Bringhentti Fracaro',
    'Davi De Sousa Lacerda Carvalho'
  );

-- ===== 20261112100000_parcela_bolsa.sql =====
-- Bolsa associada à parcela (Sponte: BolsaAssociada). Vazio = cobrança integral.
alter table sponte_parcelas add column if not exists bolsa_associada text;

-- ===== 20261112110000_indicadores_mensalidade.sql =====
-- Ticket médio e porcentagem de bolsas a partir das mensalidades de um ano (vencimento no ano).
--  - ticket_medio: média das parcelas de mensalidade (valor cobrado), sem os 5% mais altos e
--    os 5% mais baixos, para que cobranças atípicas não distorçam o número.
--  - pct_bolsa: alunos com bolsa na maioria das parcelas de mensalidade do ano / alunos com mensalidade.
create or replace function get_indicadores_mensalidade(p_ano integer)
returns table (
  ano           integer,
  alunos        integer,
  ticket_medio  numeric,
  alunos_bolsa  integer,
  pct_bolsa     numeric
)
language sql
stable
as $$
  with mensal as (
    select p.aluno_id, p.valor_parcela, p.bolsa_associada
    from sponte_parcelas p
    where p.categoria like 'Mensalidade%'
      and p.valor_parcela > 0
      and extract(year from p.vencimento) = p_ano
  ),
  faixa as (
    select
      percentile_cont(0.05) within group (order by valor_parcela) as p5,
      percentile_cont(0.95) within group (order by valor_parcela) as p95
    from mensal
  ),
  por_aluno as (
    select aluno_id,
           count(*) as parcelas,
           count(*) filter (where bolsa_associada is not null) as com_bolsa
    from mensal
    group by aluno_id
  )
  select
    p_ano,
    (select count(*)::integer from por_aluno),
    (select round(avg(m.valor_parcela)::numeric, 2) from mensal m, faixa f
       where m.valor_parcela between f.p5 and f.p95),
    (select count(*)::integer from por_aluno a where a.com_bolsa * 2 > a.parcelas),
    (select round(100.0 * count(*) filter (where a.com_bolsa * 2 > a.parcelas) / nullif(count(*), 0), 1)
       from por_aluno a);
$$;

grant execute on function get_indicadores_mensalidade(integer) to authenticated;

-- ===== 20261112120000_bolsas_drilldown.sql =====
-- Bolsas de mensalidade por ano. Cada aluno conta uma vez, na bolsa que aparece
-- na maioria das suas parcelas de mensalidade do ano.
create or replace function bolsa_predominante_mensalidade(p_ano integer)
returns table (aluno_id integer, bolsa text, parcelas integer)
language sql
stable
as $$
  with com_bolsa as (
    select p.aluno_id, p.bolsa_associada as bolsa, count(*)::integer as n
    from sponte_parcelas p
    where p.categoria like 'Mensalidade%'
      and p.valor_parcela > 0
      and p.bolsa_associada is not null
      and extract(year from p.vencimento) = p_ano
    group by p.aluno_id, p.bolsa_associada
  )
  select distinct on (aluno_id) aluno_id, bolsa, n
  from com_bolsa
  order by aluno_id, n desc, bolsa;
$$;

create or replace function get_bolsas_mensalidade(p_ano integer)
returns table (bolsa text, alunos integer)
language sql
stable
as $$
  select b.bolsa, count(*)::integer
  from bolsa_predominante_mensalidade(p_ano) b
  group by b.bolsa
  order by count(*) desc, b.bolsa;
$$;

create or replace function get_alunos_com_bolsa(p_ano integer, p_bolsa text)
returns table (aluno_id integer, aluno text, parcelas integer, mensalidade_media numeric)
language sql
stable
as $$
  select b.aluno_id,
         (select max(m.aluno) from sponte_matriculas m where m.aluno_id = b.aluno_id) as aluno,
         b.parcelas,
         (select round(avg(p.valor_parcela)::numeric, 2)
            from sponte_parcelas p
           where p.aluno_id = b.aluno_id
             and p.categoria like 'Mensalidade%'
             and p.valor_parcela > 0
             and extract(year from p.vencimento) = p_ano) as mensalidade_media
  from bolsa_predominante_mensalidade(p_ano) b
  where b.bolsa = p_bolsa
  order by aluno nulls last;
$$;

grant execute on function get_bolsas_mensalidade(integer) to authenticated;
grant execute on function get_alunos_com_bolsa(integer, text) to authenticated;

-- ===== 20261112130000_bolsas_maioria.sql =====
-- Alinha o ranking de bolsas ao indicador de % de bolsas: só entra o aluno cujas
-- parcelas de mensalidade do ano têm bolsa em mais da metade delas. Antes entrava
-- quem tinha qualquer parcela com bolsa (547 em 2026), e o indicador dizia 517.
create or replace function bolsa_predominante_mensalidade(p_ano integer)
returns table (aluno_id integer, bolsa text, parcelas integer)
language sql
stable
as $$
  with mensal as (
    select p.aluno_id, p.valor_parcela, p.bolsa_associada
    from sponte_parcelas p
    where p.categoria like 'Mensalidade%'
      and p.valor_parcela > 0
      and extract(year from p.vencimento) = p_ano
  ),
  totais as (
    select aluno_id,
           count(*) as parcelas,
           count(*) filter (where bolsa_associada is not null) as com_bolsa
    from mensal
    group by aluno_id
  ),
  com_bolsa as (
    select m.aluno_id, m.bolsa_associada as bolsa, count(*)::integer as n
    from mensal m
    where m.bolsa_associada is not null
    group by m.aluno_id, m.bolsa_associada
  )
  select distinct on (c.aluno_id) c.aluno_id, c.bolsa, c.n
  from com_bolsa c
  join totais t on t.aluno_id = c.aluno_id
  where t.com_bolsa * 2 > t.parcelas
  order by c.aluno_id, c.n desc, c.bolsa;
$$;

-- ===== 20261112140000_ticket_sem_anuidade.sql =====
-- Ticket médio sem pagamentos antecipados do ano. Parcelas de "Mensalidade" acima
-- de R$ 10.000 são o ano inteiro pago de uma vez (2027: 9 de 45 parcelas pagas),
-- não uma mensalidade. Entravam na média e a inflavam (R$ 7.080 contra ~R$ 3.000).
-- Em 2026 o corte P5-P95 já as excluía, então o valor de 2026 não muda.
create or replace function get_indicadores_mensalidade(p_ano integer)
returns table (
  ano           integer,
  alunos        integer,
  ticket_medio  numeric,
  alunos_bolsa  integer,
  pct_bolsa     numeric
)
language sql
stable
as $$
  with mensal as (
    select p.aluno_id, p.valor_parcela, p.bolsa_associada
    from sponte_parcelas p
    where p.categoria like 'Mensalidade%'
      and p.valor_parcela > 0
      and extract(year from p.vencimento) = p_ano
  ),
  faixa as (
    select
      percentile_cont(0.05) within group (order by valor_parcela) as p5,
      percentile_cont(0.95) within group (order by valor_parcela) as p95
    from mensal
  ),
  por_aluno as (
    select aluno_id,
           count(*) as parcelas,
           count(*) filter (where bolsa_associada is not null) as com_bolsa
    from mensal
    group by aluno_id
  )
  select
    p_ano,
    (select count(*)::integer from por_aluno),
    (select round(avg(m.valor_parcela)::numeric, 2) from mensal m, faixa f
       where m.valor_parcela between f.p5 and f.p95
         and m.valor_parcela <= 10000),
    (select count(*)::integer from por_aluno a where a.com_bolsa * 2 > a.parcelas),
    (select round(100.0 * count(*) filter (where a.com_bolsa * 2 > a.parcelas) / nullif(count(*), 0), 1)
       from por_aluno a);
$$;

-- Mensalidade média por aluno na lista de bolsas: ignora o pagamento antecipado.
create or replace function get_alunos_com_bolsa(p_ano integer, p_bolsa text)
returns table (aluno_id integer, aluno text, parcelas integer, mensalidade_media numeric)
language sql
stable
as $$
  select b.aluno_id,
         (select max(m.aluno) from sponte_matriculas m where m.aluno_id = b.aluno_id) as aluno,
         b.parcelas,
         (select round(avg(p.valor_parcela)::numeric, 2)
            from sponte_parcelas p
           where p.aluno_id = b.aluno_id
             and p.categoria like 'Mensalidade%'
             and p.valor_parcela > 0
             and p.valor_parcela <= 10000
             and extract(year from p.vencimento) = p_ano) as mensalidade_media
  from bolsa_predominante_mensalidade(p_ano) b
  where b.bolsa = p_bolsa
  order by aluno nulls last;
$$;

-- ===== 20261112150000_ticket_meses_contrato.sql =====
-- Ticket médio = total pago de mensalidades no ano / meses a que esse valor se
-- refere. Pagamento antecipado (parcela de mensalidade acima de R$ 10.000, que
-- paga o ano inteiro) entra com o valor cheio e conta como N meses, onde N é o
-- número mais comum de mensalidades dos alunos que pagam mês a mês no mesmo ano
-- (2026: 10, 2027: 12). Substitui o corte P5-P95 e a exclusão dos antecipados.
create or replace function meses_antecipado_mensalidade(p_ano integer)
returns integer
language sql
stable
as $$
  select coalesce((
    select (mode() within group (order by n))::integer
    from (
      select p.aluno_id, count(*) as n
      from sponte_parcelas p
      where p.categoria like 'Mensalidade%'
        and p.valor_parcela > 0
        and extract(year from p.vencimento) = p_ano
      group by p.aluno_id
      having bool_or(p.valor_parcela > 10000) is false
    ) x
  ), 12);
$$;

create or replace function get_indicadores_mensalidade(p_ano integer)
returns table (
  ano           integer,
  alunos        integer,
  ticket_medio  numeric,
  alunos_bolsa  integer,
  pct_bolsa     numeric
)
language sql
stable
as $$
  with mensal as (
    select p.aluno_id, p.valor_parcela, p.bolsa_associada
    from sponte_parcelas p
    where p.categoria like 'Mensalidade%'
      and p.valor_parcela > 0
      and extract(year from p.vencimento) = p_ano
  ),
  por_aluno as (
    select aluno_id,
           count(*) as parcelas,
           count(*) filter (where bolsa_associada is not null) as com_bolsa
    from mensal
    group by aluno_id
  )
  select
    p_ano,
    (select count(*)::integer from por_aluno),
    (select round(sum(m.valor_parcela)::numeric
                  / nullif(count(*) filter (where m.valor_parcela <= 10000)
                           + meses_antecipado_mensalidade(p_ano) * count(*) filter (where m.valor_parcela > 10000), 0), 2)
       from mensal m),
    (select count(*)::integer from por_aluno a where a.com_bolsa * 2 > a.parcelas),
    (select round(100.0 * count(*) filter (where a.com_bolsa * 2 > a.parcelas) / nullif(count(*), 0), 1)
       from por_aluno a);
$$;

-- Mensalidade média por aluno na lista de bolsas, com o mesmo critério de meses.
create or replace function get_alunos_com_bolsa(p_ano integer, p_bolsa text)
returns table (aluno_id integer, aluno text, parcelas integer, mensalidade_media numeric)
language sql
stable
as $$
  select b.aluno_id,
         (select max(m.aluno) from sponte_matriculas m where m.aluno_id = b.aluno_id) as aluno,
         b.parcelas,
         (select round(sum(p.valor_parcela)::numeric
                       / nullif(count(*) filter (where p.valor_parcela <= 10000)
                                + meses_antecipado_mensalidade(p_ano) * count(*) filter (where p.valor_parcela > 10000), 0), 2)
            from sponte_parcelas p
           where p.aluno_id = b.aluno_id
             and p.categoria like 'Mensalidade%'
             and p.valor_parcela > 0
             and extract(year from p.vencimento) = p_ano) as mensalidade_media
  from bolsa_predominante_mensalidade(p_ano) b
  where b.bolsa = p_bolsa
  order by aluno nulls last;
$$;

grant execute on function meses_antecipado_mensalidade(integer) to authenticated;

-- ===== 20261112160000_ticket_meses_por_contrato.sql =====
-- Ticket médio com os meses exatos de cada contrato. O contrato anual é pago em
-- 12 ou 13 parcelas (entrada + 11 ou 12). Quem paga o ano adiantado tem uma
-- parcela de "Mensalidade" acima de R$ 10.000; ela vale N mensalidades, e N sai
-- de dividir o valor pela parcela mensal do próprio contrato:
--   1) outra parcela da mesma conta a receber (parcela 1), ou
--   2) a parcela de "Matrícula" do aluno nos 14 meses anteriores ao vencimento.
-- O resultado é limitado a 12 meses e só vale entre 2 e 13,5 (fora disso, ou sem
-- referência, usa o número mais comum de mensalidades do ano).
create or replace function meses_parcelas_antecipadas(p_ano integer)
returns table (parcela_id uuid, aluno_id integer, valor numeric, meses integer)
language sql
stable
as $$
  with l as (
    select p.id, p.aluno_id, p.conta_receber_id, p.valor_parcela, p.vencimento
    from sponte_parcelas p
    where p.categoria like 'Mensalidade%'
      and p.valor_parcela > 10000
      and extract(year from p.vencimento) = p_ano
  ),
  r as (
    select l.*,
      coalesce(
        (select x.valor_parcela from sponte_parcelas x
          where x.conta_receber_id = l.conta_receber_id and x.id <> l.id
            and x.valor_parcela > 0 and x.valor_parcela <= 10000
          order by x.vencimento limit 1),
        (select x.valor_parcela from sponte_parcelas x
          where x.aluno_id = l.aluno_id and x.categoria like 'Matr%'
            and x.vencimento between l.vencimento - interval '14 months' and l.vencimento
          order by x.vencimento desc limit 1)
      ) as ref
    from l
  )
  select r.id, r.aluno_id, r.valor_parcela::numeric,
         case when r.ref > 0 and r.valor_parcela / r.ref between 2 and 13.5
              then least(round(r.valor_parcela / r.ref)::integer, 12)
              else meses_antecipado_mensalidade(p_ano) end
  from r;
$$;

create or replace function get_indicadores_mensalidade(p_ano integer)
returns table (
  ano           integer,
  alunos        integer,
  ticket_medio  numeric,
  alunos_bolsa  integer,
  pct_bolsa     numeric
)
language sql
stable
as $$
  with mensal as (
    select p.aluno_id, p.valor_parcela, p.bolsa_associada
    from sponte_parcelas p
    where p.categoria like 'Mensalidade%'
      and p.valor_parcela > 0
      and extract(year from p.vencimento) = p_ano
  ),
  por_aluno as (
    select aluno_id,
           count(*) as parcelas,
           count(*) filter (where bolsa_associada is not null) as com_bolsa
    from mensal
    group by aluno_id
  )
  select
    p_ano,
    (select count(*)::integer from por_aluno),
    (select round(sum(m.valor_parcela)::numeric
                  / nullif(count(*) filter (where m.valor_parcela <= 10000)
                           + coalesce((select sum(a.meses) from meses_parcelas_antecipadas(p_ano) a), 0), 0), 2)
       from mensal m),
    (select count(*)::integer from por_aluno a where a.com_bolsa * 2 > a.parcelas),
    (select round(100.0 * count(*) filter (where a.com_bolsa * 2 > a.parcelas) / nullif(count(*), 0), 1)
       from por_aluno a);
$$;

-- Mensalidade média por aluno na lista de bolsas, com os mesmos meses.
create or replace function get_alunos_com_bolsa(p_ano integer, p_bolsa text)
returns table (aluno_id integer, aluno text, parcelas integer, mensalidade_media numeric)
language sql
stable
as $$
  select b.aluno_id,
         (select max(m.aluno) from sponte_matriculas m where m.aluno_id = b.aluno_id) as aluno,
         b.parcelas,
         (select round(sum(p.valor_parcela)::numeric
                       / nullif(count(*) filter (where p.valor_parcela <= 10000)
                                + coalesce((select sum(a.meses) from meses_parcelas_antecipadas(p_ano) a
                                             where a.aluno_id = b.aluno_id), 0), 0), 2)
            from sponte_parcelas p
           where p.aluno_id = b.aluno_id
             and p.categoria like 'Mensalidade%'
             and p.valor_parcela > 0
             and extract(year from p.vencimento) = p_ano) as mensalidade_media
  from bolsa_predominante_mensalidade(p_ano) b
  where b.bolsa = p_bolsa
  order by aluno nulls last;
$$;

grant execute on function meses_parcelas_antecipadas(integer) to authenticated;

-- ===== 20261112170000_indicadores_parcelas_lancadas.sql =====
-- Indicadores de mensalidade sobre as parcelas lançadas, pagas ou não. O Sponte passou a
-- ser sincronizado também por vencimento, o que traz as parcelas pendentes (2027 tinha só 12
-- alunos com parcela paga; agora tem as parcelas de todos os contratos já lançados).
-- Entram só as parcelas Quitada e Pendente. Cancelada e Renegociada ficam de fora: não
-- representam valor cobrado (a renegociada é substituída por outra parcela).
create or replace function bolsa_predominante_mensalidade(p_ano integer)
returns table (aluno_id integer, bolsa text, parcelas integer)
language sql
stable
as $$
  with mensal as (
    select p.aluno_id, p.valor_parcela, p.bolsa_associada
    from sponte_parcelas p
    where p.categoria like 'Mensalidade%'
      and p.valor_parcela > 0
      and p.situacao_parcela in ('Quitada', 'Pendente')
      and extract(year from p.vencimento) = p_ano
  ),
  totais as (
    select aluno_id,
           count(*) as parcelas,
           count(*) filter (where bolsa_associada is not null) as com_bolsa
    from mensal
    group by aluno_id
  ),
  com_bolsa as (
    select m.aluno_id, m.bolsa_associada as bolsa, count(*)::integer as n
    from mensal m
    where m.bolsa_associada is not null
    group by m.aluno_id, m.bolsa_associada
  )
  select distinct on (c.aluno_id) c.aluno_id, c.bolsa, c.n
  from com_bolsa c
  join totais t on t.aluno_id = c.aluno_id
  where t.com_bolsa * 2 > t.parcelas
  order by c.aluno_id, c.n desc, c.bolsa;
$$;

create or replace function meses_antecipado_mensalidade(p_ano integer)
returns integer
language sql
stable
as $$
  select coalesce((
    select (mode() within group (order by n))::integer
    from (
      select p.aluno_id, count(*) as n
      from sponte_parcelas p
      where p.categoria like 'Mensalidade%'
        and p.valor_parcela > 0
        and p.situacao_parcela in ('Quitada', 'Pendente')
        and extract(year from p.vencimento) = p_ano
      group by p.aluno_id
      having bool_or(p.valor_parcela > 10000) is false
    ) x
  ), 12);
$$;

create or replace function meses_parcelas_antecipadas(p_ano integer)
returns table (parcela_id uuid, aluno_id integer, valor numeric, meses integer)
language sql
stable
as $$
  with l as (
    select p.id, p.aluno_id, p.conta_receber_id, p.valor_parcela, p.vencimento
    from sponte_parcelas p
    where p.categoria like 'Mensalidade%'
      and p.valor_parcela > 10000
      and p.situacao_parcela in ('Quitada', 'Pendente')
      and extract(year from p.vencimento) = p_ano
  ),
  r as (
    select l.*,
      coalesce(
        (select x.valor_parcela from sponte_parcelas x
          where x.conta_receber_id = l.conta_receber_id and x.id <> l.id
            and x.valor_parcela > 0 and x.valor_parcela <= 10000
            and x.situacao_parcela in ('Quitada', 'Pendente')
          order by x.vencimento limit 1),
        (select x.valor_parcela from sponte_parcelas x
          where x.aluno_id = l.aluno_id and x.categoria like 'Matr%'
            and x.situacao_parcela in ('Quitada', 'Pendente')
            and x.vencimento between l.vencimento - interval '14 months' and l.vencimento
          order by x.vencimento desc limit 1)
      ) as ref
    from l
  )
  select r.id, r.aluno_id, r.valor_parcela::numeric,
         case when r.ref > 0 and r.valor_parcela / r.ref between 2 and 13.5
              then least(round(r.valor_parcela / r.ref)::integer, 12)
              else meses_antecipado_mensalidade(p_ano) end
  from r;
$$;

create or replace function get_indicadores_mensalidade(p_ano integer)
returns table (
  ano           integer,
  alunos        integer,
  ticket_medio  numeric,
  alunos_bolsa  integer,
  pct_bolsa     numeric
)
language sql
stable
as $$
  with mensal as (
    select p.aluno_id, p.valor_parcela, p.bolsa_associada
    from sponte_parcelas p
    where p.categoria like 'Mensalidade%'
      and p.valor_parcela > 0
      and p.situacao_parcela in ('Quitada', 'Pendente')
      and extract(year from p.vencimento) = p_ano
  ),
  por_aluno as (
    select aluno_id,
           count(*) as parcelas,
           count(*) filter (where bolsa_associada is not null) as com_bolsa
    from mensal
    group by aluno_id
  )
  select
    p_ano,
    (select count(*)::integer from por_aluno),
    (select round(sum(m.valor_parcela)::numeric
                  / nullif(count(*) filter (where m.valor_parcela <= 10000)
                           + coalesce((select sum(a.meses) from meses_parcelas_antecipadas(p_ano) a), 0), 0), 2)
       from mensal m),
    (select count(*)::integer from por_aluno a where a.com_bolsa * 2 > a.parcelas),
    (select round(100.0 * count(*) filter (where a.com_bolsa * 2 > a.parcelas) / nullif(count(*), 0), 1)
       from por_aluno a);
$$;

-- Mensalidade média por aluno na lista de bolsas, com os mesmos meses.
create or replace function get_alunos_com_bolsa(p_ano integer, p_bolsa text)
returns table (aluno_id integer, aluno text, parcelas integer, mensalidade_media numeric)
language sql
stable
as $$
  select b.aluno_id,
         (select max(m.aluno) from sponte_matriculas m where m.aluno_id = b.aluno_id) as aluno,
         b.parcelas,
         (select round(sum(p.valor_parcela)::numeric
                       / nullif(count(*) filter (where p.valor_parcela <= 10000)
                                + coalesce((select sum(a.meses) from meses_parcelas_antecipadas(p_ano) a
                                             where a.aluno_id = b.aluno_id), 0), 0), 2)
            from sponte_parcelas p
           where p.aluno_id = b.aluno_id
             and p.categoria like 'Mensalidade%'
             and p.valor_parcela > 0
             and p.situacao_parcela in ('Quitada', 'Pendente')
             and extract(year from p.vencimento) = p_ano) as mensalidade_media
  from bolsa_predominante_mensalidade(p_ano) b
  where b.bolsa = p_bolsa
  order by aluno nulls last;
$$;

grant execute on function meses_parcelas_antecipadas(integer) to authenticated;

-- ===== 20261112180000_sync_parcelas_vencimento_diario.sql =====
-- A busca de parcelas por data de pagamento nunca traz as pendentes. Esta rotina diária
-- busca por vencimento (ano corrente e o seguinte), o que mantém atualizadas as parcelas
-- em aberto, canceladas e renegociadas. Quando uma parcela é paga, o sync de 15 minutos
-- (por pagamento) atualiza a mesma linha.
-- (cron removido: criado à parte na AWS)

-- ===== 20261112190000_resumo_alunos_ano.sql =====
-- Alunos matriculados no ano letivo (Sponte). Cada aluno conta uma vez:
--   ativo        = tem ao menos um contrato Vigente
--   pre          = sem contrato vigente, mas com Pré-matrícula
--   inativo      = só tem contratos cancelados, rescindidos ou encerrados
-- turmas = turmas do ano com ao menos um aluno vigente.
-- p_ano nulo soma todos os anos (aluno distinto).
create or replace function get_resumo_alunos_ano(p_ano integer default null)
returns table (total integer, ativos integer, pre_matriculas integer, inativos integer, turmas integer)
language sql
stable
as $$
  with base as (
    select m.aluno_id, m.turma_id, m.situacao
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where p_ano is null or t.ano_letivo = p_ano
  ),
  por_aluno as (
    select aluno_id,
           bool_or(situacao = 'Vigente') as vigente,
           bool_or(situacao ilike 'Pré%') as pre
    from base
    group by aluno_id
  )
  select
    count(*)::integer,
    count(*) filter (where vigente)::integer,
    count(*) filter (where not vigente and pre)::integer,
    count(*) filter (where not vigente and not pre)::integer,
    (select count(distinct turma_id)::integer from base where situacao = 'Vigente')
  from por_aluno;
$$;

grant execute on function get_resumo_alunos_ano(integer) to authenticated;

-- ===== 20261112200000_ticket_valor_contratado.sql =====
-- Ticket médio pelo valor contratado (já com a bolsa/desconto), não pelo valor de tabela.
-- No Sponte, valor_parcela é o valor de tabela; o desconto da bolsa aparece só em
-- bolsa_associada (ex.: "Desconto Comercial 20%") e, nas parcelas pagas, em valor_pago.
-- Parcelas pendentes não têm valor_pago, então o líquido é calculado pelo percentual do
-- nome da bolsa (confere com valor_pago em ~86% das parcelas pagas; o resto é juros).
-- Quem tem bolsa sem percentual no nome usa valor_pago quando já pagou.
-- Também passa a medir o desconto médio sobre o valor de tabela (meta da escola: 20 a 25%).

create or replace function valor_liquido_parcela(
  p_valor numeric, p_pago numeric, p_situacao text, p_bolsa text
) returns numeric
language sql
immutable
as $$
  select case
    when p_bolsa is null then p_valor
    when p_bolsa ~ '[0-9]+([.,][0-9]+)?\s*%' then
      p_valor * (1 - least(replace((regexp_match(p_bolsa, '([0-9]+(?:[.,][0-9]+)?)\s*%'))[1], ',', '.')::numeric, 100) / 100)
    when p_situacao = 'Quitada' and p_pago > 0 then p_pago
    else p_valor
  end;
$$;

drop function if exists get_indicadores_mensalidade(integer);
create function get_indicadores_mensalidade(p_ano integer)
returns table (
  ano           integer,
  alunos        integer,
  ticket_medio  numeric,
  alunos_bolsa  integer,
  pct_bolsa     numeric,
  desconto_pct  numeric
)
language sql
stable
as $$
  with mensal as (
    select p.aluno_id, p.valor_parcela as bruto, p.bolsa_associada,
           valor_liquido_parcela(p.valor_parcela, p.valor_pago, p.situacao_parcela, p.bolsa_associada) as liquido
    from sponte_parcelas p
    where p.categoria like 'Mensalidade%'
      and p.valor_parcela > 0
      and p.situacao_parcela in ('Quitada', 'Pendente')
      and extract(year from p.vencimento) = p_ano
  ),
  pagantes as (select * from mensal where liquido > 0),
  por_aluno as (
    select aluno_id,
           count(*) as parcelas,
           count(*) filter (where bolsa_associada is not null) as com_bolsa
    from mensal
    group by aluno_id
  ),
  meses as (select coalesce(sum(a.meses), 0) as m from meses_parcelas_antecipadas(p_ano) a)
  select
    p_ano,
    (select count(distinct aluno_id)::integer from pagantes),
    (select round(sum(liquido)::numeric
                  / nullif(count(*) filter (where bruto <= 10000) + (select m from meses), 0), 2)
       from pagantes),
    (select count(*)::integer from por_aluno a where a.com_bolsa * 2 > a.parcelas),
    (select round(100.0 * count(*) filter (where a.com_bolsa * 2 > a.parcelas) / nullif(count(*), 0), 1)
       from por_aluno a),
    (select round(100.0 * (1 - sum(liquido) / nullif(sum(bruto), 0)), 1) from mensal);
$$;

create or replace function get_alunos_com_bolsa(p_ano integer, p_bolsa text)
returns table (aluno_id integer, aluno text, parcelas integer, mensalidade_media numeric)
language sql
stable
as $$
  select b.aluno_id,
         (select max(m.aluno) from sponte_matriculas m where m.aluno_id = b.aluno_id) as aluno,
         b.parcelas,
         (select round(sum(valor_liquido_parcela(p.valor_parcela, p.valor_pago, p.situacao_parcela, p.bolsa_associada))::numeric
                       / nullif(count(*) filter (where p.valor_parcela <= 10000)
                                + coalesce((select sum(a.meses) from meses_parcelas_antecipadas(p_ano) a
                                             where a.aluno_id = b.aluno_id), 0), 0), 2)
            from sponte_parcelas p
           where p.aluno_id = b.aluno_id
             and p.categoria like 'Mensalidade%'
             and p.valor_parcela > 0
             and p.situacao_parcela in ('Quitada', 'Pendente')
             and extract(year from p.vencimento) = p_ano) as mensalidade_media
  from bolsa_predominante_mensalidade(p_ano) b
  where b.bolsa = p_bolsa
  order by aluno nulls last;
$$;

grant execute on function valor_liquido_parcela(numeric, numeric, text, text) to authenticated;
grant execute on function get_indicadores_mensalidade(integer) to authenticated;
grant execute on function get_alunos_com_bolsa(integer, text) to authenticated;

-- ===== 20261112210000_ticket_inclui_bolsa_integral.sql =====
-- Bolsistas de 100% contam em tudo (ticket médio, base de alunos, % com bolsa, ranking).
-- O Sponte lança as parcelas deles como "Cancelada" (valor líquido zero), então a regra de
-- quais parcelas valem passa a ser: Quitada/Pendente com valor, ou Cancelada com bolsa de 100%.
-- Cada parcela de 100% entra como um mês de contrato com valor líquido zero.

create or replace function parcela_mensalidade_valida(
  p_situacao text, p_valor numeric, p_bolsa text
) returns boolean
language sql
immutable
as $$
  select (p_situacao in ('Quitada', 'Pendente') and p_valor > 0)
      or (p_situacao = 'Cancelada' and p_bolsa ~ '(^|[^0-9])100([.,]0+)?\s*%');
$$;

create or replace function bolsa_predominante_mensalidade(p_ano integer)
returns table (aluno_id integer, bolsa text, parcelas integer)
language sql
stable
as $$
  with mensal as (
    select p.aluno_id, p.valor_parcela, p.bolsa_associada
    from sponte_parcelas p
    where p.categoria like 'Mensalidade%'
      and parcela_mensalidade_valida(p.situacao_parcela, p.valor_parcela, p.bolsa_associada)
      and extract(year from p.vencimento) = p_ano
  ),
  totais as (
    select aluno_id,
           count(*) as parcelas,
           count(*) filter (where bolsa_associada is not null) as com_bolsa
    from mensal
    group by aluno_id
  ),
  com_bolsa as (
    select m.aluno_id, m.bolsa_associada as bolsa, count(*)::integer as n
    from mensal m
    where m.bolsa_associada is not null
    group by m.aluno_id, m.bolsa_associada
  )
  select distinct on (c.aluno_id) c.aluno_id, c.bolsa, c.n
  from com_bolsa c
  join totais t on t.aluno_id = c.aluno_id
  where t.com_bolsa * 2 > t.parcelas
  order by c.aluno_id, c.n desc, c.bolsa;
$$;

create or replace function get_indicadores_mensalidade(p_ano integer)
returns table (
  ano           integer,
  alunos        integer,
  ticket_medio  numeric,
  alunos_bolsa  integer,
  pct_bolsa     numeric,
  desconto_pct  numeric
)
language sql
stable
as $$
  with mensal as (
    select p.aluno_id, p.valor_parcela as bruto, p.bolsa_associada,
           valor_liquido_parcela(p.valor_parcela, p.valor_pago, p.situacao_parcela, p.bolsa_associada) as liquido
    from sponte_parcelas p
    where p.categoria like 'Mensalidade%'
      and parcela_mensalidade_valida(p.situacao_parcela, p.valor_parcela, p.bolsa_associada)
      and extract(year from p.vencimento) = p_ano
  ),
  por_aluno as (
    select aluno_id,
           count(*) as parcelas,
           count(*) filter (where bolsa_associada is not null) as com_bolsa
    from mensal
    group by aluno_id
  ),
  meses as (select coalesce(sum(a.meses), 0) as m from meses_parcelas_antecipadas(p_ano) a)
  select
    p_ano,
    (select count(*)::integer from por_aluno),
    (select round(sum(liquido)::numeric
                  / nullif(count(*) filter (where bruto <= 10000) + (select m from meses), 0), 2)
       from mensal),
    (select count(*)::integer from por_aluno a where a.com_bolsa * 2 > a.parcelas),
    (select round(100.0 * count(*) filter (where a.com_bolsa * 2 > a.parcelas) / nullif(count(*), 0), 1)
       from por_aluno a),
    (select round(100.0 * (1 - sum(liquido) / nullif(sum(bruto), 0)), 1) from mensal where bruto > 0);
$$;

create or replace function get_alunos_com_bolsa(p_ano integer, p_bolsa text)
returns table (aluno_id integer, aluno text, parcelas integer, mensalidade_media numeric)
language sql
stable
as $$
  select b.aluno_id,
         (select max(m.aluno) from sponte_matriculas m where m.aluno_id = b.aluno_id) as aluno,
         b.parcelas,
         (select round(sum(valor_liquido_parcela(p.valor_parcela, p.valor_pago, p.situacao_parcela, p.bolsa_associada))::numeric
                       / nullif(count(*) filter (where p.valor_parcela <= 10000)
                                + coalesce((select sum(a.meses) from meses_parcelas_antecipadas(p_ano) a
                                             where a.aluno_id = b.aluno_id), 0), 0), 2)
            from sponte_parcelas p
           where p.aluno_id = b.aluno_id
             and p.categoria like 'Mensalidade%'
             and parcela_mensalidade_valida(p.situacao_parcela, p.valor_parcela, p.bolsa_associada)
             and extract(year from p.vencimento) = p_ano) as mensalidade_media
  from bolsa_predominante_mensalidade(p_ano) b
  where b.bolsa = p_bolsa
  order by aluno nulls last;
$$;

grant execute on function parcela_mensalidade_valida(text, numeric, text) to authenticated;
grant execute on function bolsa_predominante_mensalidade(integer) to authenticated;
grant execute on function get_indicadores_mensalidade(integer) to authenticated;
grant execute on function get_alunos_com_bolsa(integer, text) to authenticated;

-- ===== 20261112220000_pct_alunos_alguma_bolsa.sql =====
-- % de alunos com bolsa = alunos com bolsa em ao menos uma parcela do ano ("alguma bolsa").
-- O ranking de bolsas segue mostrando a bolsa predominante de cada aluno.
create or replace function get_indicadores_mensalidade(p_ano integer)
returns table (
  ano           integer,
  alunos        integer,
  ticket_medio  numeric,
  alunos_bolsa  integer,
  pct_bolsa     numeric,
  desconto_pct  numeric
)
language sql
stable
as $$
  with mensal as (
    select p.aluno_id, p.valor_parcela as bruto, p.bolsa_associada,
           valor_liquido_parcela(p.valor_parcela, p.valor_pago, p.situacao_parcela, p.bolsa_associada) as liquido
    from sponte_parcelas p
    where p.categoria like 'Mensalidade%'
      and parcela_mensalidade_valida(p.situacao_parcela, p.valor_parcela, p.bolsa_associada)
      and extract(year from p.vencimento) = p_ano
  ),
  por_aluno as (
    select aluno_id,
           count(*) as parcelas,
           count(*) filter (where bolsa_associada is not null) as com_bolsa
    from mensal
    group by aluno_id
  ),
  meses as (select coalesce(sum(a.meses), 0) as m from meses_parcelas_antecipadas(p_ano) a)
  select
    p_ano,
    (select count(*)::integer from por_aluno),
    (select round(sum(liquido)::numeric
                  / nullif(count(*) filter (where bruto <= 10000) + (select m from meses), 0), 2)
       from mensal),
    (select count(*)::integer from por_aluno a where a.com_bolsa > 0),
    (select round(100.0 * count(*) filter (where a.com_bolsa > 0) / nullif(count(*), 0), 1)
       from por_aluno a),
    (select round(100.0 * (1 - sum(liquido) / nullif(sum(bruto), 0)), 1) from mensal where bruto > 0);
$$;

grant execute on function get_indicadores_mensalidade(integer) to authenticated;

-- ===== 20261112230000_pct_bolsa_maioria.sql =====
-- Volta o % de alunos com bolsa para a regra da maioria das parcelas (igual ao ranking de bolsas).
create or replace function get_indicadores_mensalidade(p_ano integer)
returns table (
  ano           integer,
  alunos        integer,
  ticket_medio  numeric,
  alunos_bolsa  integer,
  pct_bolsa     numeric,
  desconto_pct  numeric
)
language sql
stable
as $$
  with mensal as (
    select p.aluno_id, p.valor_parcela as bruto, p.bolsa_associada,
           valor_liquido_parcela(p.valor_parcela, p.valor_pago, p.situacao_parcela, p.bolsa_associada) as liquido
    from sponte_parcelas p
    where p.categoria like 'Mensalidade%'
      and parcela_mensalidade_valida(p.situacao_parcela, p.valor_parcela, p.bolsa_associada)
      and extract(year from p.vencimento) = p_ano
  ),
  por_aluno as (
    select aluno_id,
           count(*) as parcelas,
           count(*) filter (where bolsa_associada is not null) as com_bolsa
    from mensal
    group by aluno_id
  ),
  meses as (select coalesce(sum(a.meses), 0) as m from meses_parcelas_antecipadas(p_ano) a)
  select
    p_ano,
    (select count(*)::integer from por_aluno),
    (select round(sum(liquido)::numeric
                  / nullif(count(*) filter (where bruto <= 10000) + (select m from meses), 0), 2)
       from mensal),
    (select count(*)::integer from por_aluno a where a.com_bolsa * 2 > a.parcelas),
    (select round(100.0 * count(*) filter (where a.com_bolsa * 2 > a.parcelas) / nullif(count(*), 0), 1)
       from por_aluno a),
    (select round(100.0 * (1 - sum(liquido) / nullif(sum(bruto), 0)), 1) from mensal where bruto > 0);
$$;

grant execute on function get_indicadores_mensalidade(integer) to authenticated;

-- ===== 20261112240000_turmas_convencionais.sql =====
-- O contador de turmas passa a considerar só as turmas convencionais (Infantil II a V,
-- 1º ao 9º ano e Ensino Médio). Ficam de fora as turmas especiais: Línguas, Integral,
-- Creative Writing, turmas de teste etc. Alunos e contratos seguem como antes.
create or replace function get_resumo_alunos_ano(p_ano integer default null)
returns table (total integer, ativos integer, pre_matriculas integer, inativos integer, turmas integer)
language sql
stable
as $$
  with base as (
    select m.aluno_id, m.turma_id, m.situacao, t.curso
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where p_ano is null or t.ano_letivo = p_ano
  ),
  por_aluno as (
    select aluno_id,
           bool_or(situacao = 'Vigente') as vigente,
           bool_or(situacao ilike 'Pré%') as pre
    from base
    group by aluno_id
  )
  select
    count(*)::integer,
    count(*) filter (where vigente)::integer,
    count(*) filter (where not vigente and pre)::integer,
    count(*) filter (where not vigente and not pre)::integer,
    (select count(distinct turma_id)::integer from base
      where situacao = 'Vigente' and curso ~* '^([0-9]+º|infantil [ivx]+$)')
  from por_aluno;
$$;

grant execute on function get_resumo_alunos_ano(integer) to authenticated;

-- ===== 20261113100000_rematricula_sem_terceira_serie.sql =====
-- Índice de rematrícula sem os alunos da 3ª série do Ensino Médio do ano anterior:
-- eles concluem a escola e não vão se rematricular, então não entram na base esperada.
create or replace function get_taxa_rematricula(p_ano_anterior integer, p_ano_atual integer)
returns table (
  veteranos_esperados     integer,
  veteranos_matriculados  integer,
  taxa                    numeric
)
language sql
stable
as $$
  with formandos as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_anterior
      and t.curso ~* '^3º\s*s[ée]rie'
  ),
  ano_anterior_vigentes as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_anterior and m.situacao = 'Vigente'
      and m.aluno_id not in (select aluno_id from formandos)
  ),
  ano_atual_matriculados as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_atual
  ),
  rematriculados as (
    select a.aluno_id
    from ano_anterior_vigentes a
    where a.aluno_id in (select aluno_id from ano_atual_matriculados)
  )
  select
    (select count(*) from ano_anterior_vigentes)::integer,
    (select count(*) from rematriculados)::integer,
    case when (select count(*) from ano_anterior_vigentes) = 0 then 0
      else round(100.0 * (select count(*) from rematriculados) / (select count(*) from ano_anterior_vigentes), 1)
    end;
$$;

-- ===== 20261113110000_mensalidade_contrato_ano.sql =====
-- Base única das parcelas de mensalidade de um ano de contrato, usada pelo ticket médio,
-- pelo % de bolsa e pelo ranking de bolsas. Inclui o que ficava de fora:
--  * pagamento antecipado da anuidade (parcela > R$ 10.000): o vencimento de outubro a
--    dezembro é do contrato do ano seguinte, e pode vir como categoria "Matrícula";
--  * bolsistas de 100%, que o Sponte lança como parcela Cancelada (inclusive na categoria
--    "Matrícula", e aí valem 12 meses de valor zero se o aluno não tem outra parcela no ano).
-- Só alunos ativos no ano (contrato Vigente em turma do ano), a mesma base do card "Ativos".
-- Fora: Paideia, SAS e demais categorias, e a taxa de matrícula comum.
create or replace function parcelas_mensalidade_ano(p_ano integer)
returns table (aluno_id integer, bruto numeric, liquido numeric, bolsa text, meses numeric, parcelas integer)
language sql
stable
as $$
  with base as (
    select p.id, p.aluno_id, p.conta_receber_id, p.categoria, p.situacao_parcela, p.valor_parcela,
           p.valor_pago, p.bolsa_associada, p.vencimento,
           extract(year from p.vencimento)::integer
             + case when extract(month from p.vencimento) >= 10 and p.valor_parcela > 10000 then 1 else 0 end as ano_contrato
    from sponte_parcelas p
    where p.categoria ~ '^(Mensalidade|Matr)'
      and p.vencimento between make_date(p_ano - 1, 10, 1) and make_date(p_ano, 12, 31)
  ),
  normais as (
    select b.aluno_id, b.valor_parcela::numeric as bruto,
           valor_liquido_parcela(b.valor_parcela, b.valor_pago, b.situacao_parcela, b.bolsa_associada) as liquido,
           b.bolsa_associada as bolsa, 1::numeric as meses, 1 as parcelas,
           regexp_replace(replace(b.categoria, chr(160), ' '), '^[^ ]+ +', '') as serie
    from base b
    where b.categoria like 'Mensalidade%'
      and b.valor_parcela <= 10000
      and parcela_mensalidade_valida(b.situacao_parcela, b.valor_parcela, b.bolsa_associada)
      and b.ano_contrato = p_ano
  ),
  moda as (select meses_antecipado_mensalidade(p_ano) as m),
  antecipadas as (
    select b.*,
      coalesce(
        (select x.valor_parcela from sponte_parcelas x
          where x.conta_receber_id = b.conta_receber_id and x.id <> b.id
            and x.valor_parcela > 0 and x.valor_parcela <= 10000
            and x.situacao_parcela in ('Quitada', 'Pendente')
          order by x.vencimento limit 1),
        (select x.valor_parcela from sponte_parcelas x
          where x.aluno_id = b.aluno_id and x.categoria like 'Matr%' and x.id <> b.id
            and x.valor_parcela > 0 and x.valor_parcela <= 10000
            and x.situacao_parcela in ('Quitada', 'Pendente')
            and x.vencimento between b.vencimento - interval '14 months' and b.vencimento + interval '2 months'
          order by abs(x.vencimento - b.vencimento) limit 1)
      ) as ref
    from base b
    where b.valor_parcela > 10000
      and b.situacao_parcela in ('Quitada', 'Pendente')
      and b.ano_contrato = p_ano
  ),
  lumps as (
    select a.aluno_id, a.valor_parcela::numeric as bruto,
           valor_liquido_parcela(a.valor_parcela, a.valor_pago, a.situacao_parcela, a.bolsa_associada) as liquido,
           a.bolsa_associada as bolsa,
           (case when a.ref > 0 and a.valor_parcela / a.ref between 2 and 13.5
                 then least(round(a.valor_parcela / a.ref), 12)
                 else (select m from moda) end)::numeric as meses,
           1 as parcelas,
           regexp_replace(replace(a.categoria, chr(160), ' '), '^[^ ]+ +', '') as serie
    from antecipadas a
  ),
  integrais as (
    select distinct on (b.aluno_id) b.aluno_id, 0::numeric as bruto, 0::numeric as liquido,
           b.bolsa_associada as bolsa, 12::numeric as meses, 1 as parcelas,
           regexp_replace(replace(b.categoria, chr(160), ' '), '^[^ ]+ +', '') as serie
    from base b
    where b.categoria like 'Matr%'
      and b.situacao_parcela = 'Cancelada'
      and b.bolsa_associada ~ '(^|[^0-9])100([.,]0+)?\s*%'
      and b.ano_contrato = p_ano
      and b.aluno_id not in (select aluno_id from normais union select aluno_id from lumps)
    order by b.aluno_id
  ),
  ativos as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano and m.situacao = 'Vigente'
  ),
  todas as (
    select aluno_id, bruto, liquido, bolsa, meses, parcelas, serie from normais
    union all select aluno_id, bruto, liquido, bolsa, meses, parcelas, serie from lumps
    union all select aluno_id, bruto, liquido, bolsa, meses, parcelas, serie from integrais
  ),
  -- Valor cheio da mensalidade (tabela) por série no ano, para as parcelas sem valor
  -- (bolsistas de 100% lançados como Cancelada sem valor de tabela).
  tabela as (
    select serie, percentile_cont(0.5) within group (order by bruto) as v
    from normais where bruto > 0 group by serie
  ),
  geral as (select percentile_cont(0.5) within group (order by bruto) as v from normais where bruto > 0)
  select t.aluno_id,
         case when t.bruto > 0 then t.bruto
              else t.meses * coalesce((select v from tabela x where x.serie = t.serie), (select v from geral)) end as bruto,
         t.liquido, t.bolsa, t.meses, t.parcelas
  from todas t
  where t.aluno_id in (select aluno_id from ativos);
$$;

create or replace function bolsa_predominante_mensalidade(p_ano integer)
returns table (aluno_id integer, bolsa text, parcelas integer)
language sql
stable
as $$
  with mensal as (select * from parcelas_mensalidade_ano(p_ano)),
  totais as (
    select aluno_id, count(*) as parcelas, count(*) filter (where bolsa is not null) as com_bolsa
    from mensal group by aluno_id
  ),
  com_bolsa as (
    select m.aluno_id, m.bolsa, count(*)::integer as n
    from mensal m where m.bolsa is not null group by m.aluno_id, m.bolsa
  )
  select distinct on (c.aluno_id) c.aluno_id, c.bolsa, c.n
  from com_bolsa c
  join totais t on t.aluno_id = c.aluno_id
  where t.com_bolsa * 2 > t.parcelas
  order by c.aluno_id, c.n desc, c.bolsa;
$$;

create or replace function get_indicadores_mensalidade(p_ano integer)
returns table (
  ano           integer,
  alunos        integer,
  ticket_medio  numeric,
  alunos_bolsa  integer,
  pct_bolsa     numeric,
  desconto_pct  numeric
)
language sql
stable
as $$
  with mensal as (select * from parcelas_mensalidade_ano(p_ano)),
  por_aluno as (
    select aluno_id, count(*) as parcelas, count(*) filter (where bolsa is not null) as com_bolsa
    from mensal group by aluno_id
  ),
  ativos as (
    select count(distinct m.aluno_id)::integer as n
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano and m.situacao = 'Vigente'
  ),
  com_bolsa as (select count(*)::integer as n from por_aluno a where a.com_bolsa * 2 > a.parcelas)
  select
    p_ano,
    (select n from ativos),
    (select round(sum(liquido) / nullif(sum(meses), 0), 2) from mensal),
    (select n from com_bolsa),
    (select round(100.0 * (select n from com_bolsa) / nullif((select n from ativos), 0), 1)),
    (select round(100.0 * (1 - sum(liquido) / nullif(sum(bruto), 0)), 1) from mensal);
$$;

create or replace function get_alunos_com_bolsa(p_ano integer, p_bolsa text)
returns table (aluno_id integer, aluno text, parcelas integer, mensalidade_media numeric)
language sql
stable
as $$
  with mensal as (select * from parcelas_mensalidade_ano(p_ano))
  select b.aluno_id,
         (select max(m.aluno) from sponte_matriculas m where m.aluno_id = b.aluno_id) as aluno,
         b.parcelas,
         (select round(sum(x.liquido) / nullif(sum(x.meses), 0), 2) from mensal x where x.aluno_id = b.aluno_id)
  from bolsa_predominante_mensalidade(p_ano) b
  where b.bolsa = p_bolsa
  order by aluno nulls last;
$$;

grant execute on function parcelas_mensalidade_ano(integer) to authenticated;
grant execute on function bolsa_predominante_mensalidade(integer) to authenticated;
grant execute on function get_indicadores_mensalidade(integer) to authenticated;
grant execute on function get_alunos_com_bolsa(integer, text) to authenticated;

-- ===== 20261113120000_rematricula_sem_transferidos.sql =====
-- Índice de rematrícula também sem os alunos com transferência solicitada para o ano atual
-- (cadastro em Transferências, vinculado ao aluno do Sponte). Quem pediu transferência não
-- vai se rematricular, então sai da base esperada, como os formandos da 3ª série do Médio.
-- Transferência com resultado "Cancelada" (o aluno ficou) não é descontada.
-- security definer: a tabela de transferências é restrita à equipe, e o índice precisa ser o mesmo para todos.
create or replace function get_taxa_rematricula(p_ano_anterior integer, p_ano_atual integer)
returns table (
  veteranos_esperados     integer,
  veteranos_matriculados  integer,
  taxa                    numeric
)
language sql
stable
security definer
set search_path = escola, public, extensions
as $$
  with formandos as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_anterior
      and t.curso ~* '^3º\s*s[ée]rie'
  ),
  transferidos as (
    select distinct sponte_aluno_id as aluno_id
    from transferencias
    where ano_letivo = p_ano_atual
      and sponte_aluno_id is not null
      and resultado is distinct from 'Cancelada'
  ),
  ano_anterior_vigentes as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_anterior and m.situacao = 'Vigente'
      and m.aluno_id not in (select aluno_id from formandos)
      and m.aluno_id not in (select aluno_id from transferidos)
  ),
  ano_atual_matriculados as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_atual
  ),
  rematriculados as (
    select a.aluno_id
    from ano_anterior_vigentes a
    where a.aluno_id in (select aluno_id from ano_atual_matriculados)
  )
  select
    (select count(*) from ano_anterior_vigentes)::integer,
    (select count(*) from rematriculados)::integer,
    case when (select count(*) from ano_anterior_vigentes) = 0 then 0
      else round(100.0 * (select count(*) from rematriculados) / (select count(*) from ano_anterior_vigentes), 1)
    end;
$$;

grant execute on function get_taxa_rematricula(integer, integer) to authenticated;

-- ===== 20261118100000_novatos_sem_integral.sql =====
-- Turmas de Integral (extra de período, não é matrícula nova) não entram no comparativo:
-- um veterano que contrata o Integral não vira novato.
create or replace function get_matriculas_dia_sequencial()
returns table (
  ano_letivo     integer,
  dia            date,
  dia_sequencial integer,
  total          integer,
  novatos        integer
)
language sql
stable
as $$
  with validas as (
    select
      t.ano_letivo,
      m.aluno_id,
      m.tipo_contrato_id,
      case extract(isodow from m.data_matricula)
        when 6 then m.data_matricula - 1  -- sábado -> sexta-feira
        when 7 then m.data_matricula - 2  -- domingo -> sexta-feira
        else m.data_matricula
      end as dia_util
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where m.data_matricula is not null
      and m.situacao not in ('Cancelado', 'Rescindido')
      and t.curso !~* '^integral'
  ),
  por_aluno as (
    select
      ano_letivo,
      aluno_id,
      min(dia_util) as dia,
      bool_or(tipo_contrato_id = -1) as novato
    from validas
    group by ano_letivo, aluno_id
  ),
  dia_ano as (
    select
      ano_letivo,
      dia,
      count(*) as total,
      count(*) filter (where novato) as novatos
    from por_aluno
    group by ano_letivo, dia
  ),
  abertura as (
    select ano_letivo, min(dia) as data_abertura
    from dia_ano
    group by ano_letivo
  )
  select
    d.ano_letivo,
    d.dia,
    (
      select count(*)::integer
      from generate_series(a.data_abertura, d.dia, interval '1 day') s(x)
      where extract(isodow from s.x) < 6
    ) as dia_sequencial,
    d.total::integer,
    d.novatos::integer
  from dia_ano d
  join abertura a on a.ano_letivo = d.ano_letivo
  order by d.ano_letivo, d.dia;
$$;

-- ===== 20261118110000_rematricula_so_vigentes.sql =====
-- Rematriculado = contrato Vigente no ano atual (pré-matrícula e contrato cancelado não contam),
-- o mesmo critério do relatório da secretaria. Quem pediu transferência mas segue com contrato
-- vigente em 2027 continua na base e conta como matriculado (só saem os que de fato não ficaram).
create or replace function get_taxa_rematricula(p_ano_anterior integer, p_ano_atual integer)
returns table (
  veteranos_esperados     integer,
  veteranos_matriculados  integer,
  taxa                    numeric
)
language sql
stable
security definer
set search_path = escola, public, extensions
as $$
  with formandos as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_anterior
      and t.curso ~* '^3º\s*s[ée]rie'
  ),
  ano_atual_matriculados as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_atual and m.situacao = 'Vigente'
  ),
  transferidos as (
    select distinct sponte_aluno_id as aluno_id
    from transferencias
    where ano_letivo = p_ano_atual
      and sponte_aluno_id is not null
      and resultado is distinct from 'Cancelada'
      and sponte_aluno_id not in (select aluno_id from ano_atual_matriculados)
  ),
  ano_anterior_vigentes as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_anterior and m.situacao = 'Vigente'
      and m.aluno_id not in (select aluno_id from formandos)
      and m.aluno_id not in (select aluno_id from transferidos)
  ),
  rematriculados as (
    select a.aluno_id
    from ano_anterior_vigentes a
    where a.aluno_id in (select aluno_id from ano_atual_matriculados)
  )
  select
    (select count(*) from ano_anterior_vigentes)::integer,
    (select count(*) from rematriculados)::integer,
    case when (select count(*) from ano_anterior_vigentes) = 0 then 0
      else round(100.0 * (select count(*) from rematriculados) / (select count(*) from ano_anterior_vigentes), 1)
    end;
$$;

grant execute on function get_taxa_rematricula(integer, integer) to authenticated;


-- ===== 20261119100000_relatorio_novatos_e_base_rematricula.sql =====
-- Ajustes nos números do relatório, conforme os dados da diretoria:
-- 1) Novato = aluno com contrato de Matrícula (-1) em turma regular (Infantil, Fundamental, Médio).
--    Em 2026 o Sponte lançou contratos -1 nos cursos de Línguas também para veteranos, o que
--    inflava os novatos (418 em vez de ~153).
-- 2) Base do índice de rematrícula = vigentes do ano anterior sem os formandos da 3ª série (848 em 2026),
--    sem descontar transferências solicitadas.
create or replace function get_matriculas_dia_sequencial()
returns table (
  ano_letivo     integer,
  dia            date,
  dia_sequencial integer,
  total          integer,
  novatos        integer
)
language sql
stable
as $$
  with validas as (
    select
      t.ano_letivo,
      m.aluno_id,
      m.tipo_contrato_id,
      t.curso,
      case extract(isodow from m.data_matricula)
        when 6 then m.data_matricula - 1  -- sábado -> sexta-feira
        when 7 then m.data_matricula - 2  -- domingo -> sexta-feira
        else m.data_matricula
      end as dia_util
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where m.data_matricula is not null
      and m.situacao not in ('Cancelado', 'Rescindido')
      and t.curso !~* '^integral'
      and m.nome_turma !~* '^teste'  -- turmas de teste do Sponte
  ),
  por_aluno as (
    select
      ano_letivo,
      aluno_id,
      min(dia_util) as dia,
      bool_or(tipo_contrato_id = -1 and curso !~* '^l[ií]nguas')
        -- Classificação manual da secretaria (planilha de matrículas 2026): contrato de Rematrícula no Sponte, mas novatos.
        or (ano_letivo = 2026 and aluno_id in (1703, 1952, 1591)) as novato
    from validas
    group by ano_letivo, aluno_id
  ),
  dia_ano as (
    select
      ano_letivo,
      dia,
      count(*) as total,
      count(*) filter (where novato) as novatos
    from por_aluno
    group by ano_letivo, dia
  ),
  abertura as (
    select ano_letivo, min(dia) as data_abertura
    from dia_ano
    group by ano_letivo
  )
  select
    d.ano_letivo,
    d.dia,
    (
      select count(*)::integer
      from generate_series(a.data_abertura, d.dia, interval '1 day') s(x)
      where extract(isodow from s.x) < 6
    ) as dia_sequencial,
    d.total::integer,
    d.novatos::integer
  from dia_ano d
  join abertura a on a.ano_letivo = d.ano_letivo
  order by d.ano_letivo, d.dia;
$$;

create or replace function get_taxa_rematricula(p_ano_anterior integer, p_ano_atual integer)
returns table (
  veteranos_esperados     integer,
  veteranos_matriculados  integer,
  taxa                    numeric
)
language sql
stable
security definer
set search_path = escola, public, extensions
as $$
  with formandos as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_anterior
      and t.curso ~* '^3º\s*s[ée]rie'
  ),
  ano_atual_matriculados as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_atual and m.situacao = 'Vigente'
  ),
  ano_anterior_vigentes as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_anterior and m.situacao = 'Vigente'
      and m.aluno_id not in (select aluno_id from formandos)
  ),
  rematriculados as (
    select a.aluno_id
    from ano_anterior_vigentes a
    where a.aluno_id in (select aluno_id from ano_atual_matriculados)
  )
  select
    (select count(*) from ano_anterior_vigentes)::integer,
    (select count(*) from rematriculados)::integer,
    case when (select count(*) from ano_anterior_vigentes) = 0 then 0
      else round(100.0 * (select count(*) from rematriculados) / (select count(*) from ano_anterior_vigentes), 1)
    end;
$$;

grant execute on function get_taxa_rematricula(integer, integer) to authenticated;



-- ===== 20261119110000_status_sem_turmas_teste.sql =====
-- Turmas de teste do Sponte não entram nas matrículas efetivadas (2026 fecha em 890, como a planilha da secretaria).
create or replace function get_matriculas_status_dia_sequencial()
returns table (
  ano_letivo     integer,
  dia_sequencial integer,
  efetivadas     integer,
  pre_matriculas integer
)
language sql
stable
as $$
  with validas as (
    select
      t.ano_letivo,
      m.aluno_id,
      m.situacao,
      case extract(isodow from m.data_matricula)
        when 6 then m.data_matricula - 1
        when 7 then m.data_matricula - 2
        else m.data_matricula
      end as dia_util
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where m.data_matricula is not null
      and m.situacao not in ('Cancelado', 'Rescindido')
      and m.nome_turma !~* '^teste'
  ),
  por_aluno as (
    select
      ano_letivo,
      aluno_id,
      min(dia_util) as dia,
      bool_or(situacao is distinct from 'Pré Matrícula') as efetivada
    from validas
    group by ano_letivo, aluno_id
  ),
  dia_ano as (
    select
      ano_letivo,
      dia,
      count(*) filter (where efetivada) as efetivadas,
      count(*) filter (where not efetivada) as pre_matriculas
    from por_aluno
    group by ano_letivo, dia
  ),
  abertura as (
    select ano_letivo, min(dia) as data_abertura
    from dia_ano
    group by ano_letivo
  )
  select
    d.ano_letivo,
    (
      select count(*)::integer
      from generate_series(a.data_abertura, d.dia, interval '1 day') s(x)
      where extract(isodow from s.x) < 6
    ) as dia_sequencial,
    d.efetivadas::integer,
    d.pre_matriculas::integer
  from dia_ano d
  join abertura a on a.ano_letivo = d.ano_letivo
  order by d.ano_letivo, d.dia;
$$;


-- ===== 20261119120000_resumo_alunos_sem_teste.sql =====
-- Aluno e turmas de teste do Sponte (aluno 2681) não entram no resumo: 2026 fecha em 890 ativos, como a secretaria.
create or replace function get_resumo_alunos_ano(p_ano integer default null)
returns table (total integer, ativos integer, pre_matriculas integer, inativos integer, turmas integer)
language sql
stable
as $$
  with base as (
    select m.aluno_id, m.turma_id, m.situacao, t.curso, m.nome_turma
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where (p_ano is null or t.ano_letivo = p_ano)
      and m.aluno_id not in (select aluno_id from sponte_matriculas where nome_turma ~* '^teste')
  ),
  por_aluno as (
    select aluno_id,
           bool_or(situacao = 'Vigente') as vigente,
           bool_or(situacao ilike 'Pré%') as pre
    from base
    group by aluno_id
  )
  select
    count(*)::integer,
    count(*) filter (where vigente)::integer,
    count(*) filter (where not vigente and pre)::integer,
    count(*) filter (where not vigente and not pre)::integer,
    (select count(distinct turma_id)::integer from base
      where situacao = 'Vigente' and curso ~* '^([0-9]+º|infantil [ivx]+$)')
  from por_aluno;
$$;

grant execute on function get_resumo_alunos_ano(integer) to authenticated;


-- ===== 20261119130000_mensalidade_sem_aluno_teste.sql =====
-- O aluno de teste do Sponte (turmas "Teste ...", aluno 2681) não entra no ticket médio nem nas bolsas.

create or replace function parcelas_mensalidade_ano(p_ano integer)
returns table (aluno_id integer, bruto numeric, liquido numeric, bolsa text, meses numeric, parcelas integer)
language sql
stable
as $$
  with base as (
    select p.id, p.aluno_id, p.conta_receber_id, p.categoria, p.situacao_parcela, p.valor_parcela,
           p.valor_pago, p.bolsa_associada, p.vencimento,
           extract(year from p.vencimento)::integer
             + case when extract(month from p.vencimento) >= 10 and p.valor_parcela > 10000 then 1 else 0 end as ano_contrato
    from sponte_parcelas p
    where p.categoria ~ '^(Mensalidade|Matr)'
      and p.vencimento between make_date(p_ano - 1, 10, 1) and make_date(p_ano, 12, 31)
  ),
  normais as (
    select b.aluno_id, b.valor_parcela::numeric as bruto,
           valor_liquido_parcela(b.valor_parcela, b.valor_pago, b.situacao_parcela, b.bolsa_associada) as liquido,
           b.bolsa_associada as bolsa, 1::numeric as meses, 1 as parcelas,
           regexp_replace(replace(b.categoria, chr(160), ' '), '^[^ ]+ +', '') as serie
    from base b
    where b.categoria like 'Mensalidade%'
      and b.valor_parcela <= 10000
      and parcela_mensalidade_valida(b.situacao_parcela, b.valor_parcela, b.bolsa_associada)
      and b.ano_contrato = p_ano
  ),
  moda as (select meses_antecipado_mensalidade(p_ano) as m),
  antecipadas as (
    select b.*,
      coalesce(
        (select x.valor_parcela from sponte_parcelas x
          where x.conta_receber_id = b.conta_receber_id and x.id <> b.id
            and x.valor_parcela > 0 and x.valor_parcela <= 10000
            and x.situacao_parcela in ('Quitada', 'Pendente')
          order by x.vencimento limit 1),
        (select x.valor_parcela from sponte_parcelas x
          where x.aluno_id = b.aluno_id and x.categoria like 'Matr%' and x.id <> b.id
            and x.valor_parcela > 0 and x.valor_parcela <= 10000
            and x.situacao_parcela in ('Quitada', 'Pendente')
            and x.vencimento between b.vencimento - interval '14 months' and b.vencimento + interval '2 months'
          order by abs(x.vencimento - b.vencimento) limit 1)
      ) as ref
    from base b
    where b.valor_parcela > 10000
      and b.situacao_parcela in ('Quitada', 'Pendente')
      and b.ano_contrato = p_ano
  ),
  lumps as (
    select a.aluno_id, a.valor_parcela::numeric as bruto,
           valor_liquido_parcela(a.valor_parcela, a.valor_pago, a.situacao_parcela, a.bolsa_associada) as liquido,
           a.bolsa_associada as bolsa,
           (case when a.ref > 0 and a.valor_parcela / a.ref between 2 and 13.5
                 then least(round(a.valor_parcela / a.ref), 12)
                 else (select m from moda) end)::numeric as meses,
           1 as parcelas,
           regexp_replace(replace(a.categoria, chr(160), ' '), '^[^ ]+ +', '') as serie
    from antecipadas a
  ),
  integrais as (
    select distinct on (b.aluno_id) b.aluno_id, 0::numeric as bruto, 0::numeric as liquido,
           b.bolsa_associada as bolsa, 12::numeric as meses, 1 as parcelas,
           regexp_replace(replace(b.categoria, chr(160), ' '), '^[^ ]+ +', '') as serie
    from base b
    where b.categoria like 'Matr%'
      and b.situacao_parcela = 'Cancelada'
      and b.bolsa_associada ~ '(^|[^0-9])100([.,]0+)?\s*%'
      and b.ano_contrato = p_ano
      and b.aluno_id not in (select aluno_id from normais union select aluno_id from lumps)
    order by b.aluno_id
  ),
  ativos as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano and m.situacao = 'Vigente'
      and m.aluno_id not in (select aluno_id from sponte_matriculas where nome_turma ~* '^teste')
  ),
  todas as (
    select aluno_id, bruto, liquido, bolsa, meses, parcelas, serie from normais
    union all select aluno_id, bruto, liquido, bolsa, meses, parcelas, serie from lumps
    union all select aluno_id, bruto, liquido, bolsa, meses, parcelas, serie from integrais
  ),
  -- Valor cheio da mensalidade (tabela) por série no ano, para as parcelas sem valor
  -- (bolsistas de 100% lançados como Cancelada sem valor de tabela).
  tabela as (
    select serie, percentile_cont(0.5) within group (order by bruto) as v
    from normais where bruto > 0 group by serie
  ),
  geral as (select percentile_cont(0.5) within group (order by bruto) as v from normais where bruto > 0)
  select t.aluno_id,
         case when t.bruto > 0 then t.bruto
              else t.meses * coalesce((select v from tabela x where x.serie = t.serie), (select v from geral)) end as bruto,
         t.liquido, t.bolsa, t.meses, t.parcelas
  from todas t
  where t.aluno_id in (select aluno_id from ativos);
$$;

create or replace function get_indicadores_mensalidade(p_ano integer)
returns table (
  ano           integer,
  alunos        integer,
  ticket_medio  numeric,
  alunos_bolsa  integer,
  pct_bolsa     numeric,
  desconto_pct  numeric
)
language sql
stable
as $$
  with mensal as (select * from parcelas_mensalidade_ano(p_ano)),
  por_aluno as (
    select aluno_id, count(*) as parcelas, count(*) filter (where bolsa is not null) as com_bolsa
    from mensal group by aluno_id
  ),
  ativos as (
    select count(distinct m.aluno_id)::integer as n
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano and m.situacao = 'Vigente'
      and m.aluno_id not in (select aluno_id from sponte_matriculas where nome_turma ~* '^teste')
  ),
  com_bolsa as (select count(*)::integer as n from por_aluno a where a.com_bolsa * 2 > a.parcelas)
  select
    p_ano,
    (select n from ativos),
    (select round(sum(liquido) / nullif(sum(meses), 0), 2) from mensal),
    (select n from com_bolsa),
    (select round(100.0 * (select n from com_bolsa) / nullif((select n from ativos), 0), 1)),
    (select round(100.0 * (1 - sum(liquido) / nullif(sum(bruto), 0)), 1) from mensal);
$$;

-- ===== 20261203100000_relatorio_snapshots.sql =====
-- Histórico do relatório executivo: uma "foto" por ano letivo e por dia, com os números exatamente
-- como foram mostrados. Permite reabrir um dia anterior sem recalcular (o ticket, o índice de
-- rematrícula etc. dependem do estado do Sponte naquele dia, que não dá para reconstruir depois).
create table if not exists relatorio_snapshots (
  id          uuid primary key default gen_random_uuid(),
  ano_letivo  integer not null,
  dia         date    not null,
  gerado_em   timestamptz not null default now(),
  dados       jsonb   not null,
  unique (ano_letivo, dia)
);

alter table relatorio_snapshots enable row level security;

create policy "relatorio_snapshots_all_staff" on relatorio_snapshots
  for all using (is_staff()) with check (is_staff());

-- ===== 20261203110000_rematricula_ate_data.sql =====
-- Índice de rematrícula "até uma data": só conta o contrato do ano atual cuja data de matrícula é até p_ate
-- (null = posição de hoje). Usado pelo seletor de data do relatório executivo.
drop function if exists get_taxa_rematricula(integer, integer);
create or replace function get_taxa_rematricula(p_ano_anterior integer, p_ano_atual integer, p_ate date default null)
returns table (
  veteranos_esperados     integer,
  veteranos_matriculados  integer,
  taxa                    numeric
)
language sql
stable
security definer
set search_path = escola, public, extensions
as $$
  with formandos as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_anterior
      and t.curso ~* '^3º\s*s[ée]rie'
  ),
  ano_atual_matriculados as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_atual and m.situacao = 'Vigente'
      and (p_ate is null or m.data_matricula <= p_ate)
  ),
  ano_anterior_vigentes as (
    select distinct m.aluno_id
    from sponte_matriculas m
    join sponte_turmas t on t.turma_id = m.turma_id
    where t.ano_letivo = p_ano_anterior and m.situacao = 'Vigente'
      and m.aluno_id not in (select aluno_id from formandos)
  ),
  rematriculados as (
    select a.aluno_id
    from ano_anterior_vigentes a
    where a.aluno_id in (select aluno_id from ano_atual_matriculados)
  )
  select
    (select count(*) from ano_anterior_vigentes)::integer,
    (select count(*) from rematriculados)::integer,
    case when (select count(*) from ano_anterior_vigentes) = 0 then 0
      else round(100.0 * (select count(*) from rematriculados) / (select count(*) from ano_anterior_vigentes), 1)
    end;
$$;

grant execute on function get_taxa_rematricula(integer, integer, date) to authenticated;





-- ===== ajustes finais (banco compartilhado) =====
drop function if exists escola.handle_new_auth_user();

-- Nenhuma função da Escola pode resolver nome pelo public: fixa o search_path em TODAS.
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'escola' and p.prokind in ('f','p')
  loop
    execute format('alter function %s set search_path = escola, public, extensions', r.f);
  end loop;
end $$;

-- Acesso pelo PostgREST (mesmo padrão que o Supabase dá ao public; a proteção é a RLS)
grant usage on schema escola to anon, authenticated, service_role;
grant all on all tables in schema escola to anon, authenticated, service_role;
grant all on all sequences in schema escola to anon, authenticated, service_role;
grant all on all functions in schema escola to anon, authenticated, service_role;
alter default privileges in schema escola grant all on tables to anon, authenticated, service_role;
alter default privileges in schema escola grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema escola grant all on functions to anon, authenticated, service_role;

reset search_path;
