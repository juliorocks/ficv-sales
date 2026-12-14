-- financeiro_saidas passa a trazer também os recebíveis próprios (DRE, fluxo e conciliação).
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
         where x.situacao = 'Paga' and x.data_pagamento between p_inicio and p_fim group by 1, 2, 3) c), '[]'::jsonb),
    -- recebíveis próprios
    'receber_dre', coalesce((select jsonb_agg(jsonb_build_object('empresa', empresa, 'mes', mes, 'grupo', grupo, 'valor', val) order by mes, grupo) from (
        select r.empresa, to_char(date_trunc('month', coalesce(x.competencia, r.data_competencia, x.vencimento)), 'YYYY-MM') as mes,
               coalesce(c.grupo, 'Outras receitas') as grupo, sum(x.valor * (1 - r.bolsa_pct / 100)) as val
          from fin_receber_parcelas x join fin_receber r on r.id = x.receber_id left join fin_categorias c on c.id = r.categoria_id
         where x.situacao <> 'Cancelada' and coalesce(x.competencia, r.data_competencia, x.vencimento) between p_inicio and p_fim
         group by 1, 2, 3) d), '[]'::jsonb),
    'receber_semanas', coalesce((select jsonb_agg(jsonb_build_object('empresa', empresa, 'semana', sem, 'valor', val) order by sem) from (
        select r.empresa, to_char(date_trunc('week', greatest(x.vencimento, current_date)), 'YYYY-MM-DD') as sem, sum(x.valor * (1 - r.bolsa_pct / 100)) as val
          from fin_receber_parcelas x join fin_receber r on r.id = x.receber_id
         where x.situacao = 'Pendente' and x.vencimento < current_date + 84 group by 1, 2) s), '[]'::jsonb),
    'receber_dia_conta', coalesce((select jsonb_agg(jsonb_build_object('empresa', empresa, 'dia', dia, 'conta', conta, 'valor', val) order by dia desc) from (
        select r.empresa, x.data_pagamento as dia, coalesce(cb.nome, 'Sem conta informada') as conta, sum(coalesce(x.valor_pago, x.valor)) as val
          from fin_receber_parcelas x join fin_receber r on r.id = x.receber_id left join fin_contas_bancarias cb on cb.id = coalesce(x.conta_id, r.conta_id)
         where x.situacao = 'Quitada' and x.data_pagamento between p_inicio and p_fim group by 1, 2, 3) c), '[]'::jsonb)
  ) into v;
  return v;
end $$;
