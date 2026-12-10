-- Desconto de pontualidade do plano (ac_programa_planos.dados.pontualidade_pct) vai para a oferta de matrícula.
-- Plano sem o valor não mexe no que a oferta já tem.
drop function if exists public.ac_plano_valores(bigint);
create function public.ac_plano_valores(p_id bigint)
returns table(valor_total numeric, num_parcelas int, valor_parcela numeric, dia_vencimento int, valor_matricula numeric, pontualidade_pct numeric)
language sql stable set search_path = public as $$
  select case when n > 0 and v is not null then round(n * v - coalesce(ab, 0), 2) end,
         n::int, v, case when di is not null then least(28, extract(day from di)::int) end,
         case when mn > 0 and mv is not null then round(mn * mv - coalesce(mab, 0), 2) end, pt
  from (
    select nullif(dados->'mensalidade'->>'n_parcelas', '')::numeric as n,
           nullif(dados->'mensalidade'->>'valor', '')::numeric as v,
           nullif(dados->'mensalidade'->>'abatimento', '')::numeric as ab,
           nullif(dados->'mensalidade'->>'data_inicial', '')::date as di,
           nullif(dados->'matricula'->>'n_parcelas', '')::numeric as mn,
           nullif(dados->'matricula'->>'valor', '')::numeric as mv,
           nullif(dados->'matricula'->>'abatimento', '')::numeric as mab,
           nullif(dados->>'pontualidade_pct', '')::numeric as pt
    from public.ac_programa_planos where id = p_id
  ) s
$$;

create or replace function public.mat_ofertas_do_plano() returns trigger
language plpgsql set search_path = public as $$
declare v record;
begin
  if NEW.plano_id is not null and (TG_OP = 'INSERT' or NEW.plano_id is distinct from OLD.plano_id) then
    select * into v from public.ac_plano_valores(NEW.plano_id);
    NEW.valor_total := coalesce(v.valor_total, NEW.valor_total);
    NEW.num_parcelas := coalesce(v.num_parcelas, NEW.num_parcelas);
    NEW.valor_parcela := coalesce(v.valor_parcela, NEW.valor_parcela);
    NEW.dia_vencimento := coalesce(v.dia_vencimento, NEW.dia_vencimento);
    NEW.valor_matricula := v.valor_matricula;
    NEW.desconto_pontualidade_pct := coalesce(v.pontualidade_pct, NEW.desconto_pontualidade_pct);
  end if;
  return NEW;
end $$;

create or replace function public.plano_atualiza_ofertas() returns trigger
language plpgsql set search_path = public as $$
begin
  update public.mat_ofertas o set
    valor_total = coalesce(v.valor_total, o.valor_total), num_parcelas = coalesce(v.num_parcelas, o.num_parcelas),
    valor_parcela = coalesce(v.valor_parcela, o.valor_parcela), dia_vencimento = coalesce(v.dia_vencimento, o.dia_vencimento),
    valor_matricula = v.valor_matricula, desconto_pontualidade_pct = coalesce(v.pontualidade_pct, o.desconto_pontualidade_pct),
    atualizado_em = now()
  from public.ac_plano_valores(NEW.id) v where o.plano_id = NEW.id;
  return NEW;
end $$;

update public.mat_ofertas o set desconto_pontualidade_pct = coalesce((select v.pontualidade_pct from public.ac_plano_valores(o.plano_id) v), o.desconto_pontualidade_pct)
where o.plano_id is not null;
