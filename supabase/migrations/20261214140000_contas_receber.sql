-- Contas a Receber: lista unificada das parcelas da Faculdade (sponte_parcelas) e da Escola (escola_sponte_parcelas).
-- Juros/Multa como no Sponte: multa 2% + 0,033% ao dia sobre parcela pendente vencida.
create or replace function public.fin_receber_lista(
  p_empresa text default null, p_situacao text default 'pendentes', p_inicio date default null, p_fim date default null,
  p_q text default null, p_forma text default null, p_categoria text default null, p_limit int default 500, p_offset int default 0)
returns table(empresa text, id uuid, conta_receber_id bigint, numero_parcela text, aluno_id int, sacado text, vencimento date, valor numeric,
  categoria text, situacao text, data_pagamento date, valor_pago numeric, juros_multa numeric, forma text, bolsa text, conta text,
  total bigint, soma_valor numeric, soma_juros numeric)
language plpgsql stable security definer set search_path = public, extensions as $$
declare q text := nullif(btrim(coalesce(p_q, '')), '');
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  return query
  with u as (
    select 'faculdade'::text as emp, s.* from sponte_parcelas s where p_empresa is null or p_empresa = 'faculdade'
    union all
    select 'escola'::text, e.* from escola_sponte_parcelas e where p_empresa is null or p_empresa = 'escola'
  ), f as (
    select u.emp, u.id, u.conta_receber_id, u.numero_parcela, u.aluno_id, u.sacado, u.vencimento, u.valor_parcela as valor, u.categoria,
           case when u.situacao_parcela = 'Quitada' then 'Quitada' when u.situacao_parcela ilike 'cancel%' or u.situacao_parcela ilike 'renegoc%' then 'Cancelada'
                when u.vencimento < current_date then 'Vencida' else 'Pendente' end as sit,
           u.data_pagamento, u.valor_pago, u.forma_cobranca, u.bolsa_associada, u.conta_creditar
      from u
     where (p_inicio is null or u.vencimento >= p_inicio) and (p_fim is null or u.vencimento <= p_fim)
       and (p_forma is null or u.forma_cobranca = p_forma) and (p_categoria is null or u.categoria = p_categoria)
       and (q is null or unaccent(lower(coalesce(u.sacado, ''))) like '%' || unaccent(lower(q)) || '%')
       and case coalesce(p_situacao, 'pendentes')
             when 'pendentes' then u.situacao_parcela = 'Pendente'
             when 'vencidas' then u.situacao_parcela = 'Pendente' and u.vencimento < current_date
             when 'quitadas' then u.situacao_parcela = 'Quitada'
             when 'canceladas' then u.situacao_parcela ilike 'cancel%' or u.situacao_parcela ilike 'renegoc%'
             else true end
  ), g as (
    select f.*, case when f.sit = 'Vencida' then round(f.valor * (0.02 + 0.00033 * (current_date - f.vencimento)), 2) else 0 end as jm from f
  )
  select g.emp, g.id, g.conta_receber_id, g.numero_parcela, g.aluno_id, g.sacado, g.vencimento, g.valor, g.categoria, g.sit, g.data_pagamento, g.valor_pago,
         g.jm, g.forma_cobranca, g.bolsa_associada, g.conta_creditar,
         count(*) over (), sum(g.valor) over (), sum(g.jm) over ()
    from g order by g.vencimento, g.sacado
   limit least(greatest(p_limit, 1), 2000) offset greatest(p_offset, 0);
end $$;
revoke all on function public.fin_receber_lista(text, text, date, date, text, text, text, int, int) from public, anon;
grant execute on function public.fin_receber_lista(text, text, date, date, text, text, text, int, int) to authenticated;

-- Detalhe de uma conta a receber: parcelas do mesmo plano e contato do aluno (Faculdade).
create or replace function public.fin_receber_detalhe(p_empresa text, p_conta_receber_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare v jsonb; v_aluno int;
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  if p_empresa = 'escola' then
    select jsonb_build_object('parcelas', coalesce(jsonb_agg(to_jsonb(x) order by x.vencimento, x.numero_parcela), '[]'::jsonb)) into v
      from (select numero_parcela, vencimento, valor_parcela, situacao_parcela, data_pagamento, valor_pago, forma_cobranca, categoria, sacado, aluno_id, conta_creditar, bolsa_associada
              from escola_sponte_parcelas where conta_receber_id = p_conta_receber_id) x;
  else
    select jsonb_build_object('parcelas', coalesce(jsonb_agg(to_jsonb(x) order by x.vencimento, x.numero_parcela), '[]'::jsonb)) into v
      from (select numero_parcela, vencimento, valor_parcela, situacao_parcela, data_pagamento, valor_pago, forma_cobranca, categoria, sacado, aluno_id, conta_creditar, bolsa_associada
              from sponte_parcelas where conta_receber_id = p_conta_receber_id) x;
    select (x->>'aluno_id')::int into v_aluno from jsonb_array_elements(v->'parcelas') x where x->>'aluno_id' is not null limit 1;
    if v_aluno is not null then
      v := v || jsonb_build_object('aluno', (select jsonb_build_object('aluno_id', a.aluno_id, 'nome', a.nome, 'email', a.email, 'celular', a.celular, 'cpf', a.cpf) from ac_alunos a where a.aluno_id = v_aluno));
    end if;
  end if;
  return v;
end $$;
revoke all on function public.fin_receber_detalhe(text, bigint) from public, anon;
grant execute on function public.fin_receber_detalhe(text, bigint) to authenticated;
