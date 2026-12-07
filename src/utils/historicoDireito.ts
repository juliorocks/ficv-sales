// Matriz do Bacharelado em Direito (modelo do histórico escolar da secretaria): carga horária e docente de referência por disciplina.
// Optativas ficam de fora de propósito (não entram no histórico). O docente é o do modelo; a secretaria pode ajustar na prévia.
export type DisciplinaMatriz = { semestre: number; nome: string; ch: number; docente: string }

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
]

const sa = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[–—]/g, '-').replace(/[^a-z0-9 -]+/g, ' ').replace(/\s+/g, ' ').trim()
const radical = (s: string) => sa(s).split(' - ')[0].trim()

/** Acha a disciplina da matriz que corresponde ao nome do Sponte/Moodle (mesmo período primeiro; depois qualquer um). */
export function acharNaMatriz(nome: string, semestre: number | null): DisciplinaMatriz | null {
  const n = sa(nome), r = radical(nome)
  const casa = (x: DisciplinaMatriz) => { const xn = sa(x.nome), xr = radical(x.nome); return xn === n || xr === r || xn.startsWith(n) || n.startsWith(xn) }
  const pool = semestre != null ? MATRIZ_DIREITO.filter((x) => x.semestre === semestre) : []
  return pool.find(casa) ?? MATRIZ_DIREITO.find(casa) ?? null
}

export const ehOptativa = (nome: string) => /optativ/i.test(nome)
