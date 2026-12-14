-- Vídeos e apresentações pedem mais que 30 MB.
update storage.buckets set file_size_limit = 104857600 where id = 'polo-materiais';
