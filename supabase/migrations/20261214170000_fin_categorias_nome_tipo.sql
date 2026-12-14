-- Mesmo nome pode existir como despesa e como receita (ex.: "Mensalidade", "Material Didático").
alter table public.fin_categorias drop constraint if exists fin_categorias_nome_key;
alter table public.fin_categorias drop constraint if exists fin_categorias_nome_tipo_uq;
alter table public.fin_categorias add constraint fin_categorias_nome_tipo_uq unique (nome, tipo);
insert into public.fin_categorias (nome, grupo, tipo) values ('Mensalidade','Mensalidades','receita'),('Material Didático','Outras receitas','receita') on conflict (nome, tipo) do nothing;
