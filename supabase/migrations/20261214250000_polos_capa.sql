-- Foto de capa (fundo do cabeçalho) da página pública de cada polo; arquivo no bucket polo-materiais.
alter table polos add column if not exists site_capa_path text;
