// Matriz do Bacharelado em Direito (modelo do histórico escolar da secretaria): carga horária e docente de referência por disciplina.
// Inclui as optativas e seminários do modelo oficial. O docente é o do modelo; a secretaria pode ajustar na prévia.
export type DisciplinaMatriz = { semestre: number; nome: string; ch: number; docente: string; ead?: { ch?: number; docente?: string } }

const D = {
  fernando: 'Me. Fernando Pessoa De Aquino', glaydson: 'Me. Glaydson Medeiros De Araújo Souza', fabio: 'Me. Fábio Romero Virgolino Barros II',
  davi: 'Me. Davi Tavares Viana', edmilson: 'Esp. Edmilson Ramos De Almeida', valeria: 'Dra. Valeria Fernandes De Medeiros',
  anderson: 'Dr. Anderson Barbosa Paz', marconiete: 'Dra. Maria Marconiete Fernandes Pereira', alinson: 'Dr. Alinson Ribeiro Rodrigues',
  markus: 'Me. Markus Samuel Leite Norat', susana: 'Ma. Susana Vieira De Araujo Marinho', wania: 'Dra. Wania Claudia Gomes Di Lorenzo Lima',
  euler: 'Me. Euler Paulo De Moura Jansen', carlos: 'Me. Carlos Braulio Da Silveira Chaves', fabiana: 'Ma. Fabiana Josefa Do Nascimento Sousa',
  francisca: 'Ma. Francisca Luciana de Andrade Borges Rodrigues', wellington: 'Me. Wellington de Serpa Monteiro', sheyla: 'Ma. Sheyla Cristina Ferreira Dos Santos Queiroz',
  andre: 'Dr. André Ricardo Fonseca Da Silva', renato: 'Dr. Renato Cesar Guedes Grilo', euler2: 'Esp. Euler Paulo De Moura Jansen',
  ana: 'Ma. Ana Beatriz de Andrade Delgado Ruggeri', pedro: 'Me. Pedro Igo Paiva Pinheiro', jose: 'Me. Jose Lucas De Oliveira Marques', bruno: 'Dr. Bruno Ribeiro Nascimento',
}

const m = (semestre: number, nome: string, ch: number, docente: string): DisciplinaMatriz => ({ semestre, nome, ch, docente })

export const MATRIZ_DIREITO: DisciplinaMatriz[] = [
  m(1, 'DIREITO CIVIL - PARTE GERAL', 60, D.fernando), m(1, 'DIREITO E CIDADANIA', 20, D.glaydson),
  m(1, 'ÉTICA I - INTRODUÇÃO À FILOSOFIA REFORMACIONAL', 20, D.fabio), m(1, 'HISTÓRIA DO DIREITO', 40, D.davi),
  m(1, 'INTRODUÇÃO À COSMOVISÃO CRISTÃ', 40, D.fabio), m(1, 'MEDIAÇÃO, CONCILIAÇÃO E ARBITRAGEM', 60, D.edmilson),
  m(1, 'PRÁTICA JURÍDICA DE INTEGRAÇÃO I - AMBIENTAÇÃO JURÍDICA', 30, D.valeria), m(1, 'TEORIA GERAL DO DIREITO', 60, D.anderson),
  m(2, 'CIÊNCIA POLÍTICA', 40, D.fabio), m(2, 'DIREITO DAS OBRIGAÇÕES E DOS CONTRATOS I', 60, D.glaydson),
  m(2, 'DIREITO E PROCESSO ADMINISTRATIVO I', 60, D.marconiete), m(2, 'ÉTICA II - TEORIA SOCIAL E POLÍTICA', 20, D.fabio),
  m(2, 'ORGANIZAÇÃO DO ESTADO BRASILEIRO E DIREITOS FUNDAMENTAIS', 60, D.fernando),
  m(2, 'PRÁTICA JURÍDICA DE INTEGRAÇÃO II – ATOS, NEGÓCIOS E ESTRATÉGIAS CONTRATUAIS', 30, D.valeria),
  m(2, 'TEORIA GERAL DO PROCESSO', 60, D.edmilson), m(2, 'NÚCLEO DE PRÁTICA JURÍDICA I', 30, D.valeria),
  m(3, 'ANÁLISE ECONÔMICA DO DIREITO', 60, D.marconiete), m(3, 'DIREITO DAS OBRIGAÇÕES E DOS CONTRATOS II', 60, D.glaydson),
  m(3, 'DIREITO E PROCESSO ADMINISTRATIVO II', 60, D.marconiete), m(3, 'DIREITO E PROCESSO CONSTITUCIONAL I', 60, D.fernando),
  m(3, 'ÉTICA III - ECONOMIA E TEORIAS ECONÔMICAS', 20, D.alinson), m(3, 'FILOSOFIA GERAL E FILOSOFIA DO DIREITO', 60, D.anderson),
  m(3, 'PRÁTICA JURÍDICA DE INTEGRAÇÃO III - ADMINISTRATIVO E CONSTITUCIONAL', 30, D.valeria), m(3, 'NÚCLEO DE PRÁTICA JURÍDICA II', 30, D.valeria),
  m(4, 'DIREITO AGRÁRIO E AMBIENTAL', 40, D.fabio), m(4, 'DIREITO E PROCESSO CONSTITUCIONAL II', 60, D.fernando), m(4, 'DIREITOS REAIS', 60, D.markus),
  m(4, 'ÉTICA IV - MEIO AMBIENTE', 20, D.fabio), m(4, 'PRÁTICA JURÍDICA DE INTEGRAÇÃO IV - CIVIL, AGRÁRIO E AMBIENTAL', 30, D.valeria),
  m(4, 'PROCESSO DE CONHECIMENTO', 60, D.edmilson), m(4, 'TEORIA GERAL DO DIREITO PENAL', 60, D.susana), m(4, 'NÚCLEO DE PRÁTICA JURÍDICA III', 30, D.valeria),
  m(5, 'DIREITO DA FAMÍLIA E SUCESSÕES', 60, D.wania), m(5, 'DIREITO PENAL E PROCESSO PENAL I', 60, D.euler), m(5, 'DIREITO SOCIAL E DO TRABALHO', 60, D.carlos),
  m(5, 'ÉTICA V – TEORIA DAS INSTITUIÇÕES SOCIAIS', 20, D.anderson), m(5, 'PRÁTICA JURÍDICA DE INTEGRAÇÃO V – RECURSOS', 30, D.susana),
  m(5, 'PSICOLOGIA APLICADA', 40, D.fabiana), m(5, 'SOCIOLOGIA E ANTROPOLOGIA APLICADA', 40, D.anderson), m(5, 'TEORIA DOS RECURSOS', 60, D.edmilson),
  m(5, 'NÚCLEO DE PRÁTICA JURÍDICA IV', 30, D.valeria), m(5, 'TRILHA DE EXTENSÃO I', 110, D.alinson),
  m(6, 'DIREITO E PROCESSO DO TRABALHO', 60, D.francisca), m(6, 'DIREITO FINANCEIRO E SISTEMA TRIBUTÁRIO NACIONAL', 60, D.wellington),
  m(6, 'DIREITO PENAL E PROCESSO PENAL II', 60, D.sheyla), m(6, 'DISCURSO JURÍDICO E DEFESA PÚBLICA', 40, D.fabio), m(6, 'ÉTICA VI – VOCAÇÃO E TRABALHO', 20, D.fabio),
  m(6, 'PRÁTICA JURÍDICA VI – DIREITO DO TRABALHO', 30, D.valeria), m(6, 'PROCESSO DE EXECUÇÃO', 60, D.edmilson), m(6, 'NÚCLEO DE PRÁTICA JURÍDICA V', 30, D.valeria),
  m(6, 'TRILHA DE EXTENSÃO II', 110, D.alinson),
  m(7, 'DIREITO E PROCESSO ELEITORAL', 60, D.euler), m(7, 'DIREITO E PROCESSO EMPRESARIAL I', 60, D.alinson), m(7, 'DIREITO E PROCESSO TRIBUTÁRIO', 60, D.wellington),
  m(7, 'DIREITO INTERNACIONAL PÚBLICO E COOPERAÇÃO JURÍDICA INTERNACIONAL', 60, D.andre), m(7, 'DIREITO PENAL E PROCESSO PENAL III', 60, D.sheyla),
  m(7, 'ÉTICA VII - TEORIAS E IDEOLOGIA POLÍTICAS', 20, D.fabio), m(7, 'PRÁTICA JURÍDICA DE INTEGRAÇÃO VII – TRIBUTÁRIO', 30, D.renato),
  m(7, 'NÚCLEO DE PRÁTICA JURÍDICA VI', 30, D.valeria), m(7, 'TRILHA DE EXTENSÃO III', 110, D.alinson),
  m(8, 'DIREITO PREVIDENCIÁRIO', 60, D.carlos), m(8, 'DEONTOLOGIA JURÍDICA', 20, D.alinson), m(8, 'DIREITO E PROCESSO EMPRESARIAL II', 60, D.alinson),
  m(8, 'DIREITO E PROCESSO PENAL IV', 60, D.sheyla), m(8, 'DIREITOS HUMANOS', 60, D.fabio), m(8, 'ÉTICA VIII - CIÊNCIA E TECNOLOGIA', 20, D.fabio),
  m(8, 'PRÁTICA JURÍDICA DE INTEGRAÇÃO VIII – DIREITO PENAL E PROCESSUAL PENAL', 30, D.euler2), m(8, 'TRABALHO DE CURSO I', 40, D.ana),
  m(8, 'NÚCLEO DE PRÁTICA JURÍDICA VII', 30, D.valeria), m(8, 'TRILHA DE EXTENSÃO IV', 110, D.alinson),
  m(9, 'DIREITO CIBERNÉTICO E NOVAS TECNOLOGIAS', 40, D.valeria), m(9, 'DIREITO DA CRIANÇA, ADOLESCENTE, JOVEM E IDOSO', 60, D.wania),
  m(9, 'DIREITO DO CONSUMIDOR', 60, D.markus), m(9, 'ÉTICA IX - RESPONSABILIDADE SOCIAL', 20, D.fabio),
  m(9, 'PRÁTICA JURÍDICA DE INTEGRAÇÃO IX – CORPORATIVO E CONSUMIDOR', 30, D.pedro), m(9, 'TRABALHO DE CURSO II', 60, D.andre),
  m(9, 'TEORIA GERAL DAS RESPONSABILIDADES', 40, D.pedro), m(9, 'NÚCLEO DE PRÁTICA JURÍDICA VIII', 30, D.valeria),
  m(10, 'ASPECTOS PROCESSUAIS DOS JUIZADOS E DA FAZENDA PÚBLICA', 40, D.jose), m(10, 'COMPLIANCE', 60, D.valeria), m(10, 'ÉTICA X – COMUNICAÇÃO E ARTE', 20, D.bruno),
  m(10, 'PRÁTICA JURÍDICA DE INTEGRAÇÃO X - INTEGRAÇÃO E PRECEDENTES', 30, D.jose), m(10, 'TEORIA DOS PRECEDENTES', 60, D.pedro), m(10, 'TRABALHO DE CURSO III', 60, D.andre),
  // optativas e seminários do modelo oficial (cada semestre traz as suas; docente não consta no modelo)
  m(1, 'SEMINÁRIO VOCACIONAL - COSMOVISÃO CRISTÃ E DISCUSSÕES SOBRE GÊNERO (OPTATIVA)', 20, ''),
  m(2, 'SEMINÁRIO VOCACIONAL - INTRODUÇÃO AO DIREITO NATURAL (OPTATIVA)', 20, ''),
  m(3, 'SEMINÁRIO VOCACIONAL - TEORIA DA REGULAÇÃO (OPTATIVA)', 20, ''),
  m(4, 'LIBRAS (OPTATIVA)', 60, ''), m(4, 'SEMINÁRIO VOCACIONAL - MOVIMENTOS SOCIAIS, POLÍTICA IDENTITÁRIA E COSMOVISÃO CRISTÃ (OPTATIVA)', 20, ''),
  m(4, 'SEMINÁRIO VOCACIONAL - MENTORIA OAB E CONCURSOS PÚBLICOS (OPTATIVA)', 20, ''),
  m(5, 'SEMINÁRIO VOCACIONAL - RESPONSABILIDADE ADMINISTRATIVA DO SERVIDOR PÚBLICO - SINDICÂNCIA E PROCESSO ADMINISTRATIVO DISCIPLINAR (OPTATIVA)', 20, ''),
  m(5, 'SEMINÁRIO VOCACIONAL - LIBERDADE DE EXPRESSÃO, DISCURSO DE ÓDIO E INTOLERÂNCIA (OPTATIVA)', 20, ''),
  m(6, 'SEMINÁRIO VOCACIONAL - DEMOCRACIAS CONTEMPORÂNEAS (OPTATIVA)', 20, ''), m(6, 'SEMINÁRIO VOCACIONAL - ESTADO E IMPRENSA (OPTATIVA)', 20, ''),
  m(7, 'SEMINÁRIO VOCACIONAL - PARCERIA PÚBLICO-PRIVADAS (OPTATIVA)', 20, ''), m(7, 'SEMINÁRIO VOCACIONAL – IMPROBIDADE ADMINISTRATIVA', 20, ''),
  m(8, 'SEMINÁRIO VOCACIONAL - GESTÃO DE ESCRITÓRIO E INTELIGÊNCIA MERCADOLÓGICA (OPTATIVA)', 20, ''),
  m(9, 'SEMINÁRIO VOCACIONAL - O CASAMENTO NO DIREITO E NO DEBATE PÚBLICO (OPTATIVA)', 20, ''),
  m(10, 'SEMINÁRIO VOCACIONAL - GESTÃO DE PESSOAS NO TERCEIRO SETOR (OPTATIVA)', 20, ''),

]

const sa = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\(optativa\)/g, ' ').replace(/[–—]/g, '-').replace(/:/g, ' - ').replace(/[^a-z0-9 -]+/g, ' ').replace(/\s+/g, ' ').replace(/ - +/g, ' - ').replace(/ integracao e extensao /g, ' integracao ').replace(/^direito fiscal e sistema/, 'direito financeiro e sistema').replace(/^direito agrario e do agronegocio/, 'direito agrario e ambiental').replace(/^direito agrario e meio ambiente/, 'direito agrario e ambiental').replace(/parcerias? publico[- ]privadas( ppps)?/, 'parceria publico-privadas').replace(/^democracias? contemporaneas$/, 'seminario vocacional - democracias contemporaneas').replace(/^gestao de escritorio e inteligencia mercadologica$/, 'seminario vocacional - gestao de escritorio e inteligencia mercadologica').replace(/^mentoria concursos publicos$/, 'seminario vocacional - mentoria oab e concursos publicos').replace(/^pratica juridica v$/, 'pratica juridica de integracao v').replace(/^filosofia e filosofia do direito/, 'filosofia geral e filosofia do direito').replace(/^teoria geral do processo civil/, 'teoria geral do processo').replace(/^int\s+a\s+/, 'introducao a ').replace(/^direito das familias/, 'direito da familia').replace(/trabalho de (conclusao de )?curso/, 'tcc').replace(/ ead$/, '').replace(/^(instrumentacao|inst) (para o|p|ao) (grego|hebraico) biblico/, 'instrumentacao ao $3 biblico').replace(/^estagio curricular supervisionado 1$/, 'estagio curricular supervisionado i').replace(/^estagio curricular supervisionado 2$/, 'estagio curricular supervisionado ii').replace(/^disciplina optativa[ -]+linguas[ -]+ingles instrumental i$/, 'optativa linguas i - ingles instrumental i').replace(/^disciplina optativa[ -]+linguas[ -]+ingles instrumental ii$/, 'optativa linguas ii - ingles instrumental ii').replace(/^filosofia da religiao$/, 'filosofia das religioes').replace(/^sociologia da religiao$/, 'sociologia das religioes').replace(/^(grego|hebraico) biblico /, 'instrumentacao ao $1 biblico ').replace(/^linguas - ingles instrumental (i|ii)\s*$/, 'optativa linguas $1 - ingles instrumental $1').replace(/^teologia (antigo|novo) testamento/, 'teologia biblica do $1 testamento').replace(/^pratica juridica (vii|viii)$/, 'pratica juridica de integracao $1').replace(/^etica - eu e familia$/, 'etica i').replace(/^teologia sistematica - criacionismo.*/, 'teologia sistematica ii').replace(/^teologia sistematica - cristologia.*/, 'teologia sistematica iii').replace(/^teologia sistematica - igreja.*/, 'teologia sistematica iv').replace(/^teologia biblica do antigo testamento - (profeticos|sapienciais).*/, 'teologia biblica do antigo testamento ii').replace(/^teologia biblica do novo testamento - evangelhos.*/, 'teologia biblica do novo testamento i').replace(/\s+/g, ' ').trim()
const radical = (s: string) => { const n = sa(s).trim(); return n.startsWith('seminario vocacional') ? n : n.split(' - ')[0].trim() }

/** Acha a disciplina da matriz que corresponde ao nome do Sponte/Moodle (mesmo período primeiro; depois qualquer um). */
export function acharNaMatriz(nome: string, semestre: number | null, matriz: DisciplinaMatriz[] = MATRIZ_DIREITO): DisciplinaMatriz | null {
  const n = sa(nome), r = radical(nome)
  const exata = (x: DisciplinaMatriz) => sa(x.nome) === n
  const casa = (x: DisciplinaMatriz) => { const xn = sa(x.nome), xr = radical(x.nome); return xr === r || xn.startsWith(`${n} `) || n.startsWith(`${xn} `) }
  const pool = semestre != null ? matriz.filter((x) => x.semestre === semestre) : []
  return pool.find(exata) ?? matriz.find(exata) ?? pool.find(casa) ?? matriz.find(casa) ?? null
}

// Matriz do Bacharelado em Teologia (modelos Presencial e EAD da secretaria). Campo `ead` = o que muda no EAD.
const T = {
  bruno: 'Prof. Dr. Bruno Ribeiro', fabiana: 'Profª. Ms. Fabiana Josefa Sousa', thiago: 'Prof. Ms. Thiago de Medeiros Dutra', elton: 'Prof. Ms. Elton Roney Carvalho',
  leo: 'Prof. Ms. Leonardo Paulino', jorge: 'Prof. Dr. Jorge Vinícius Vargas', sergio: 'Prof. Dr. Sergio Falcão', saulo: 'Prof. Dr. Saulo Duarte', noda: 'Prof. Esp. Jorge Noda',
  andre: 'Prof. Dr. André Ricardo Fônseca', gustavo: 'Prof. Ms. Gustavo Castello Branco', ana: 'Prof. Ms. Ana Beatriz Ruggeri', ricardo: 'Prof. Ms. Ricardo José Aragão',
  fabio: 'Prof. Ms. Fábio Romero Barros', rodrigo: 'Prof. Esp. Rodrigo Brotto', edmilson: 'Prof. Esp. Edmilson Almeida',
}
const t = (semestre: number, nome: string, ch: number, docente: string, ead?: DisciplinaMatriz['ead']): DisciplinaMatriz => ({ semestre, nome, ch, docente, ...(ead ? { ead } : {}) })
export const MATRIZ_TEOLOGIA: DisciplinaMatriz[] = [
  t(1, 'Introdução à Cosmovisão Cristã', 60, T.bruno), t(1, 'Introdução à Psicologia', 60, T.fabiana), t(1, 'Ética I', 40, T.thiago), t(1, 'História do Pensamento Cristão', 60, T.elton),
  t(1, 'Instrumentação ao Grego Bíblico I', 60, T.leo), t(1, 'Projeto Integrador I', 100, T.thiago), t(1, 'Seminário Vocacional I', 20, ''), t(1, 'Introdução ao EAD e Autoeducação', 20, ''),
  t(2, 'Introdução à Filosofia', 60, T.bruno), t(2, 'Ética II', 40, T.jorge), t(2, 'Teologia Sistemática I', 60, T.sergio), t(2, 'Hermenêutica', 60, T.saulo),
  t(2, 'Instrumentação ao Grego Bíblico II', 60, T.leo), t(2, 'Projeto Integrador II', 100, T.thiago), t(2, 'Seminário Vocacional II', 20, ''),
  t(3, 'Instrumentação ao Hebraico Bíblico I', 60, T.leo), t(3, 'Ética III', 40, T.bruno), t(3, 'Teologia Sistemática II', 60, T.noda), t(3, 'Metodologia da Pesquisa Científica', 60, T.andre),
  t(3, 'Teologia Bíblica do Antigo Testamento I', 60, T.gustavo), t(3, 'Projeto Integrador III', 100, T.bruno), t(3, 'Seminário Vocacional III', 20, ''),
  t(4, 'Ética IV', 40, T.ana, { docente: `${T.ana} e Esp. José Marcelo Paes` }), t(4, 'Filosofia das Religiões', 60, T.bruno), t(4, 'Teologia Sistemática III', 60, T.noda),
  t(4, 'Instrumentação ao Hebraico Bíblico II', 60, T.leo), t(4, 'Teologia Bíblica do Antigo Testamento II', 60, T.ricardo),
  t(4, 'Projeto Integrador IV', 110, `${T.bruno} e ${T.ana}`, { ch: 100, docente: `${T.bruno} e Esp. José Marcelo Paes` }), t(4, 'TCC I', 50, T.andre), t(4, 'Seminário Vocacional IV', 20, ''),
  t(5, 'Estágio Curricular Supervisionado I', 100, T.fabio), t(5, 'Ética V', 40, T.thiago), t(5, 'Missiologia', 60, T.bruno, { docente: 'Prof. Dr. Josemar Bandeira de Souza' }),
  t(5, 'Teologia Bíblica do Novo Testamento I', 60, T.ricardo), t(5, 'Projeto Integrador V', 110, 'Prof. Ms. Thiago Dutra', { ch: 100 }), t(5, 'Sociologia das Religiões', 60, T.bruno),
  t(5, 'Optativa Línguas I – Inglês Instrumental I', 40, T.rodrigo), t(5, 'TCC II', 60, T.andre), t(5, 'Seminário Vocacional V', 20, ''),
  t(6, 'Estágio Curricular Supervisionado II', 100, T.fabio), t(6, 'Ética VI', 40, T.fabiana), t(6, 'Optativa Línguas II – Inglês Instrumental II', 40, T.rodrigo),
  t(6, 'Teologia Sistemática IV', 60, T.jorge), t(6, 'Ética Cristã e Direitos Humanos', 60, T.edmilson), t(6, 'Teologia Bíblica do Novo Testamento II', 60, T.ricardo),
  t(6, 'Projeto Integrador VI', 110, T.fabiana, { ch: 100 }), t(6, 'TCC III', 110, T.andre), t(6, 'Seminário Vocacional VI', 20, ''),
]

export const ehOptativa = (nome: string) => /optativ/i.test(nome)
