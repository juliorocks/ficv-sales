-- Oferta de matrícula ligada ao plano financeiro do curso (Acadêmico > Cursos > Financeiro).
-- Valor total, nº de parcelas, valor da parcela e dia do vencimento vêm da mensalidade do plano e
-- acompanham o plano quando ele muda. Matrículas já feitas guardam os valores congelados (condicoes).
alter table public.mat_ofertas add column if not exists plano_id bigint references public.ac_programa_planos(id) on delete set null;
create index if not exists mat_ofertas_plano_idx on public.mat_ofertas (plano_id);

create or replace function public.ac_plano_valores(p_id bigint)
returns table(valor_total numeric, num_parcelas int, valor_parcela numeric, dia_vencimento int)
language sql stable set search_path = public as $$
  select case when n > 0 and v is not null then round(n * v - coalesce(ab, 0), 2) end,
         n::int, v, case when di is not null then least(28, extract(day from di)::int) end
  from (
    select nullif(dados->'mensalidade'->>'n_parcelas', '')::numeric as n,
           nullif(dados->'mensalidade'->>'valor', '')::numeric as v,
           nullif(dados->'mensalidade'->>'abatimento', '')::numeric as ab,
           nullif(dados->'mensalidade'->>'data_inicial', '')::date as di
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
  end if;
  return NEW;
end $$;
drop trigger if exists trg_mat_ofertas_do_plano on public.mat_ofertas;
create trigger trg_mat_ofertas_do_plano before insert or update on public.mat_ofertas for each row execute function public.mat_ofertas_do_plano();

create or replace function public.plano_atualiza_ofertas() returns trigger
language plpgsql set search_path = public as $$
begin
  update public.mat_ofertas o set
    valor_total = coalesce(v.valor_total, o.valor_total), num_parcelas = coalesce(v.num_parcelas, o.num_parcelas),
    valor_parcela = coalesce(v.valor_parcela, o.valor_parcela), dia_vencimento = coalesce(v.dia_vencimento, o.dia_vencimento),
    atualizado_em = now()
  from public.ac_plano_valores(NEW.id) v where o.plano_id = NEW.id;
  return NEW;
end $$;
drop trigger if exists trg_plano_atualiza_ofertas on public.ac_programa_planos;
create trigger trg_plano_atualiza_ofertas after update of dados on public.ac_programa_planos for each row execute function public.plano_atualiza_ofertas();
