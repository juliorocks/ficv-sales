-- Ficha completa do professor (espelho do "Funcionário" do Sponte). Dados pessoais, de endereço e bancários ficam em tabela
-- à parte, só para admin. A carga do Sponte (scripts/sync-sponte.mjs professores) não sobrescreve campo em campos_editados.
alter table public.ac_professores
  add column if not exists sponte_funcionario_id int unique,
  add column if not exists nome_completo text,
  add column if not exists titulacao text,
  add column if not exists cargo text,
  add column if not exists celular text,
  add column if not exists telefone text,
  add column if not exists foto_url text,
  add column if not exists curriculo text,
  add column if not exists obs text,
  add column if not exists tipo_pagamento text check (tipo_pagamento in ('horista','mensalista')),
  add column if not exists data_admissao date,
  add column if not exists data_demissao date,
  add column if not exists situacao_sponte text,
  add column if not exists campos_editados text[] not null default '{}',
  add column if not exists sincronizado_em timestamptz;

create table if not exists public.ac_professor_privado (
  professor_id bigint primary key references public.ac_professores(id) on delete cascade,
  cpf text, rg text, nascimento date, sexo text, estado_civil text, cidade_natal text,
  cep text, endereco text, numero text, complemento text, bairro text, cidade text,
  carteira_profissional text, pis_pasep text,
  banco text, agencia text, conta text, cod_cliente_banco text,
  atualizado_em timestamptz not null default now()
);
alter table public.ac_professor_privado enable row level security;
drop policy if exists ac_professor_privado_adm on public.ac_professor_privado;
create policy ac_professor_privado_adm on public.ac_professor_privado for all using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('professores-fotos', 'professores-fotos', true, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;
drop policy if exists professores_fotos_insert on storage.objects;
drop policy if exists professores_fotos_update on storage.objects;
drop policy if exists professores_fotos_delete on storage.objects;
create policy professores_fotos_insert on storage.objects for insert to authenticated with check (bucket_id = 'professores-fotos' and public.is_admin());
create policy professores_fotos_update on storage.objects for update to authenticated using (bucket_id = 'professores-fotos' and public.is_admin()) with check (bucket_id = 'professores-fotos' and public.is_admin());
create policy professores_fotos_delete on storage.objects for delete to authenticated using (bucket_id = 'professores-fotos' and public.is_admin());
