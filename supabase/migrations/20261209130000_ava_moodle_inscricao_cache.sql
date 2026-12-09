-- Cache da inscrição do aluno no Moodle (userid + cursos): o ava-api consultava o Moodle
-- (~2,3 s: usuário por e-mail + cursos) a cada chamada; agora vale por alguns minutos.
create table if not exists public.ava_moodle_inscricao (
  aluno_id uuid primary key,
  moodle_uid integer not null,
  cursos jsonb not null default '[]'::jsonb,
  atualizado_em timestamptz not null default now()
);
alter table public.ava_moodle_inscricao enable row level security;
