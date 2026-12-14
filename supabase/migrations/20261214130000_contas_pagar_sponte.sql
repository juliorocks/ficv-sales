-- Liga o Contas a Pagar próprio ao Contas a Pagar do Sponte (carga por GetParcelasPagar, idempotente).
alter table public.fin_pagar add column if not exists sponte_conta_id integer;
alter table public.fin_pagar drop constraint if exists fin_pagar_sponte_uq;
alter table public.fin_pagar add constraint fin_pagar_sponte_uq unique (empresa, sponte_conta_id);
