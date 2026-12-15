-- Graduação em Direito no site novo (conteúdo de cursos.ficv.edu.br/graduacao-direito-presencial-a-ficv, 2026-12-15).
-- Idempotente. Duração (10 semestres) vem da matriz do sistema, não da página antiga: conferir.
INSERT INTO public.site_cursos (slug, nome, nivel, modalidade, resumo, descricao, duracao_meses, valor_parcela, texto_preco, inicio_texto, publico_alvo, diferenciais, matriz, professores, faq, imagem_url, course_id, seo_titulo, seo_descricao, destaque, ordem, status, programa_curso)
SELECT 'direito', 'Graduação em Direito', 'graduacao', 'presencial',
 'Bacharelado em Direito em João Pessoa, com a maior avaliação do MEC, bolsa de 60% durante todo o curso e prática jurídica desde o primeiro período. Início em fevereiro de 2027.',
 'A graduação em Direito é a chance de transformar o seu amor pela justiça em uma carreira gratificante.

O curso nasceu da articulação e da experiência de profissionais atuantes no campo jurídico, que identificaram o que é preciso para uma atuação assertiva e, a partir de pesquisa aprofundada, elaboraram uma proposta inovadora para a formação do profissional do Direito.

Você desenvolve habilidades analíticas e pensamento crítico para examinar casos, leis e precedentes de forma objetiva e decidir com fundamento, refletindo e transformando a realidade sócio-jurídica com base na Cosmovisão Cristã.

O estudante tem contato com professores, profissionais do Direito e colegas, além da fundamentação teórica, e participa de práticas jurídicas desde o primeiro período, visitas programadas a escritórios de advocacia, fóruns e tribunais, com encaminhamento para estágio na área.',
 60, 619.50,
 'Bolsa exclusiva para os primeiros inscritos: de R$ 1.548,75 por R$ 619,50 mensais (60% de desconto durante todo o curso). O valor mensal pode variar conforme a data da matrícula.',
 'Fevereiro/2027',
 'Pessoas que querem transformar o amor pela justiça em carreira, com formação sólida, prática desde o início e base na Cosmovisão Cristã.',
 '[{"titulo":"Nota máxima no MEC","texto":"Maior avaliação do MEC para o curso de Direito."},{"titulo":"Prática jurídica desde o 1º período","texto":"Atendimento de casos reais no Escritório de Práticas Jurídicas, acompanhado por professores."},{"titulo":"Estágio e visitas","texto":"Visitas programadas a escritórios de advocacia, fóruns e tribunais e encaminhamento para estágio."},{"titulo":"Bolsa de 60%","texto":"Desconto durante todo o curso para os primeiros inscritos."},{"titulo":"Estrutura","texto":"Salas com tecnologia, auditórios, centro de convenções, estúdio audiovisual, biblioteca atualizada, restaurantes e livraria."}]'::jsonb,
 '[]'::jsonb,
 COALESCE((SELECT array_agg(id ORDER BY nome) FROM public.site_professores WHERE nome IN ('Thiago de Medeiros Dutra','Elton Carvalho','Bruno Ribeiro Nascimento','Fabiana Josefa do Nascimento Sousa','Sérgio Augusto de Queiroz','Josemar Jeremias Bandeira de Souza')), '{}'::uuid[]),
 '[]'::jsonb,
 'site_cursos/direito-capa.webp', 4,
 'Graduação em Direito em João Pessoa | FICV',
 'Graduação em Direito em João Pessoa com nota máxima no MEC, prática jurídica desde o 1º período e 60% de desconto. Início em fevereiro/2027.',
 true, 12, 'publicado', 'bacharelado em direito'
WHERE NOT EXISTS (SELECT 1 FROM public.site_cursos WHERE slug = 'direito');
