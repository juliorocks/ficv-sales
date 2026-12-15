-- Hero da home editável no painel do Site (vídeo de fundo e textos)
alter table public.site_config
  add column if not exists hero_video_url text,
  add column if not exists hero_video_poster_url text,
  add column if not exists hero_sobre text,
  add column if not exists hero_titulo text,
  add column if not exists hero_texto text;
