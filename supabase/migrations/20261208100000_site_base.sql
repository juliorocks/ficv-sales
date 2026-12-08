-- Site institucional (ficv.edu.br novo): conteúdo gerido pelo painel "Site" do SalesPulse.
-- O site público é estático e gerado a partir destas tabelas (lido com a service role no build);
-- por isso aqui só a equipe lê e só admin escreve. Nada de segredo nestas tabelas.

CREATE TABLE IF NOT EXISTS public.site_config (
    id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    nome text NOT NULL DEFAULT 'Faculdade Internacional Cidade Viva',
    dominio text NOT NULL DEFAULT 'https://ficv.edu.br',
    descricao text,
    logo_url text,
    og_imagem_url text,
    telefone text,
    whatsapp text,
    email text,
    endereco jsonb NOT NULL DEFAULT '{}'::jsonb,       -- {rua, numero, bairro, cidade, uf, cep}
    redes jsonb NOT NULL DEFAULT '{}'::jsonb,          -- {instagram, facebook, youtube, ...}
    menu jsonb NOT NULL DEFAULT '[]'::jsonb,           -- [{rotulo, url, filhos:[{rotulo,url}]}]
    rodape jsonb NOT NULL DEFAULT '{}'::jsonb,         -- {colunas:[{titulo, links:[]}], texto_legal}
    ids_marketing jsonb NOT NULL DEFAULT '{}'::jsonb,  -- {gtm, ga4, meta_pixel, google_ads}: só identificadores públicos
    emec_url text,
    atualizado_em timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.site_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.site_professores (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nome text NOT NULL,
    titulacao text,            -- Dr., Dra., Ms., Esp.
    mini_bio text,
    foto_url text,
    ordem integer NOT NULL DEFAULT 0,
    ativo boolean NOT NULL DEFAULT true,
    criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_cursos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    nome text NOT NULL,
    nivel text NOT NULL DEFAULT 'pos' CHECK (nivel IN ('graduacao', 'pos', 'livre', 'extensao')),
    modalidade text NOT NULL DEFAULT 'ead' CHECK (modalidade IN ('presencial', 'ead', 'hibrido')),
    resumo text,                         -- 1-2 frases (cartão, descrição SEO)
    descricao text,                      -- texto longo (markdown simples)
    duracao_meses integer,
    carga_horaria integer,
    num_disciplinas integer,
    num_parcelas integer,
    valor_parcela numeric(10, 2),
    valor_total numeric(10, 2),
    texto_preco text,                    -- ex.: "bolsa exclusiva para os primeiros inscritos"
    coordenacao text,
    inicio_texto text,                   -- ex.: "Fevereiro/2027"
    publico_alvo text,
    diferenciais jsonb NOT NULL DEFAULT '[]'::jsonb,   -- [{titulo, texto}]
    matriz jsonb NOT NULL DEFAULT '[]'::jsonb,         -- [{eixo, disciplinas:[texto]}]
    professores uuid[] NOT NULL DEFAULT '{}',          -- site_professores.id, na ordem de exibição
    faq jsonb NOT NULL DEFAULT '[]'::jsonb,            -- [{pergunta, resposta}] (também vira FAQPage no SEO)
    imagem_url text,                     -- capa/cartão
    video_url text,
    mat_oferta_slug text,                -- liga ao checkout /matricula/:slug (mat_ofertas.slug)
    course_id integer,                   -- courses.id do Kanban: o lead do formulário já nasce com o curso
    seo_titulo text,
    seo_descricao text,
    destaque boolean NOT NULL DEFAULT false,
    ordem integer NOT NULL DEFAULT 0,
    status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'publicado')),
    publicado_em timestamptz,
    criado_em timestamptz NOT NULL DEFAULT now(),
    atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS site_cursos_lista_idx ON public.site_cursos (status, nivel, ordem);

CREATE TABLE IF NOT EXISTS public.site_paginas (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$' OR slug = ''),  -- '' = home
    titulo text NOT NULL,
    blocos jsonb NOT NULL DEFAULT '[]'::jsonb,   -- [{tipo, dados}] (hero, texto, cartoes, cursos, formulario, video, faq, galeria...)
    seo_titulo text,
    seo_descricao text,
    imagem_og_url text,
    no_menu boolean NOT NULL DEFAULT false,
    status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'publicado')),
    publicado_em timestamptz,
    criado_em timestamptz NOT NULL DEFAULT now(),
    atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_noticias (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    titulo text NOT NULL,
    categoria text NOT NULL DEFAULT 'novidades',  -- novidades, seminarios, congressos, podcast
    resumo text,
    corpo text,
    imagem_url text,
    seo_titulo text,
    seo_descricao text,
    status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'publicado')),
    publicado_em timestamptz,
    criado_em timestamptz NOT NULL DEFAULT now(),
    atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS site_noticias_lista_idx ON public.site_noticias (status, publicado_em DESC);

CREATE TABLE IF NOT EXISTS public.site_banners (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    titulo text NOT NULL,                -- também é o texto alternativo da imagem
    posicao text NOT NULL DEFAULT 'home' CHECK (posicao IN ('home', 'cursos', 'noticias')),
    imagem_desktop text,
    imagem_mobile text,
    link_url text CHECK (link_url IS NULL OR link_url ~ '^(https://|/)'),
    ordem integer NOT NULL DEFAULT 0,
    ativo boolean NOT NULL DEFAULT true,
    inicio_em timestamptz,
    fim_em timestamptz,
    criado_em timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT site_banners_tem_imagem CHECK (imagem_desktop IS NOT NULL OR imagem_mobile IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.site_popups (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nome text NOT NULL,                  -- só para a equipe
    tipo text NOT NULL DEFAULT 'modal' CHECK (tipo IN ('modal', 'barra', 'canto')),
    titulo text,
    texto text,
    imagem_url text,
    botao_texto text,
    botao_url text CHECK (botao_url IS NULL OR botao_url ~ '^(https://|/|#)'),
    formulario_id integer,                  -- marketing_forms.id: o popup abre o formulário
    gatilho text NOT NULL DEFAULT 'tempo' CHECK (gatilho IN ('tempo', 'rolagem', 'saida')),
    atraso_seg integer NOT NULL DEFAULT 8,
    paginas text[] NOT NULL DEFAULT '{}',   -- vazio = todas; prefixos de caminho (ex.: '/cursos/')
    frequencia_dias integer NOT NULL DEFAULT 3,  -- depois de fechado, só reaparece após N dias
    ativo boolean NOT NULL DEFAULT false,
    inicio_em timestamptz,
    fim_em timestamptz,
    criado_em timestamptz NOT NULL DEFAULT now()
);

-- Cada tabela: equipe lê, admin escreve. Escrita só publica no próximo "Publicar site".
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['site_config', 'site_professores', 'site_cursos', 'site_paginas', 'site_noticias', 'site_banners', 'site_popups'] LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.is_staff())', t || '_ler', t);
        EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())', t || '_admin', t);
    END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.site_toca_atualizado() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    NEW.atualizado_em := now();
    IF TG_TABLE_NAME <> 'site_config' AND NEW.status = 'publicado' AND NEW.publicado_em IS NULL THEN NEW.publicado_em := now(); END IF;
    RETURN NEW;
END $$;
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['site_config', 'site_cursos', 'site_paginas', 'site_noticias'] LOOP
        EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.site_toca_atualizado()', t || '_toca', t);
    END LOOP;
END $$;

-- Mídias do site: bucket público; escrita só admin
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('site', 'site', true, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
ON CONFLICT (id) DO NOTHING;
CREATE POLICY site_obj_insert ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'site' AND public.is_admin());
CREATE POLICY site_obj_update ON storage.objects FOR UPDATE TO authenticated
    USING (bucket_id = 'site' AND public.is_admin()) WITH CHECK (bucket_id = 'site' AND public.is_admin());
CREATE POLICY site_obj_delete ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'site' AND public.is_admin());
