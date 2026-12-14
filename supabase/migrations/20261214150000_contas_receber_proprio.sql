-- Contas a Receber próprio (lançamento e quitação pelo sistema). Convive com as parcelas espelhadas do Sponte.
alter table public.fin_categorias add column if not exists tipo text not null default 'despesa';
alter table public.fin_categorias drop constraint if exists fin_categorias_tipo_ck;
alter table public.fin_categorias add constraint fin_categorias_tipo_ck check (tipo in ('despesa','receita'));
insert into public.fin_categorias (nome, grupo, tipo) values
 ('Mensalidade','Mensalidades','receita'),('Matrícula','Matrículas','receita'),('Acordo Financeiro','Acordos','receita'),
 ('Taxas de Protocolos/Requerimentos e Outros','Outras receitas','receita'),('Multa Contratual','Outras receitas','receita'),
 ('Material Didático','Outras receitas','receita'),('Eventos e cursos livres','Outras receitas','receita'),('Outras receitas','Outras receitas','receita')
on conflict (nome) do nothing;

create table if not exists public.fin_receber (
  id bigserial primary key,
  empresa text not null check (empresa in ('faculdade','escola')),
  sacado_tipo text not null default 'aluno' check (sacado_tipo in ('aluno','cliente','funcionario')),
  sacado_nome text not null,
  sacado_ref integer,
  numero_documento text,
  data_entrada date not null default current_date,
  valor_parcela numeric(14,2) not null default 0,
  num_parcelas integer not null default 1 check (num_parcelas between 1 and 120),
  valor_total numeric(14,2) not null default 0,
  primeiro_vencimento date not null,
  categoria_id integer references public.fin_categorias(id),
  complemento text,
  data_competencia date,
  bolsa_pct numeric(6,2) not null default 0 check (bolsa_pct between 0 and 100),
  bolsa_motivo text,
  forma_cobranca text,
  conta_id integer references public.fin_contas_bancarias(id),
  observacoes text,
  origem text not null default 'manual',
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists fin_receber_emp_idx on public.fin_receber (empresa, primeiro_vencimento);
create table if not exists public.fin_receber_parcelas (
  id bigserial primary key,
  receber_id bigint not null references public.fin_receber(id) on delete cascade,
  numero integer not null,
  valor numeric(14,2) not null,
  vencimento date not null,
  forma_cobranca text,
  situacao text not null default 'Pendente' check (situacao in ('Pendente','Quitada','Cancelada')),
  data_pagamento date,
  valor_pago numeric(14,2),
  tipo_recebimento text,
  conta_id integer references public.fin_contas_bancarias(id),
  competencia date,
  numero_recibo text,
  anexos jsonb not null default '[]'::jsonb,
  unique (receber_id, numero)
);
create index if not exists fin_receber_parc_venc_idx on public.fin_receber_parcelas (vencimento) where situacao = 'Pendente';
create index if not exists fin_receber_parc_pgto_idx on public.fin_receber_parcelas (data_pagamento) where situacao = 'Quitada';
do $$ declare t text; begin
  foreach t in array array['fin_receber','fin_receber_parcelas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_adm', t);
    execute format('create policy %I on public.%I for all using (public.is_admin()) with check (public.is_admin())', t || '_adm', t);
  end loop;
end $$;

create or replace function public.fin_receber_salvar(p_plano jsonb, p_parcelas jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p_plano->>'id','')::bigint; r jsonb; v_ids bigint[];
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  if jsonb_array_length(coalesce(p_parcelas,'[]'::jsonb)) = 0 then raise exception 'Informe ao menos uma parcela'; end if;
  if coalesce(btrim(p_plano->>'sacado_nome'),'') = '' then raise exception 'Informe o sacado'; end if;
  if v_id is null then
    insert into fin_receber (empresa, sacado_tipo, sacado_nome, sacado_ref, numero_documento, data_entrada, valor_parcela, num_parcelas, valor_total, primeiro_vencimento,
      categoria_id, complemento, data_competencia, bolsa_pct, bolsa_motivo, forma_cobranca, conta_id, observacoes)
    values (p_plano->>'empresa', coalesce(p_plano->>'sacado_tipo','aluno'), btrim(p_plano->>'sacado_nome'), nullif(p_plano->>'sacado_ref','')::int, nullif(p_plano->>'numero_documento',''),
      coalesce(nullif(p_plano->>'data_entrada','')::date, current_date), coalesce(nullif(p_plano->>'valor_parcela','')::numeric,0), coalesce(nullif(p_plano->>'num_parcelas','')::int,1),
      coalesce(nullif(p_plano->>'valor_total','')::numeric,0), (p_plano->>'primeiro_vencimento')::date, nullif(p_plano->>'categoria_id','')::int, nullif(p_plano->>'complemento',''),
      nullif(p_plano->>'data_competencia','')::date, coalesce(nullif(p_plano->>'bolsa_pct','')::numeric,0), nullif(p_plano->>'bolsa_motivo',''), nullif(p_plano->>'forma_cobranca',''),
      nullif(p_plano->>'conta_id','')::int, nullif(p_plano->>'observacoes','')) returning id into v_id;
  else
    update fin_receber set empresa = p_plano->>'empresa', sacado_tipo = coalesce(p_plano->>'sacado_tipo','aluno'), sacado_nome = btrim(p_plano->>'sacado_nome'),
      sacado_ref = nullif(p_plano->>'sacado_ref','')::int, numero_documento = nullif(p_plano->>'numero_documento',''), data_entrada = coalesce(nullif(p_plano->>'data_entrada','')::date, data_entrada),
      valor_parcela = coalesce(nullif(p_plano->>'valor_parcela','')::numeric,0), num_parcelas = coalesce(nullif(p_plano->>'num_parcelas','')::int,1),
      valor_total = coalesce(nullif(p_plano->>'valor_total','')::numeric,0), primeiro_vencimento = (p_plano->>'primeiro_vencimento')::date,
      categoria_id = nullif(p_plano->>'categoria_id','')::int, complemento = nullif(p_plano->>'complemento',''), data_competencia = nullif(p_plano->>'data_competencia','')::date,
      bolsa_pct = coalesce(nullif(p_plano->>'bolsa_pct','')::numeric,0), bolsa_motivo = nullif(p_plano->>'bolsa_motivo',''), forma_cobranca = nullif(p_plano->>'forma_cobranca',''),
      conta_id = nullif(p_plano->>'conta_id','')::int, observacoes = nullif(p_plano->>'observacoes',''), atualizado_em = now()
     where id = v_id;
    if not found then raise exception 'Conta não encontrada'; end if;
  end if;
  select coalesce(array_agg((x->>'id')::bigint), '{}') into v_ids from jsonb_array_elements(p_parcelas) x where nullif(x->>'id','') is not null;
  if exists (select 1 from fin_receber_parcelas where receber_id = v_id and situacao = 'Quitada' and id <> all (v_ids)) then
    raise exception 'Há parcela quitada que não pode ser removida';
  end if;
  delete from fin_receber_parcelas where receber_id = v_id and id <> all (v_ids);
  update fin_receber_parcelas set numero = numero + 100000 where receber_id = v_id;
  for r in select * from jsonb_array_elements(p_parcelas) loop
    if nullif(r->>'id','') is not null then
      -- parcela quitada só muda de número; o resto dela é alterado pela quitação
      update fin_receber_parcelas set numero = (r->>'numero')::int,
        valor = case when situacao = 'Quitada' then valor else (r->>'valor')::numeric end,
        vencimento = case when situacao = 'Quitada' then vencimento else (r->>'vencimento')::date end,
        forma_cobranca = nullif(r->>'forma_cobranca',''), competencia = nullif(r->>'competencia','')::date,
        situacao = case when situacao = 'Quitada' then situacao else coalesce(r->>'situacao','Pendente') end,
        anexos = coalesce(r->'anexos', anexos)
       where id = (r->>'id')::bigint and receber_id = v_id;
    else
      insert into fin_receber_parcelas (receber_id, numero, valor, vencimento, forma_cobranca, situacao, competencia)
      values (v_id, (r->>'numero')::int, (r->>'valor')::numeric, (r->>'vencimento')::date, nullif(r->>'forma_cobranca',''),
              case when r->>'situacao' = 'Cancelada' then 'Cancelada' else 'Pendente' end, nullif(r->>'competencia','')::date);
    end if;
  end loop;
  return v_id;
end $$;
revoke all on function public.fin_receber_salvar(jsonb, jsonb) from public, anon;
grant execute on function public.fin_receber_salvar(jsonb, jsonb) to authenticated;

create or replace function public.fin_receber_excluir(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  if exists (select 1 from fin_receber_parcelas where receber_id = p_id and situacao = 'Quitada') then
    raise exception 'Há parcela quitada: cancele as pendentes em vez de excluir';
  end if;
  delete from fin_receber where id = p_id;
end $$;
revoke all on function public.fin_receber_excluir(bigint) from public, anon;
grant execute on function public.fin_receber_excluir(bigint) to authenticated;

-- Quita uma parcela própria (idempotente: quitada de novo é erro). Quitação também pode ser desfeita.
create or replace function public.fin_receber_quitar(p_parcela_id bigint, p_data date, p_valor numeric, p_tipo text, p_conta int, p_recibo text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  if p_valor is null or p_valor < 0 then raise exception 'Informe o valor recebido'; end if;
  if p_data is null then raise exception 'Informe a data do recebimento'; end if;
  update fin_receber_parcelas set situacao = 'Quitada', data_pagamento = p_data, valor_pago = p_valor, tipo_recebimento = nullif(p_tipo,''),
    conta_id = p_conta, numero_recibo = nullif(p_recibo,'') where id = p_parcela_id and situacao = 'Pendente';
  if not found then raise exception 'Parcela não está pendente'; end if;
end $$;
revoke all on function public.fin_receber_quitar(bigint, date, numeric, text, int, text) from public, anon;
grant execute on function public.fin_receber_quitar(bigint, date, numeric, text, int, text) to authenticated;

create or replace function public.fin_receber_desfazer(p_parcela_id bigint, p_acao text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  if p_acao = 'cancelar' then
    update fin_receber_parcelas set situacao = 'Cancelada' where id = p_parcela_id and situacao = 'Pendente';
  elsif p_acao in ('reabrir','estornar') then
    update fin_receber_parcelas set situacao = 'Pendente', data_pagamento = null, valor_pago = null, tipo_recebimento = null, numero_recibo = null where id = p_parcela_id and situacao in ('Quitada','Cancelada');
  else raise exception 'ação inválida'; end if;
  if not found then raise exception 'Parcela não encontrada ou em outra situação'; end if;
end $$;
revoke all on function public.fin_receber_desfazer(bigint, text) from public, anon;
grant execute on function public.fin_receber_desfazer(bigint, text) to authenticated;

-- Lista unificada: Sponte (Faculdade e Escola) + lançamentos próprios.
drop function if exists public.fin_receber_lista(text, text, date, date, text, text, text, int, int);
create function public.fin_receber_lista(
  p_empresa text default null, p_situacao text default 'pendentes', p_inicio date default null, p_fim date default null,
  p_q text default null, p_forma text default null, p_categoria text default null, p_limit int default 500, p_offset int default 0)
returns table(empresa text, id text, origem text, plano_id bigint, parcela_id bigint, conta_receber_id bigint, numero_parcela text, aluno_id int, sacado text, vencimento date, valor numeric,
  categoria text, situacao text, data_pagamento date, valor_pago numeric, juros_multa numeric, forma text, bolsa text, conta text,
  total bigint, soma_valor numeric, soma_juros numeric)
language plpgsql stable security definer set search_path = public, extensions as $$
declare q text := nullif(btrim(coalesce(p_q, '')), '');
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  return query
  with u as (
    select 'faculdade'::text as emp, 'sponte'::text as org, null::bigint as pl, null::bigint as pa, s.id::text as rid, s.conta_receber_id as cr, s.numero_parcela as np, s.aluno_id as al, s.sacado as sc,
           s.vencimento as ve, s.valor_parcela as va, s.categoria as ca, s.situacao_parcela as st, s.data_pagamento as dp, s.valor_pago as vp, s.forma_cobranca as fo, s.bolsa_associada as bo,
           s.conta_creditar as co, 0::numeric as bp
      from sponte_parcelas s where p_empresa is null or p_empresa = 'faculdade'
    union all
    select 'escola', 'sponte', null, null, e.id::text, e.conta_receber_id, e.numero_parcela, e.aluno_id, e.sacado, e.vencimento, e.valor_parcela, e.categoria, e.situacao_parcela,
           e.data_pagamento, e.valor_pago, e.forma_cobranca, e.bolsa_associada, e.conta_creditar, 0
      from escola_sponte_parcelas e where p_empresa is null or p_empresa = 'escola'
    union all
    select r.empresa, 'sistema', r.id, x.id, 'n' || x.id, null, x.numero || '/' || r.num_parcelas, case when r.sacado_tipo = 'aluno' then r.sacado_ref end, r.sacado_nome, x.vencimento, x.valor, c.nome,
           case x.situacao when 'Quitada' then 'Quitada' when 'Cancelada' then 'Cancelada' else 'Pendente' end, x.data_pagamento, x.valor_pago,
           coalesce(x.tipo_recebimento, x.forma_cobranca, r.forma_cobranca), case when r.bolsa_pct > 0 then 'Bolsa ' || trim(trailing '.' from trim(trailing '0' from r.bolsa_pct::text)) || '%' end,
           cb.nome, r.bolsa_pct
      from fin_receber_parcelas x join fin_receber r on r.id = x.receber_id left join fin_categorias c on c.id = r.categoria_id left join fin_contas_bancarias cb on cb.id = coalesce(x.conta_id, r.conta_id)
     where p_empresa is null or p_empresa = r.empresa
  ), f as (
    select u.emp, u.org, u.pl, u.pa, u.rid, u.cr, u.np, u.al, u.sc, u.ve, u.va, u.ca,
           case when u.st = 'Quitada' then 'Quitada' when u.st ilike 'cancel%' or u.st ilike 'renegoc%' then 'Cancelada' when u.ve < current_date then 'Vencida' else 'Pendente' end as sit,
           u.dp, u.vp, u.fo, u.bo, u.co, u.bp
      from u
     where (p_inicio is null or u.ve >= p_inicio) and (p_fim is null or u.ve <= p_fim)
       and (p_forma is null or u.fo = p_forma) and (p_categoria is null or u.ca = p_categoria)
       and (q is null or unaccent(lower(coalesce(u.sc, ''))) like '%' || unaccent(lower(q)) || '%')
       and case coalesce(p_situacao, 'pendentes')
             when 'pendentes' then u.st = 'Pendente'
             when 'vencidas' then u.st = 'Pendente' and u.ve < current_date
             when 'quitadas' then u.st = 'Quitada'
             when 'canceladas' then u.st ilike 'cancel%' or u.st ilike 'renegoc%'
             else true end
  ), g as (
    select f.*, case when f.sit = 'Vencida' then round(f.va * (1 - f.bp / 100) * (0.02 + 0.00033 * (current_date - f.ve)), 2) else 0 end as jm from f
  )
  select g.emp, g.rid, g.org, g.pl, g.pa, g.cr, g.np, g.al, g.sc, g.ve, g.va, g.ca, g.sit, g.dp, g.vp, g.jm, g.fo, g.bo, g.co,
         count(*) over (), sum(g.va) over (), sum(g.jm) over ()
    from g order by g.ve, g.sc
   limit least(greatest(p_limit, 1), 2000) offset greatest(p_offset, 0);
end $$;
revoke all on function public.fin_receber_lista(text, text, date, date, text, text, text, int, int) from public, anon;
grant execute on function public.fin_receber_lista(text, text, date, date, text, text, text, int, int) to authenticated;
