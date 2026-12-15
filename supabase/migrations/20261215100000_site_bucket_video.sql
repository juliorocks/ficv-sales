update storage.buckets
   set file_size_limit = 52428800,
       allowed_mime_types = array['image/png','image/jpeg','image/webp','image/svg+xml','video/mp4','video/webm']
 where id = 'site';
