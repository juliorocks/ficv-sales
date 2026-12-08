-- Site novo: liga cada curso do site ao curso do Kanban (o formulário "<curso> - Site" do Marketing já cria o lead com o curso),
-- cria o formulário geral de contato e traz as páginas institucionais do site antigo (texto revisado só em erros de digitação).
-- Idempotente: não sobrescreve edição da equipe.

UPDATE public.site_cursos s SET course_id = c.id
FROM (VALUES
    ('psicoteologia', 'Psicoteologia'), ('missiologia-urbana', 'Missiologia Urbana'), ('lideranca-crista', 'Liderança Cristã'),
    ('educacao-crista-classica', 'Educação Cristã Clássica'), ('teologia-biblica-novo-testamento', 'Teologia Bíblica e Exegética do Novo Testamento'),
    ('teologia-sistematica', 'Teologia Sistemática'), ('formacao-politica', 'Formação Política'), ('gestao-escolar', 'Gestão Escolar'),
    ('historia-do-cristianismo', 'História do Cristianismo'), ('psicopedagogia', 'Psicopedagogia'), ('psicologia', 'Psicologia'), ('teologia-ead', 'Teologia EAD')
) AS m(slug, curso) JOIN public.courses c ON c.name = m.curso
WHERE s.slug = m.slug AND s.course_id IS NULL;

INSERT INTO public.marketing_forms (slug, name, source_id, fields, post_submit)
SELECT 'site-contato', 'Site - Contato geral', ls.id,
  '[{"id":"nome","type":"text","label":"Nome","required":true,"role":"name"},
    {"id":"whatsapp","type":"phone","label":"WhatsApp","required":true,"role":"whatsapp"},
    {"id":"email","type":"email","label":"E-mail","required":false,"role":"email"},
    {"id":"mensagem","type":"text","label":"Como podemos ajudar?","required":false}]'::jsonb,
  '{"type":"message","message":"Recebemos sua mensagem! Em breve entraremos em contato pelo WhatsApp."}'::jsonb
FROM public.lead_sources ls WHERE ls.name = 'Formulário Próprio (Site)'
  AND NOT EXISTS (SELECT 1 FROM public.marketing_forms WHERE slug = 'site-contato')
LIMIT 1;

UPDATE public.site_config SET
    telefone = COALESCE(telefone, '(83) 3246-7471'),
    endereco = CASE WHEN endereco = '{}'::jsonb THEN '{"rua":"R. Profa. Luzia Simões Bartolini","numero":"50","bairro":"Aeroclube","cidade":"João Pessoa","uf":"PB","cep":"58036-630"}'::jsonb ELSE endereco END,
    emec_url = COALESCE(emec_url, 'https://emec.mec.gov.br/emec/consulta-cadastro/detalhamento/d96957f455f6405d14c6542552b0f6eb/MjEyMjQ='),
    descricao = COALESCE(descricao, 'Faculdade Internacional Cidade Viva: graduação em Teologia, Direito e Psicologia, pós-graduação e cursos livres, com cosmovisão cristã e excelência acadêmica.')
WHERE id = 1;

INSERT INTO public.site_paginas (slug, titulo, blocos, seo_titulo, seo_descricao, no_menu, status) VALUES
('quem-somos', 'Quem somos',
 $j$[{"tipo":"titulo","titulo":"Quem somos","texto":"A Faculdade Internacional Cidade Viva nasceu em 2018 a partir do sonho de formar líderes que transformarão o mundo."},
 {"tipo":"texto","titulo":"Nossa história","texto":"A Fundação Cidade Viva, mantenedora da Faculdade Internacional Cidade Viva, foi instituída oficialmente em 2008, depois de muitas conquistas e ações nas áreas social e religiosa. Hoje é reconhecida como instituição de utilidade pública municipal, estadual e federal e atua em sete eixos: apoio à família, geração de emprego e renda, ética, direito e cidadania, educação, esportes e cultura, saúde, meio ambiente e promoção dos valores cristãos.\n\nEm 2010, foi fundada a Escola Internacional Cidade Viva, voltada à promoção de uma educação de alto nível, cuja missão é educar líderes que transformarão o mundo. Firmada sobre os pilares do bilinguismo, tempo integral, educação nutricional e formação cristã, a Escola já se tornou referência nacional.\n\nO ingresso no Ensino Superior se deu com o credenciamento, em 2018, da Faculdade Internacional Cidade Viva e da autorização do curso presencial de Teologia. Hoje, a FICV conta com cursos e especializações presenciais e a distância, além de polos espalhados por todo o Brasil. Em 2021, a Faculdade deu mais um passo importante, com a aprovação pelo MEC do Bacharelado em Direito."},
 {"tipo":"texto","titulo":"Missão","texto":"Formar com cosmovisão cristã e excelência acadêmica líderes que transformam o mundo."},
 {"tipo":"texto","titulo":"Visão","texto":"Ser, até 2027, um Centro Universitário de referência nacional e internacional em cosmovisão cristã, excelência acadêmica, empregabilidade e formação de cidadãos que transformam o mundo."},
 {"tipo":"destaques","titulo":"Nossos pilares","texto":"Excelência acadêmica|Professores mestres e doutores compõem o corpo docente das graduações e pós-graduações.\nInternacionalização|Além de professores internacionais convidados, a FICV promove pontes com instituições estrangeiras por meio da Fundação Cidade Viva.\nCosmovisão bíblica|Uma visão integral da teologia como base essencial para enxergar todas as coisas.\nEmpregabilidade|Preparamos nossos alunos para o futuro, aliando conhecimento acadêmico e experiências práticas, para que se tornem líderes relevantes em sua atuação profissional."}]$j$::jsonb,
 'Quem somos | Faculdade Internacional Cidade Viva', 'Conheça a história, a missão, a visão e os pilares da Faculdade Internacional Cidade Viva (FICV), em João Pessoa.', true, 'publicado'),
('npj', 'Núcleo de Prática Jurídica',
 $j$[{"tipo":"titulo","titulo":"Núcleo de Prática Jurídica","texto":"Assessoria jurídica gratuita prestada pelos alunos de Direito da FICV, com orientação de professores."},
 {"tipo":"texto","titulo":"O que é o NPJ","texto":"As áreas de atuação do Núcleo de Prática Jurídica (NPJ) da graduação em Direito da FICV compõem o currículo obrigatório e são oferecidas a partir do terceiro período do curso.\n\nO objetivo é aproximar o estudante da realidade fora da faculdade, em contato com as vivências do ambiente jurídico, por meio de tarefas que mostram de forma realista o que ele encontrará no mercado de trabalho. Ele aperfeiçoa habilidades práticas como aconselhamento técnico, organização de projetos, elaboração de documentos corporativos e jurídicos e atendimento ao público, sempre com ética.\n\nAs atividades estimulam a capacidade de identificar e mediar litígios e de solucionar problemas, individualmente ou em grupo, por meio da assessoria jurídica gratuita."},
 {"tipo":"texto","titulo":"Áreas de atuação","texto":"Auxílio na interpretação de documentos judiciais ou com termos jurídicos, como processos, intimações e citações.\nElaboração de documentos legais extrajudiciais, como procuração e notificação.\nAuxílio na verificação da situação de pessoas e empresas (due diligence).\nConsultoria em Direito Civil, especialmente direito de família (pensão alimentícia e guarda), com apoio de mediação.\nConsultoria e apoio processual em Direito do Consumidor.\nConsultoria e apoio extrajudicial em Direito Digital, especialmente perfis em redes sociais.\nConsultoria e apoio processual em Direito Empresarial, especialmente propriedade intelectual (marca, patente, software e direitos autorais).\nConsultoria em Proteção de Dados (LGPD) para pessoas jurídicas e físicas.\nConsultoria e apoio extrajudicial em Direitos Humanos, especialmente políticas migratórias (refugiados, migrantes em vulnerabilidade e apátridas)."},
 {"tipo":"texto","titulo":"Requisitos para atendimento","texto":"Pessoa física: não ter rendimentos superiores a 2 salários mínimos mensais.\nPessoa jurídica: faturamento de até R$ 90 mil nos últimos 12 meses.\nEstrangeiro: informar nacionalidade e situação migratória ou de vulnerabilidade social."},
 {"tipo":"texto","titulo":"Como solicitar","texto":"Solicite agendamento presencial ou remoto pelo WhatsApp +55 83 98190-5398 ou pelo e-mail npj@ficv.edu.br.\n\nEndereço: Rua Luzia Simões Bartolini, nº 50, Aeroclube, João Pessoa/PB (1º andar)."}]$j$::jsonb,
 'Núcleo de Prática Jurídica (NPJ) | FICV', 'Assessoria jurídica gratuita do Núcleo de Prática Jurídica da graduação em Direito da FICV, em João Pessoa. Veja áreas de atuação e requisitos.', true, 'publicado'),
('contato', 'Fale conosco',
 $j$[{"tipo":"titulo","titulo":"Fale conosco","texto":"Envie uma mensagem ou fale com a gente pelos canais de atendimento."},
 {"tipo":"formulario","titulo":"Envie sua mensagem","texto":"site-contato"}]$j$::jsonb,
 'Fale conosco | Faculdade Internacional Cidade Viva', 'Entre em contato com a Faculdade Internacional Cidade Viva em João Pessoa: telefone, endereço e formulário.', true, 'publicado'),
('politica-de-privacidade', 'Política de Privacidade',
 $j$[{"tipo":"titulo","titulo":"Política de Privacidade","texto":"Como tratamos os dados pessoais coletados neste site."},
 {"tipo":"texto","titulo":"Quem somos e o que coletamos","texto":"O site da Faculdade Internacional Cidade Viva é de propriedade da Fundação Cidade Viva, controladora dos seus dados pessoais. Esta Política de Privacidade determina como processamos as informações coletadas pelo site e explica por que precisamos coletar dados pessoais. Leia-a antes de usar o site.\n\nQuando você visita o site, coletamos automaticamente certas informações sobre o seu dispositivo, como navegador, endereço IP, fuso horário e alguns cookies instalados, além das páginas que você visualiza, dos sites ou termos de busca que levaram você até nós e de como interage com o site. Chamamos isso de \"informações sobre o dispositivo\". Também podemos coletar dados pessoais que você fornecer, como nome, sobrenome, endereço e e-mail, ao preencher formulários."},
 {"tipo":"texto","titulo":"Por que tratamos seus dados","texto":"Nossa maior prioridade é a segurança dos dados pessoais dos usuários, por isso tratamos apenas o mínimo necessário para a manutenção do site. As informações coletadas automaticamente servem para identificar possíveis abusos e gerar dados estatísticos de uso, que não permitem identificar usuários específicos.\n\nVocê pode visitar o site sem se identificar. Se quiser usar algum recurso, receber nossas comunicações ou enviar um formulário, poderá fornecer dados como e-mail, nome, cidade, organização e telefone. Você pode optar por não fornecê-los, mas talvez não consiga usar alguns recursos, como entrar em contato conosco pelo site."},
 {"tipo":"texto","titulo":"Links para outros sites","texto":"O site pode conter links para sites que não são controlados por nós. Não somos responsáveis pelas políticas de privacidade de terceiros e incentivamos você a ler a política de cada site que visitar."},
 {"tipo":"texto","titulo":"Segurança das informações","texto":"As informações fornecidas ficam em servidores e computadores em ambientes seguros e controlados, protegidos de acessos, usos e divulgações não autorizados. Mantemos medidas de segurança administrativas, técnicas e físicas razoáveis para proteger os dados sob nossa custódia. Nenhuma transmissão de dados pela internet pode, porém, ser integralmente garantida."},
 {"tipo":"texto","titulo":"Declaração legal","texto":"Divulgaremos informações coletadas quando isso for exigido ou permitido por lei, para cumprir intimações ou processos judiciais, ou quando considerarmos de boa-fé que a divulgação é necessária para proteger nossos direitos ou a segurança de outras pessoas, investigar fraudes ou responder a uma solicitação do governo."},
 {"tipo":"texto","titulo":"Contato","texto":"Para saber mais sobre esta política ou exercer seus direitos sobre seus dados pessoais, escreva para financeiro@cidadeviva.org."}]$j$::jsonb,
 'Política de Privacidade | FICV', 'Política de privacidade e tratamento de dados pessoais do site da Faculdade Internacional Cidade Viva.', false, 'publicado')
ON CONFLICT (slug) DO NOTHING;
