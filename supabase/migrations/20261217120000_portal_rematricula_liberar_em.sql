-- Rematrícula: liberação para todos a partir de um horário (cartão e popup). Antes dele só os RAs de teste.
alter table public.portal_rematricula add column if not exists liberar_em timestamptz;
update public.portal_rematricula set liberar_em = '2026-12-18 12:00:00-03', somente_teste = false where id = 1;
