-- Polos e parceiros: cadastro, link próprio de matrícula, comissão por venda, conferência e repasse pelo Contas a Pagar,
-- painel de indicadores e materiais de divulgação. Só admin lê e escreve (a página do polo passa pela edge function polo-publico).

create table if not exists public.polos (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (codigo ~ '^[a-z0-9][a-z0-9-]{1,38}$'),       -- vai no link: /matricula/<oferta>?polo=<codigo>
  token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), -- página privada do polo
  nome text not null,
  empresa text not null default 'faculdade' check (empresa in ('faculdade','escola')),
  responsavel text, email text, telefone text, documento text,
  cep text, endereco text, cidade text, uf text,
  ativo boolean not null default true,
  comissao_tipo text not null default 'percentual' check (comissao_tipo in ('percentual','fixo')),
  comissao_valor numeric(12,2) not null default 0 check (comissao_valor >= 0),
  comissao_base text not null default 'contrato' check (comissao_base in ('contrato','mensalidades','matricula')),
  repasse_dias int not null default 30 check (repasse_dias between 0 and 365),    -- vencimento do repasse: dias após o aceite
  meta_mensal int,
  pix_chave text, banco text, agencia text, conta text,
  fornecedor_id int references public.fin_fornecedores(id) on delete set null,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- regra diferente da padrão do polo, por curso (chave de ac_curso_chave) ou por nível
create table if not exists public.polo_regras (
  id bigserial primary key,
  polo_id uuid not null references public.polos(id) on delete cascade,
  curso_chave text,
  nivel text check (nivel in ('graduacao','pos','livre')),
  tipo text not null check (tipo in ('percentual','fixo')),
  valor numeric(12,2) not null check (valor >= 0),
  base text not null default 'contrato' check (base in ('contrato','mensalidades','matricula')),
  check (curso_chave is not null or nivel is not null)
);
create index if not exists polo_regras_polo on public.polo_regras (polo_id);

alter table public.mat_matriculas add column if not exists polo_id uuid references public.polos(id) on delete set null;
create index if not exists mat_matriculas_polo on public.mat_matriculas (polo_id) where polo_id is not null;

create table if not exists public.polo_comissoes (
  id uuid primary key default gen_random_uuid(),
  polo_id uuid not null references public.polos(id) on delete restrict,
  matricula_id uuid not null unique references public.mat_matriculas(id) on delete cascade,
  curso text, aluno_nome text, nivel text,
  base_tipo text not null, base_valor numeric(14,2) not null default 0,
  regra_tipo text not null, regra_valor numeric(12,2) not null default 0,
  valor_calculado numeric(14,2) not null default 0,
  valor numeric(14,2) not null default 0,
  status text not null default 'a_conferir' check (status in ('a_conferir','aprovada','rejeitada','paga','cancelada')),
  motivo text,
  conferido_por uuid, conferido_em timestamptz,
  pagar_id bigint references public.fin_pagar(id) on delete set null,
  pago_em date,
  criado_em timestamptz not null default now()
);
create index if not exists polo_comissoes_polo on public.polo_comissoes (polo_id, status);
create index if not exists polo_comissoes_pagar on public.polo_comissoes (pagar_id) where pagar_id is not null;

create table if not exists public.polo_materiais (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  descricao text,
  categoria text not null default 'geral' check (categoria in ('geral','campanha','institucional','curso','redes','documento','treinamento')),
  tipo text not null default 'arquivo' check (tipo in ('arquivo','link')),
  arquivo_path text, nome_arquivo text, mime text, tamanho bigint,
  url text,
  curso_chave text,
  polo_id uuid references public.polos(id) on delete cascade,   -- nulo = vale para todos os polos
  inicio date, fim date,
  ativo boolean not null default true,
  destaque boolean not null default false,
  ordem int not null default 0,
  downloads int not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['polos','polo_regras','polo_comissoes','polo_materiais'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_adm', t);
    execute format('create policy %I on public.%I for all using (public.is_admin()) with check (public.is_admin())', t || '_adm', t);
  end loop;
end $$;

insert into storage.buckets (id, name, public, file_size_limit)
values ('polo-materiais', 'polo-materiais', true, 31457280) on conflict (id) do nothing;
drop policy if exists polo_materiais_escrita on storage.objects;
create policy polo_materiais_escrita on storage.objects for all to authenticated
  using (bucket_id = 'polo-materiais' and public.is_admin()) with check (bucket_id = 'polo-materiais' and public.is_admin());

-- valor do contrato = mensalidades + matrícula cobrada à parte (quando houver)
create or replace function public.mat_valor_contrato(p_cond jsonb) returns numeric
language sql immutable as $$
  select coalesce(nullif(p_cond->'oferta'->>'valor_total','')::numeric, 0) + coalesce(nullif(p_cond->'oferta'->>'valor_matricula','')::numeric, 0)
$$;

-- aplica a regra do polo (curso > nível > padrão) às condições congeladas da matrícula
create or replace function public.polo_comissao_calcular(p_polo uuid, p_cond jsonb)
returns table (base_tipo text, base_valor numeric, regra_tipo text, regra_valor numeric, valor numeric)
language plpgsql stable security definer set search_path = public as $$
declare po public.polos; rg public.polo_regras; v_tipo text; v_val numeric; v_base text; v_bv numeric;
  vt numeric := coalesce(nullif(p_cond->'oferta'->>'valor_total','')::numeric, 0);
  vm numeric := coalesce(nullif(p_cond->'oferta'->>'valor_matricula','')::numeric, 0);
  vp numeric := coalesce(nullif(p_cond->'oferta'->>'valor_parcela','')::numeric, 0);
begin
  select * into po from polos where id = p_polo;
  if not found then return; end if;
  select * into rg from polo_regras r where r.polo_id = p_polo and r.curso_chave is not null
     and r.curso_chave = ac_curso_chave(p_cond->'oferta'->>'curso') limit 1;
  if not found then
    select * into rg from polo_regras r where r.polo_id = p_polo and r.curso_chave is null and r.nivel = p_cond->'oferta'->>'nivel' limit 1;
  end if;
  if found then v_tipo := rg.tipo; v_val := rg.valor; v_base := rg.base;
  else v_tipo := po.comissao_tipo; v_val := po.comissao_valor; v_base := po.comissao_base; end if;
  v_bv := case v_base when 'mensalidades' then vt when 'matricula' then case when vm > 0 then vm else vp end else vt + vm end;
  return query select v_base, v_bv, v_tipo, v_val,
    case when v_tipo = 'fixo' then round(v_val, 2) else round(v_bv * v_val / 100, 2) end;
end $$;
revoke all on function public.polo_comissao_calcular(uuid, jsonb) from public, anon;

-- cria a comissão (a conferir) quando a matrícula de um polo fica ativa; idempotente
create or replace function public.polo_gerar_comissao(p_matricula uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m public.mat_matriculas; c record;
begin
  select * into m from mat_matriculas where id = p_matricula;
  if not found or m.polo_id is null or m.status <> 'ativa' then return; end if;
  select * into c from polo_comissao_calcular(m.polo_id, m.condicoes);
  if not found then return; end if;
  insert into polo_comissoes (polo_id, matricula_id, curso, aluno_nome, nivel, base_tipo, base_valor, regra_tipo, regra_valor, valor_calculado, valor)
  values (m.polo_id, m.id, m.condicoes->'oferta'->>'curso', m.aluno->>'nome', m.condicoes->'oferta'->>'nivel', c.base_tipo, c.base_valor, c.regra_tipo, c.regra_valor, c.valor, c.valor)
  on conflict (matricula_id) do nothing;
end $$;
revoke all on function public.polo_gerar_comissao(uuid) from public, anon, authenticated;

create or replace function public.trg_mat_matricula_polo() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.status = 'ativa' and OLD.status is distinct from 'ativa' and NEW.polo_id is not null then
    begin perform polo_gerar_comissao(NEW.id);
    exception when others then raise warning 'comissão do polo: %', sqlerrm; end;
  elsif NEW.status in ('cancelada','expirada') and OLD.status = 'ativa' then
    update polo_comissoes set status = 'cancelada', motivo = coalesce(motivo, 'Matrícula cancelada') where matricula_id = NEW.id and status = 'a_conferir';
  end if;
  return NEW;
end $$;
drop trigger if exists trg_mat_matricula_polo on public.mat_matriculas;
create trigger trg_mat_matricula_polo after update of status on public.mat_matriculas for each row execute function public.trg_mat_matricula_polo();

-- associa (ou troca) o polo de uma matrícula já feita, por exemplo quando o aluno não usou o link
create or replace function public.polo_atribuir_matricula(p_matricula uuid, p_polo uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  if exists (select 1 from polo_comissoes where matricula_id = p_matricula and status in ('aprovada','paga')) then
    raise exception 'A comissão desta matrícula já foi aprovada: não dá para trocar o polo';
  end if;
  delete from polo_comissoes where matricula_id = p_matricula and status <> 'paga';
  update mat_matriculas set polo_id = p_polo where id = p_matricula;
  if not found then raise exception 'Matrícula não encontrada'; end if;
  if p_polo is not null then perform polo_gerar_comissao(p_matricula); end if;
end $$;
revoke all on function public.polo_atribuir_matricula(uuid, uuid) from public, anon;
grant execute on function public.polo_atribuir_matricula(uuid, uuid) to authenticated;

create or replace function public.polo_comissao_ajustar(p_id uuid, p_valor numeric, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  if p_valor is null or p_valor < 0 then raise exception 'Valor inválido'; end if;
  update polo_comissoes set valor = round(p_valor, 2), motivo = nullif(btrim(p_motivo), '') where id = p_id and status = 'a_conferir';
  if not found then raise exception 'Só dá para ajustar comissão ainda a conferir'; end if;
end $$;
revoke all on function public.polo_comissao_ajustar(uuid, numeric, text) from public, anon;
grant execute on function public.polo_comissao_ajustar(uuid, numeric, text) to authenticated;

create or replace function public.polo_comissao_rejeitar(p_ids uuid[], p_motivo text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  if coalesce(btrim(p_motivo), '') = '' then raise exception 'Informe o motivo'; end if;
  update polo_comissoes set status = 'rejeitada', motivo = btrim(p_motivo), conferido_por = auth.uid(), conferido_em = now() where id = any (p_ids) and status = 'a_conferir';
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.polo_comissao_rejeitar(uuid[], text) from public, anon;
grant execute on function public.polo_comissao_rejeitar(uuid[], text) to authenticated;

create or replace function public.polo_comissao_reabrir(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  update polo_comissoes set status = 'a_conferir', conferido_por = null, conferido_em = null where id = any (p_ids) and status = 'rejeitada';
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.polo_comissao_reabrir(uuid[]) from public, anon;
grant execute on function public.polo_comissao_reabrir(uuid[]) to authenticated;

-- Aceite: uma conta a pagar por polo (um lote), com uma parcela. Quando a parcela for paga, as comissões viram "pagas".
create or replace function public.polo_comissao_aprovar(p_ids uuid[], p_vencimento date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare po public.polos; v_forn int; v_cat int; v_conta int; v_pagar bigint; v_total numeric; v_n int; v_venc date; v_lotes int := 0; v_qtd int := 0; v_nums text;
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  select id into v_cat from fin_categorias where nome = 'Comissões' and tipo = 'despesa' limit 1;
  for po in select distinct p.* from polos p join polo_comissoes c on c.polo_id = p.id where c.id = any (p_ids) and c.status = 'a_conferir' loop
    select coalesce(sum(valor), 0), count(*), string_agg('#' || mm.numero::text, ', ' order by mm.numero) into v_total, v_n, v_nums
      from polo_comissoes c join mat_matriculas mm on mm.id = c.matricula_id where c.polo_id = po.id and c.id = any (p_ids) and c.status = 'a_conferir';
    if v_n = 0 or v_total <= 0 then continue; end if;
    v_forn := po.fornecedor_id;
    if v_forn is null or not exists (select 1 from fin_fornecedores where id = v_forn) then
      select id into v_forn from fin_fornecedores where lower(nome) = lower(po.nome) limit 1;
      if v_forn is null then
        insert into fin_fornecedores (nome, documento, email, telefone) values (po.nome, po.documento, po.email, po.telefone) returning id into v_forn;
      end if;
      update polos set fornecedor_id = v_forn where id = po.id;
    end if;
    select id into v_conta from fin_contas_bancarias where empresa = po.empresa and ativo order by id limit 1;
    v_venc := coalesce(p_vencimento, current_date + po.repasse_dias);
    insert into fin_pagar (empresa, destino_tipo, destino_nome, destino_ref, data_entrada, valor_parcela, num_parcelas, valor_total, primeiro_vencimento,
      categoria_id, complemento, descricao, data_competencia, forma_cobranca, conta_id, observacoes, origem)
    values (po.empresa, 'fornecedor', po.nome, v_forn, current_date, v_total, 1, v_total, v_venc, v_cat,
      'Comissão de polo: ' || v_n || ' matrícula(s)', 'Matrículas ' || v_nums, date_trunc('month', current_date)::date,
      case when po.pix_chave is not null and btrim(po.pix_chave) <> '' then 'Pix' else 'Transferência Bancária' end, v_conta,
      nullif('Pix: ' || coalesce(po.pix_chave, '') || ' | ' || coalesce(po.banco, '') || ' ag ' || coalesce(po.agencia, '') || ' cc ' || coalesce(po.conta, ''), 'Pix:  |  ag  cc '), 'polo')
    returning id into v_pagar;
    insert into fin_pagar_parcelas (pagar_id, numero, valor, vencimento, forma_cobranca, conta_id, competencia)
    select v_pagar, 1, v_total, v_venc, forma_cobranca, conta_id, data_competencia from fin_pagar where id = v_pagar;
    update polo_comissoes set status = 'aprovada', pagar_id = v_pagar, conferido_por = auth.uid(), conferido_em = now()
     where polo_id = po.id and id = any (p_ids) and status = 'a_conferir';
    v_lotes := v_lotes + 1; v_qtd := v_qtd + v_n;
  end loop;
  return jsonb_build_object('lotes', v_lotes, 'comissoes', v_qtd);
end $$;
revoke all on function public.polo_comissao_aprovar(uuid[], date) from public, anon;
grant execute on function public.polo_comissao_aprovar(uuid[], date) to authenticated;

-- Contas a Pagar → comissão: parcela paga marca as comissões do lote como pagas; desfazer volta para aprovada
create or replace function public.trg_polo_pagar_parcela() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.situacao = 'Paga' and OLD.situacao is distinct from 'Paga' then
    if not exists (select 1 from fin_pagar_parcelas where pagar_id = NEW.pagar_id and situacao = 'Pendente') then
      update polo_comissoes set status = 'paga', pago_em = coalesce(NEW.data_pagamento, current_date) where pagar_id = NEW.pagar_id and status = 'aprovada';
    end if;
  elsif OLD.situacao = 'Paga' and NEW.situacao <> 'Paga' then
    update polo_comissoes set status = 'aprovada', pago_em = null where pagar_id = NEW.pagar_id and status = 'paga';
  end if;
  return NEW;
end $$;
drop trigger if exists trg_polo_pagar_parcela on public.fin_pagar_parcelas;
create trigger trg_polo_pagar_parcela after update of situacao on public.fin_pagar_parcelas for each row execute function public.trg_polo_pagar_parcela();

-- apagar a conta a pagar devolve as comissões para a conferência
create or replace function public.trg_polo_pagar_apagada() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update polo_comissoes set status = 'a_conferir', pagar_id = null, conferido_por = null, conferido_em = null where pagar_id = OLD.id and status = 'aprovada';
  return OLD;
end $$;
drop trigger if exists trg_polo_pagar_apagada on public.fin_pagar;
create trigger trg_polo_pagar_apagada before delete on public.fin_pagar for each row execute function public.trg_polo_pagar_apagada();

-- Indicadores do painel (período por data de pagamento para "ativas" e por criação para "iniciadas")
create or replace function public.polos_dashboard(p_inicio date, p_fim date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb; v_ini timestamptz := p_inicio::timestamptz; v_fim timestamptz := (p_fim + 1)::timestamptz;
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  with
  base as (
    select m.id, m.polo_id, m.status, m.criado_em, m.pago_em,
           m.condicoes->'oferta'->>'curso' as curso, m.condicoes->'oferta'->>'nivel' as nivel, mat_valor_contrato(m.condicoes) as valor
      from mat_matriculas m where m.polo_id is not null
  ),
  ini as (select * from base where criado_em >= v_ini and criado_em < v_fim),
  ati as (select * from base where status = 'ativa' and coalesce(pago_em, criado_em) >= v_ini and coalesce(pago_em, criado_em) < v_fim),
  rank as (
    select p.id, p.nome, p.codigo, p.cidade, p.uf, p.ativo, p.meta_mensal,
      (select count(*) from ini where ini.polo_id = p.id) as iniciadas,
      (select count(*) from ini where ini.polo_id = p.id and ini.status in ('aguardando_pagamento','ativa')) as assinadas,
      (select count(*) from ati where ati.polo_id = p.id) as ativas,
      (select coalesce(sum(valor), 0) from ati where ati.polo_id = p.id) as receita,
      (select coalesce(sum(c.valor), 0) from polo_comissoes c where c.polo_id = p.id and c.status <> 'cancelada' and c.status <> 'rejeitada'
         and c.criado_em >= v_ini and c.criado_em < v_fim) as comissao
    from polos p
  ),
  ult as (select polo_id, max(coalesce(pago_em, criado_em)) as ultima from base where status = 'ativa' group by 1)
  select jsonb_build_object(
    'kpis', jsonb_build_object(
      'polos_ativos', (select count(*) from polos where ativo),
      'polos_vendendo', (select count(distinct polo_id) from ati),
      'iniciadas', (select count(*) from ini),
      'assinadas', (select count(*) from ini where status in ('aguardando_pagamento','ativa')),
      'ativas', (select count(*) from ati),
      'receita', (select coalesce(sum(valor), 0) from ati),
      'a_conferir', (select jsonb_build_object('qtd', count(*), 'valor', coalesce(sum(valor), 0), 'mais_antiga', min(criado_em)) from polo_comissoes where status = 'a_conferir'),
      'aprovada', (select jsonb_build_object('qtd', count(*), 'valor', coalesce(sum(valor), 0)) from polo_comissoes where status = 'aprovada'),
      'paga', (select jsonb_build_object('qtd', count(*), 'valor', coalesce(sum(valor), 0)) from polo_comissoes where status = 'paga' and pago_em >= p_inicio and pago_em <= p_fim)
    ),
    'ranking', coalesce((select jsonb_agg(to_jsonb(x) order by x.ativas desc, x.receita desc) from (select * from rank where ativo or ativas > 0 or iniciadas > 0) x), '[]'::jsonb),
    'por_curso', coalesce((select jsonb_agg(to_jsonb(x) order by x.ativas desc) from (select coalesce(curso, 'Sem curso') as curso, count(*) as ativas, coalesce(sum(valor), 0) as receita from ati group by 1) x), '[]'::jsonb),
    'por_nivel', coalesce((select jsonb_agg(to_jsonb(x) order by x.ativas desc) from (select coalesce(nivel, 'outro') as nivel, count(*) as ativas, coalesce(sum(valor), 0) as receita from ati group by 1) x), '[]'::jsonb),
    'por_uf', coalesce((select jsonb_agg(to_jsonb(x) order by x.ativas desc) from (
        select coalesce(p.uf, '—') as uf, count(distinct p.id) as polos, count(a.id) as ativas, coalesce(sum(a.valor), 0) as receita
          from polos p left join ati a on a.polo_id = p.id where p.ativo group by 1) x), '[]'::jsonb),
    'mensal', coalesce((select jsonb_agg(to_jsonb(x) order by x.mes) from (
        select to_char(date_trunc('month', coalesce(pago_em, criado_em)), 'YYYY-MM') as mes, count(*) as ativas, coalesce(sum(valor), 0) as receita from ati group by 1) x), '[]'::jsonb),
    'sem_venda', coalesce((select jsonb_agg(to_jsonb(x) order by x.ultima nulls first) from (
        select p.id, p.nome, p.cidade, p.uf, u.ultima from polos p left join ult u on u.polo_id = p.id
         where p.ativo and (u.ultima is null or u.ultima < now() - interval '60 days')) x), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.polos_dashboard(date, date) from public, anon;
grant execute on function public.polos_dashboard(date, date) to authenticated;
