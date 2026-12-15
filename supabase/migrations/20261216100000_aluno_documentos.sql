-- Documentos do aluno: enviados por ele no Portal ou pela secretaria; lista de obrigatórios com prazo.
-- Chave = CPF (só dígitos), igual para aluno do Sponte, do Portal e da matrícula interna. Sem acesso direto: só a função aluno-docs (service role).
create table if not exists public.doc_tipos (
  id serial primary key,
  nome text not null,
  descricao text,
  nivel text not null default 'todos' check (nivel in ('todos','graduacao','pos')),
  obrigatorio boolean not null default true,
  ordem int not null default 0,
  ativo boolean not null default true
);
create table if not exists public.doc_config (
  id int primary key default 1 check (id = 1),
  prazo_dias int not null default 30,
  vigencia_desde date not null default current_date,   -- quem já era aluno ganha o prazo contando daqui, não da matrícula antiga
  atualizado_em timestamptz not null default now()
);
insert into public.doc_config (id) values (1) on conflict do nothing;
create table if not exists public.aluno_documentos (
  id uuid primary key default gen_random_uuid(),
  cpf text not null,
  tipo_id int references public.doc_tipos(id) on delete set null,
  nome text not null,
  origem text not null check (origem in ('aluno','secretaria')),
  arquivo_path text not null,
  mime text,
  tamanho int,
  status text not null default 'enviado' check (status in ('enviado','aprovado','recusado')),
  motivo_recusa text,
  visivel_aluno boolean not null default true,
  enviado_por uuid,
  enviado_por_nome text,
  enviado_em timestamptz not null default now(),
  revisado_por uuid,
  revisado_em timestamptz
);
create index if not exists aluno_documentos_cpf_idx on public.aluno_documentos (cpf);
alter table public.doc_tipos enable row level security;
alter table public.doc_config enable row level security;
alter table public.aluno_documentos enable row level security;
insert into storage.buckets (id, name, public, file_size_limit) values ('aluno-docs','aluno-docs', false, 8388608) on conflict (id) do nothing;
insert into public.doc_tipos (nome, descricao, nivel, obrigatorio, ordem) select * from (values
  ('Documento de identidade (RG ou CNH)', 'Frente e verso, legível.', 'todos', true, 1),
  ('CPF', 'Pode ser o próprio RG/CNH, se constar o número.', 'todos', true, 2),
  ('Comprovante de residência', 'Dos últimos 90 dias.', 'todos', true, 3),
  ('Certidão de nascimento ou casamento', null, 'todos', true, 4),
  ('Certificado e histórico do Ensino Médio', 'Conclusão do Ensino Médio.', 'graduacao', true, 5),
  ('Diploma de graduação', 'Frente e verso, ou certidão de conclusão.', 'pos', true, 6),
  ('Foto 3x4', null, 'todos', false, 7)
) v(nome, descricao, nivel, obrigatorio, ordem) where not exists (select 1 from public.doc_tipos);
