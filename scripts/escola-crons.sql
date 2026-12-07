-- Crons da Escola (no CVA antigo eram 4). NÃO fazem parte das migrations: dependem de pg_cron,
-- que só existe depois que o TI/nós ativarmos na AWS. Rodar UMA vez no ambiente, depois que o
-- CVA antigo (projeto dnzhcckumvpjhaajmutt) estiver com os crons dele pausados.
-- Chamam as funções por public.cron_call() (header x-cron-key), igual aos crons da Faculdade.
select cron.schedule('escola-sponte-sync-15min', '*/15 * * * *',
  $$select public.cron_call('escola-sponte-sync', '{"mode":"full"}')$$);
select cron.schedule('escola-sponte-sync-matriculas-diario', '0 3 * * *',
  $$select public.cron_call('escola-sponte-sync', '{"mode":"matriculas","start_date":"2026-01-01"}')$$);
select cron.schedule('escola-sponte-sync-parcelas-vencimento-diario', '30 3 * * *',
  $$select public.cron_call('escola-sponte-sync', ('{"mode":"parcelas","by":"vencimento","start_date":"' || to_char(date_trunc('year', now()), 'YYYY-MM-DD') || '","end_date":"' || to_char(date_trunc('year', now()) + interval '2 years' - interval '1 day', 'YYYY-MM-DD') || '"}'))$$);
select cron.schedule('escola-conversas-prazos', '* * * * *', $$select escola.conversas_processar_prazos()$$);
