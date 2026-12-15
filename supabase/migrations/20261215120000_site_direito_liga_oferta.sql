-- Liga a página do Direito no site à oferta DIREITO - 2027.1 - P1 (slug da oferta; ela segue INATIVA até a equipe conferir valores).
UPDATE public.mat_ofertas SET slug = 'direito-2027-1'
 WHERE id = 'c71a1729-ce52-4b21-87ef-847f15c43d8e' AND slug IS NULL;
UPDATE public.site_cursos SET mat_oferta_slug = 'direito-2027-1'
 WHERE slug = 'direito' AND mat_oferta_slug IS NULL;
