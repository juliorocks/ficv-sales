-- "Esqueci minha senha" do portal do polo: token de uso único guardado só como hash; sem policy (só service role).
create table if not exists polo_reset_senha (
    id bigint generated always as identity primary key,
    user_id uuid not null references polo_usuarios(user_id) on delete cascade,
    token_hash text not null unique,
    expira_em timestamptz not null,
    usado_em timestamptz,
    criado_em timestamptz not null default now()
);
create index if not exists polo_reset_senha_user_idx on polo_reset_senha(user_id, criado_em desc);
alter table polo_reset_senha enable row level security;
