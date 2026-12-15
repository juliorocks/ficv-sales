-- Polo onde o aluno vai estudar (escolhido na matrícula) x polo que indicou (link). Comissão da matrícula dividida 50/50 quando são
-- polos diferentes; comissão das mensalidades (só graduação) inteira para o polo onde o aluno estuda.
alter table mat_matriculas add column if not exists polo_estudo_id uuid references polos(id) on delete set null;
create index if not exists mat_matriculas_polo_estudo on mat_matriculas (polo_estudo_id) where polo_estudo_id is not null;
-- percentual sobre cada mensalidade paga (graduação). 0 = não paga comissão de mensalidade
alter table polos add column if not exists comissao_mensalidade_pct numeric(5,2) not null default 0 check (comissao_mensalidade_pct >= 0 and comissao_mensalidade_pct <= 100);

alter table polo_comissoes add column if not exists tipo text not null default 'matricula' check (tipo in ('matricula', 'mensalidade'));
alter table polo_comissoes add column if not exists parcela_numero int not null default 0;
alter table polo_comissoes add column if not exists divisao text;   -- 'indicacao' | 'estudo' quando a matrícula foi dividida entre dois polos
alter table polo_comissoes drop constraint if exists polo_comissoes_matricula_id_key;
create unique index if not exists polo_comissoes_unica on polo_comissoes (matricula_id, polo_id, tipo, parcela_numero);

-- comissão da matrícula (uma ou duas linhas) e das mensalidades já pagas
create or replace function public.polo_gerar_comissao(p_matricula uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m public.mat_matriculas; c record; v_estudo uuid; v_ind uuid; v_div boolean; r record;
begin
  select * into m from mat_matriculas where id = p_matricula;
  if not found or m.status <> 'ativa' then return; end if;
  v_ind := m.polo_id; v_estudo := coalesce(m.polo_estudo_id, m.polo_id);
  if v_estudo is null then return; end if;
  v_div := v_ind is not null and v_ind <> v_estudo;
  for r in select x.polo, x.papel from (values (v_estudo, case when v_div then 'estudo' else null end), (case when v_div then v_ind end, 'indicacao')) as x(polo, papel) where x.polo is not null loop
    select * into c from polo_comissao_calcular(r.polo, m.condicoes);
    if not found then continue; end if;
    insert into polo_comissoes (polo_id, matricula_id, curso, aluno_nome, nivel, base_tipo, base_valor, regra_tipo, regra_valor, valor_calculado, valor, tipo, parcela_numero, divisao)
    values (r.polo, m.id, m.condicoes->'oferta'->>'curso', m.aluno->>'nome', m.condicoes->'oferta'->>'nivel', c.base_tipo, c.base_valor, c.regra_tipo, c.regra_valor,
            case when v_div then round(c.valor / 2, 2) else c.valor end, case when v_div then round(c.valor / 2, 2) else c.valor end, 'matricula', 0, r.papel)
    on conflict (matricula_id, polo_id, tipo, parcela_numero) do nothing;
  end loop;
  if to_regclass('public.mat_parcelas') is not null then
    for r in execute 'select id from mat_parcelas where matricula_id = $1 and categoria = ''Mensalidade'' and situacao = ''Quitada''' using p_matricula loop
      perform polo_gerar_comissao_parcela(r.id);
    end loop;
  end if;
end $$;
revoke all on function public.polo_gerar_comissao(uuid) from public, anon, authenticated;

-- comissão de uma mensalidade paga (graduação): inteira para o polo onde o aluno estuda
create or replace function public.polo_gerar_comissao_parcela(p_parcela uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p record; m public.mat_matriculas; po public.polos; v_base numeric; v_valor numeric;
begin
  select * into p from mat_parcelas where id = p_parcela;
  if not found or p.categoria <> 'Mensalidade' or p.situacao <> 'Quitada' then return; end if;
  select * into m from mat_matriculas where id = p.matricula_id;
  if not found or m.status <> 'ativa' or coalesce(m.condicoes->'oferta'->>'nivel', '') <> 'graduacao' then return; end if;
  select * into po from polos where id = coalesce(m.polo_estudo_id, m.polo_id);
  if not found or po.comissao_mensalidade_pct <= 0 then return; end if;
  v_base := coalesce(p.valor_pago, p.valor);
  v_valor := round(v_base * po.comissao_mensalidade_pct / 100, 2);
  if v_valor <= 0 then return; end if;
  insert into polo_comissoes (polo_id, matricula_id, curso, aluno_nome, nivel, base_tipo, base_valor, regra_tipo, regra_valor, valor_calculado, valor, tipo, parcela_numero)
  values (po.id, m.id, m.condicoes->'oferta'->>'curso', m.aluno->>'nome', m.condicoes->'oferta'->>'nivel', 'mensalidade', v_base, 'percentual', po.comissao_mensalidade_pct, v_valor, v_valor, 'mensalidade', p.numero)
  on conflict (matricula_id, polo_id, tipo, parcela_numero) do nothing;
end $$;
revoke all on function public.polo_gerar_comissao_parcela(uuid) from public, anon, authenticated;

create or replace function public.trg_mat_parcela_polo() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.situacao = 'Quitada' and (TG_OP = 'INSERT' or OLD.situacao is distinct from 'Quitada') then
    begin perform polo_gerar_comissao_parcela(NEW.id);
    exception when others then raise warning 'comissão de mensalidade do polo: %', sqlerrm; end;
  end if;
  return NEW;
end $$;
do $$ begin
  if to_regclass('public.mat_parcelas') is not null then
    execute 'drop trigger if exists trg_mat_parcela_polo on public.mat_parcelas';
    execute 'create trigger trg_mat_parcela_polo after insert or update of situacao on public.mat_parcelas for each row execute function public.trg_mat_parcela_polo()';
  end if;
end $$;

-- a comissão nasce com a matrícula ativa para o polo que indicou OU o polo de estudo
create or replace function public.trg_mat_matricula_polo() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.status = 'ativa' and OLD.status is distinct from 'ativa' and (NEW.polo_id is not null or NEW.polo_estudo_id is not null) then
    begin perform polo_gerar_comissao(NEW.id);
    exception when others then raise warning 'comissão do polo: %', sqlerrm; end;
  elsif NEW.status in ('cancelada','expirada') and OLD.status = 'ativa' then
    update polo_comissoes set status = 'cancelada', motivo = coalesce(motivo, 'Matrícula cancelada') where matricula_id = NEW.id and status = 'a_conferir';
  end if;
  return NEW;
end $$;

-- aceite em lote: a descrição conta comissões (pode haver várias por matrícula)
create or replace function public.polo_comissao_aprovar(p_ids uuid[], p_vencimento date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare po public.polos; v_forn int; v_cat int; v_conta int; v_pagar bigint; v_total numeric; v_n int; v_venc date; v_lotes int := 0; v_qtd int := 0; v_nums text;
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  select id into v_cat from fin_categorias where nome = 'Comissões' and tipo = 'despesa' limit 1;
  for po in select distinct p.* from polos p join polo_comissoes c on c.polo_id = p.id where c.id = any (p_ids) and c.status = 'a_conferir' loop
    select coalesce(sum(valor), 0), count(*), string_agg(distinct '#' || mm.numero::text, ', ') into v_total, v_n, v_nums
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
      'Comissão de polo: ' || v_n || ' lançamento(s)', 'Matrículas ' || v_nums, date_trunc('month', current_date)::date,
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

-- painel do polo: matrículas que indicou OU que estudam nele; comissão somada por matrícula
create or replace function polo_meu_painel() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_polo uuid := polo_do_usuario(); po polos%rowtype; v_user polo_usuarios%rowtype; sup polo_supervisores%rowtype; r jsonb;
begin
    if v_polo is null then raise exception 'SEM_ACESSO' using errcode = '42501'; end if;
    select * into po from polos where id = v_polo;
    select * into v_user from polo_usuarios where user_id = auth.uid();
    select * into sup from polo_supervisores where id = po.supervisor_id and ativo;
    update polo_usuarios set ultimo_acesso = now() where user_id = auth.uid() and (ultimo_acesso is null or ultimo_acesso < now() - interval '1 hour');
    select jsonb_build_object(
        'usuario', jsonb_build_object('nome', v_user.nome, 'email', v_user.email),
        'polo', jsonb_build_object('nome', po.nome, 'codigo', po.codigo, 'cidade', po.cidade, 'uf', po.uf, 'meta_mensal', po.meta_mensal,
            'comissao_tipo', po.comissao_tipo, 'comissao_valor', po.comissao_valor, 'comissao_base', po.comissao_base, 'repasse_dias', po.repasse_dias,
            'pix_chave', po.pix_chave, 'banco', po.banco, 'agencia', po.agencia, 'conta', po.conta,
            'banner', po.site_capa_path, 'supervisor_nome', sup.nome, 'supervisor_email', sup.email,
            'supervisor_whatsapp', sup.whatsapp, 'supervisor_foto', sup.foto),
        'ofertas', coalesce((select jsonb_agg(jsonb_build_object('slug', o.slug, 'nome', o.nome, 'nivel', o.nivel, 'modalidade', o.modalidade,
                'semestre', o.semestre_letivo, 'valor_parcela', o.valor_parcela, 'parcelas', o.num_parcelas) order by o.nome)
            from mat_ofertas o where o.ativo and o.slug is not null), '[]'::jsonb),
        'materiais', coalesce((select jsonb_agg(to_jsonb(m) order by m.destaque desc, m.ordem, m.criado_em desc) from (
                select id, titulo, descricao, categoria, pasta, tipo, arquivo_path, nome_arquivo, mime, tamanho, miniatura_path, url, inicio, fim, destaque, ordem, criado_em
                from polo_materiais where ativo and (polo_id is null or polo_id = v_polo)
                and (inicio is null or inicio <= current_date) and (fim is null or fim >= current_date)) m), '[]'::jsonb),
        'vendas', coalesce((select jsonb_agg(jsonb_build_object('numero', x.numero, 'status', x.status, 'criado_em', x.criado_em, 'pago_em', x.pago_em,
                'aluno', split_part(trim(coalesce(x.aluno->>'nome','')), ' ', 1), 'curso', coalesce(x.condicoes->'oferta'->>'curso',''),
                'papel', case when x.polo_id = v_polo and coalesce(x.polo_estudo_id, v_polo) = v_polo then 'indicacao_e_estudo'
                              when x.polo_id = v_polo then 'indicacao' else 'estudo' end,
                'comissao', (select case when count(*) = 0 then null else jsonb_build_object('valor', sum(c.valor),
                        'status', case when bool_and(c.status = 'paga') then 'paga' when bool_or(c.status = 'a_conferir') then 'a_conferir' when bool_or(c.status = 'aprovada') then 'aprovada' else min(c.status) end,
                        'pago_em', max(c.pago_em)) end
                     from polo_comissoes c where c.matricula_id = x.id and c.polo_id = v_polo and c.status <> 'cancelada'))
                order by x.criado_em desc)
            from (select * from mat_matriculas where polo_id = v_polo or polo_estudo_id = v_polo order by criado_em desc limit 300) x), '[]'::jsonb),
        'resumo', jsonb_build_object(
            'a_conferir', coalesce((select sum(valor) from polo_comissoes where polo_id = v_polo and status = 'a_conferir'), 0),
            'aprovada', coalesce((select sum(valor) from polo_comissoes where polo_id = v_polo and status = 'aprovada'), 0),
            'paga', coalesce((select sum(valor) from polo_comissoes where polo_id = v_polo and status = 'paga'), 0))
    ) into r;
    return r;
end $$;
revoke all on function polo_meu_painel() from public, anon;
grant execute on function polo_meu_painel() to authenticated;
