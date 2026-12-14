-- Contas a Pagar próprio (referência: tela "Contas a Pagar" do Sponte). Só admin lê e escreve.
create table if not exists public.fin_categorias (
  id serial primary key,
  nome text not null unique,
  grupo text not null,
  ativo boolean not null default true
);
create table if not exists public.fin_contas_bancarias (
  id serial primary key,
  empresa text not null check (empresa in ('faculdade','escola')),
  nome text not null,
  ativo boolean not null default true,
  unique (empresa, nome)
);
create table if not exists public.fin_fornecedores (
  id serial primary key,
  nome text not null,
  documento text,
  email text,
  telefone text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create unique index if not exists fin_fornecedores_nome_uq on public.fin_fornecedores (lower(nome));

create table if not exists public.fin_pagar (
  id bigserial primary key,
  empresa text not null check (empresa in ('faculdade','escola')),
  destino_tipo text not null default 'fornecedor' check (destino_tipo in ('aluno','fornecedor','funcionario')),
  destino_nome text not null,
  destino_ref integer,
  numero_documento text,
  data_entrada date not null default current_date,
  valor_parcela numeric(14,2) not null default 0,
  num_parcelas integer not null default 1 check (num_parcelas between 1 and 120),
  valor_total numeric(14,2) not null default 0,
  primeiro_vencimento date not null,
  categoria_id integer references public.fin_categorias(id),
  complemento text,
  descricao text,
  data_competencia date,
  forma_cobranca text,
  conta_id integer references public.fin_contas_bancarias(id),
  mora_diaria_pct numeric(8,4) not null default 0,
  observacoes text,
  origem text not null default 'manual',
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists fin_pagar_empresa_idx on public.fin_pagar (empresa, primeiro_vencimento);

create table if not exists public.fin_pagar_parcelas (
  id bigserial primary key,
  pagar_id bigint not null references public.fin_pagar(id) on delete cascade,
  numero integer not null,
  valor numeric(14,2) not null,
  vencimento date not null,
  forma_cobranca text,
  situacao text not null default 'Pendente' check (situacao in ('Pendente','Paga','Cancelada')),
  data_pagamento date,
  valor_pago numeric(14,2),
  conta_id integer references public.fin_contas_bancarias(id),
  data_referencia date,
  competencia date,
  numero_recibo text,
  anexos jsonb not null default '[]'::jsonb,
  unique (pagar_id, numero)
);
create index if not exists fin_pagar_parcelas_venc_idx on public.fin_pagar_parcelas (vencimento) where situacao = 'Pendente';
create index if not exists fin_pagar_parcelas_pgto_idx on public.fin_pagar_parcelas (data_pagamento) where situacao = 'Paga';

do $$ declare t text; begin
  foreach t in array array['fin_categorias','fin_contas_bancarias','fin_fornecedores','fin_pagar','fin_pagar_parcelas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_adm', t);
    execute format('create policy %I on public.%I for all using (public.is_admin()) with check (public.is_admin())', t || '_adm', t);
  end loop;
end $$;

insert into public.fin_categorias (nome, grupo) values
 ('Salário','Pessoal e encargos'),('Vale Transporte','Pessoal e encargos'),('Encargos e benefícios','Pessoal e encargos'),
 ('Coordenação Pedagógica','Corpo docente e pedagógico'),('Mediação Pedagógica','Corpo docente e pedagógico'),('Docentes e professores','Corpo docente e pedagógico'),
 ('Marketing - Propaganda e Publicidade','Marketing e comercial'),('Comissões','Marketing e comercial'),
 ('Licença de Plataformas Digitais','Tecnologia e sistemas'),('Manutenção de Sistemas','Tecnologia e sistemas'),('Assinaturas','Tecnologia e sistemas'),
 ('Seguros','Administrativo e utilidades'),('Gravação','Administrativo e utilidades'),('Confraternização','Administrativo e utilidades'),('Convênios e certificações','Administrativo e utilidades'),('Água, luz e internet','Administrativo e utilidades'),('Aluguel','Administrativo e utilidades'),
 ('Tarifas bancárias','Tarifas e taxas (Pix, boleto, cartão)'),('Taxas de cartão e Pix','Tarifas e taxas (Pix, boleto, cartão)'),
 ('Impostos e contribuições','Tributos e impostos'),
 ('Repasse à Fundação','Repasse à Fundação'),
 ('Devolução','Devoluções a alunos'),
 ('Outras despesas','Outras despesas')
on conflict (nome) do nothing;
insert into public.fin_contas_bancarias (empresa, nome) values ('faculdade','Bradesco FICV'),('faculdade','Caixa / Tesouraria'),('escola','Bradesco Escola'),('escola','Caixa / Tesouraria')
on conflict do nothing;

insert into storage.buckets (id, name, public, file_size_limit)
values ('fin-anexos', 'fin-anexos', false, 10485760) on conflict (id) do nothing;
drop policy if exists fin_anexos_all on storage.objects;
create policy fin_anexos_all on storage.objects for all to authenticated
  using (bucket_id = 'fin-anexos' and public.is_admin()) with check (bucket_id = 'fin-anexos' and public.is_admin());

-- Salva o plano e as parcelas de uma vez. Parcelas com id são atualizadas; as que sumiram da lista são apagadas
-- (só se não estiverem pagas); as sem id são criadas.
create or replace function public.fin_pagar_salvar(p_plano jsonb, p_parcelas jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p_plano->>'id','')::bigint; r jsonb; v_ids bigint[];
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  if jsonb_array_length(coalesce(p_parcelas,'[]'::jsonb)) = 0 then raise exception 'Informe ao menos uma parcela'; end if;
  if coalesce(btrim(p_plano->>'destino_nome'),'') = '' then raise exception 'Informe o destino'; end if;
  if v_id is null then
    insert into fin_pagar (empresa, destino_tipo, destino_nome, destino_ref, numero_documento, data_entrada, valor_parcela, num_parcelas, valor_total,
      primeiro_vencimento, categoria_id, complemento, descricao, data_competencia, forma_cobranca, conta_id, mora_diaria_pct, observacoes)
    values (p_plano->>'empresa', coalesce(p_plano->>'destino_tipo','fornecedor'), btrim(p_plano->>'destino_nome'), nullif(p_plano->>'destino_ref','')::int,
      nullif(p_plano->>'numero_documento',''), coalesce(nullif(p_plano->>'data_entrada','')::date, current_date),
      coalesce(nullif(p_plano->>'valor_parcela','')::numeric,0), coalesce(nullif(p_plano->>'num_parcelas','')::int,1), coalesce(nullif(p_plano->>'valor_total','')::numeric,0),
      (p_plano->>'primeiro_vencimento')::date, nullif(p_plano->>'categoria_id','')::int, nullif(p_plano->>'complemento',''), nullif(p_plano->>'descricao',''),
      nullif(p_plano->>'data_competencia','')::date, nullif(p_plano->>'forma_cobranca',''), nullif(p_plano->>'conta_id','')::int,
      coalesce(nullif(p_plano->>'mora_diaria_pct','')::numeric,0), nullif(p_plano->>'observacoes',''))
    returning id into v_id;
  else
    update fin_pagar set empresa = p_plano->>'empresa', destino_tipo = coalesce(p_plano->>'destino_tipo','fornecedor'), destino_nome = btrim(p_plano->>'destino_nome'),
      destino_ref = nullif(p_plano->>'destino_ref','')::int, numero_documento = nullif(p_plano->>'numero_documento',''),
      data_entrada = coalesce(nullif(p_plano->>'data_entrada','')::date, data_entrada),
      valor_parcela = coalesce(nullif(p_plano->>'valor_parcela','')::numeric,0), num_parcelas = coalesce(nullif(p_plano->>'num_parcelas','')::int,1),
      valor_total = coalesce(nullif(p_plano->>'valor_total','')::numeric,0), primeiro_vencimento = (p_plano->>'primeiro_vencimento')::date,
      categoria_id = nullif(p_plano->>'categoria_id','')::int, complemento = nullif(p_plano->>'complemento',''), descricao = nullif(p_plano->>'descricao',''),
      data_competencia = nullif(p_plano->>'data_competencia','')::date, forma_cobranca = nullif(p_plano->>'forma_cobranca',''),
      conta_id = nullif(p_plano->>'conta_id','')::int, mora_diaria_pct = coalesce(nullif(p_plano->>'mora_diaria_pct','')::numeric,0),
      observacoes = nullif(p_plano->>'observacoes',''), atualizado_em = now()
     where id = v_id;
    if not found then raise exception 'Conta não encontrada'; end if;
  end if;

  select coalesce(array_agg((x->>'id')::bigint), '{}') into v_ids from jsonb_array_elements(p_parcelas) x where nullif(x->>'id','') is not null;
  if exists (select 1 from fin_pagar_parcelas where pagar_id = v_id and situacao = 'Paga' and id <> all (v_ids)) then
    raise exception 'Há parcela paga que não pode ser removida';
  end if;
  delete from fin_pagar_parcelas where pagar_id = v_id and id <> all (v_ids);
  -- renumera para liberar a chave (pagar_id, numero) antes de gravar
  update fin_pagar_parcelas set numero = numero + 100000 where pagar_id = v_id;

  for r in select * from jsonb_array_elements(p_parcelas) loop
    if nullif(r->>'id','') is not null then
      update fin_pagar_parcelas set numero = (r->>'numero')::int, valor = (r->>'valor')::numeric, vencimento = (r->>'vencimento')::date,
        forma_cobranca = nullif(r->>'forma_cobranca',''), situacao = coalesce(r->>'situacao','Pendente'),
        data_pagamento = nullif(r->>'data_pagamento','')::date, valor_pago = nullif(r->>'valor_pago','')::numeric,
        conta_id = nullif(r->>'conta_id','')::int, data_referencia = nullif(r->>'data_referencia','')::date,
        competencia = nullif(r->>'competencia','')::date, numero_recibo = nullif(r->>'numero_recibo',''),
        anexos = coalesce(r->'anexos','[]'::jsonb)
       where id = (r->>'id')::bigint and pagar_id = v_id;
    else
      insert into fin_pagar_parcelas (pagar_id, numero, valor, vencimento, forma_cobranca, situacao, data_pagamento, valor_pago, conta_id, data_referencia, competencia, numero_recibo, anexos)
      values (v_id, (r->>'numero')::int, (r->>'valor')::numeric, (r->>'vencimento')::date, nullif(r->>'forma_cobranca',''), coalesce(r->>'situacao','Pendente'),
        nullif(r->>'data_pagamento','')::date, nullif(r->>'valor_pago','')::numeric, nullif(r->>'conta_id','')::int, nullif(r->>'data_referencia','')::date,
        nullif(r->>'competencia','')::date, nullif(r->>'numero_recibo',''), coalesce(r->'anexos','[]'::jsonb));
    end if;
  end loop;
  return v_id;
end $$;
revoke all on function public.fin_pagar_salvar(jsonb, jsonb) from public, anon;
grant execute on function public.fin_pagar_salvar(jsonb, jsonb) to authenticated;

-- Só exclui o plano se nada foi pago.
create or replace function public.fin_pagar_excluir(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  if exists (select 1 from fin_pagar_parcelas where pagar_id = p_id and situacao = 'Paga') then
    raise exception 'Há parcela paga: cancele as parcelas pendentes em vez de excluir';
  end if;
  delete from fin_pagar where id = p_id;
end $$;
revoke all on function public.fin_pagar_excluir(bigint) from public, anon;
grant execute on function public.fin_pagar_excluir(bigint) to authenticated;

-- Saídas para DRE, fluxo de caixa e conciliação. Competência = data de competência (ou vencimento).
create or replace function public.financeiro_saidas(p_inicio date, p_fim date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  select jsonb_build_object(
    'dre', coalesce((select jsonb_agg(jsonb_build_object('empresa', empresa, 'mes', mes, 'grupo', grupo, 'valor', val) order by mes, grupo) from (
        select p.empresa, to_char(date_trunc('month', coalesce(x.competencia, p.data_competencia, x.vencimento)), 'YYYY-MM') as mes,
               coalesce(c.grupo, 'Outras despesas') as grupo, sum(x.valor) as val
          from fin_pagar_parcelas x join fin_pagar p on p.id = x.pagar_id left join fin_categorias c on c.id = p.categoria_id
         where x.situacao <> 'Cancelada' and coalesce(x.competencia, p.data_competencia, x.vencimento) between p_inicio and p_fim
         group by 1, 2, 3) d), '[]'::jsonb),
    'semanas', coalesce((select jsonb_agg(jsonb_build_object('empresa', empresa, 'semana', sem, 'valor', val) order by sem) from (
        select p.empresa, to_char(date_trunc('week', greatest(x.vencimento, current_date)), 'YYYY-MM-DD') as sem, sum(x.valor) as val
          from fin_pagar_parcelas x join fin_pagar p on p.id = x.pagar_id
         where x.situacao = 'Pendente' and x.vencimento < current_date + 84
         group by 1, 2) s), '[]'::jsonb),
    'kpis', coalesce((select jsonb_agg(jsonb_build_object('empresa', empresa, 'pago', pago, 'a_pagar_periodo', periodo, 'vencido', vencido, 'a_vencer', a_vencer, 'vence_7d', v7)) from (
        select p.empresa,
          coalesce(sum(x.valor_pago) filter (where x.situacao = 'Paga' and x.data_pagamento between p_inicio and p_fim), 0) as pago,
          coalesce(sum(x.valor) filter (where x.situacao = 'Pendente' and x.vencimento between p_inicio and p_fim), 0) as periodo,
          coalesce(sum(x.valor) filter (where x.situacao = 'Pendente' and x.vencimento < current_date), 0) as vencido,
          coalesce(sum(x.valor) filter (where x.situacao = 'Pendente' and x.vencimento >= current_date), 0) as a_vencer,
          coalesce(sum(x.valor) filter (where x.situacao = 'Pendente' and x.vencimento between current_date and current_date + 7), 0) as v7
          from fin_pagar_parcelas x join fin_pagar p on p.id = x.pagar_id group by p.empresa) k), '[]'::jsonb),
    'dia_conta', coalesce((select jsonb_agg(jsonb_build_object('empresa', empresa, 'dia', dia, 'conta', conta, 'valor', val) order by dia desc) from (
        select p.empresa, x.data_pagamento as dia, coalesce(cb.nome, 'Sem conta informada') as conta, sum(coalesce(x.valor_pago, x.valor)) as val
          from fin_pagar_parcelas x join fin_pagar p on p.id = x.pagar_id left join fin_contas_bancarias cb on cb.id = coalesce(x.conta_id, p.conta_id)
         where x.situacao = 'Paga' and x.data_pagamento between p_inicio and p_fim group by 1, 2, 3) c), '[]'::jsonb)
  ) into v;
  return v;
end $$;
revoke all on function public.financeiro_saidas(date, date) from public, anon;
grant execute on function public.financeiro_saidas(date, date) to authenticated;
