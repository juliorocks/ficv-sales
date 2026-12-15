-- Processo seletivo (ENEM ou redação) vale só para graduação; pós não exige.
update public.mat_ofertas set exige_ingresso = false where nivel = 'pos' and exige_ingresso;
alter table public.mat_ofertas drop constraint if exists mat_ofertas_ingresso_so_graduacao;
alter table public.mat_ofertas add constraint mat_ofertas_ingresso_so_graduacao check (not exige_ingresso or nivel = 'graduacao');
