-- Pagamento real pela Cielo (SOP para cartão, Pix e boleto pela API E-commerce). Tudo DESLIGADO por padrão.
alter table mat_config
  add column if not exists cielo_ativo boolean not null default false,
  add column if not exists cielo_ambiente text not null default 'sandbox' check (cielo_ambiente in ('sandbox','producao'));

alter table mat_pagamentos
  add column if not exists provedor text not null default 'simulado',
  add column if not exists provedor_id text,
  add column if not exists provedor_ref text,
  add column if not exists empresa text,
  add column if not exists ambiente text;

create unique index if not exists mat_pagamentos_provedor_id_uq on mat_pagamentos (provedor, provedor_id) where provedor_id is not null;

-- status extras (estorno) sem quebrar o check existente
do $$
declare c text;
begin
  select conname into c from pg_constraint where conrelid = 'mat_pagamentos'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%pendente%recusado%';
  if c is not null then execute format('alter table mat_pagamentos drop constraint %I', c); end if;
  alter table mat_pagamentos add constraint mat_pagamentos_status_check check (status in ('pendente','pago','recusado','cancelado','estornado'));
end $$;

create table if not exists cielo_eventos (
  id bigserial primary key,
  recebido_em timestamptz not null default now(),
  payment_id text,
  tipo_mudanca int,
  payload jsonb,
  consultado jsonb,
  resultado text
);
create index if not exists cielo_eventos_payment_idx on cielo_eventos (payment_id);
alter table cielo_eventos enable row level security;
drop policy if exists cielo_eventos_admin on cielo_eventos;
create policy cielo_eventos_admin on cielo_eventos for select using (is_admin());
