// Matrizes dos históricos ("Desempenho Acadêmico") das pós com modelo da secretaria: TNT, MIS (Missiologia Urbana), LC e CP.
// Docente, titulação e C.H. vêm dos modelos .docx/.pdf da secretaria (2026-12-16). `casa` = outros nomes com que a disciplina aparece no Sponte/Moodle.
export type SiglaPos = 'TNT' | 'MIS' | 'LC' | 'CP'
export type DiscPos = { nome: string; docente: string; titulacao: string; ch: number; casa?: string[] }
export type MatrizPos = { sigla: SiglaPos; curso: string; cargaCurso: number; disciplinas: DiscPos[] }

const d = (nome: string, docente: string, titulacao: string, ch: number, casa: string[] = []): DiscPos => ({ nome, docente, titulacao, ch, casa })
const FGV = 'Pós-Graduado (MBA) pela Fundação Getúlio Vargas - FGV'
const RTS = 'Especialização em Teologia pelo Reformed Theological Seminary'
const GESTAO = 'Especialista em Gestão Empresarial pela FGV - Fundação Getúlio Vargas/PB e em Gestão de Recursos e Formação de Liderada pela FIP - Faculdade Integrada de Patos/PB'
const MDIR = 'Mestre em Direito pela Universidade Federal da Paraíba'
const SERGIO = 'Pós-doutorado em Direito na Universidade de Salamanca/Espanha, Doutorado em Teologia pela Trinity International e Especialista em Liderança pelo Instituto Haggai.'

export const MATRIZES_POS: Record<SiglaPos, MatrizPos> = {
  TNT: { sigla: 'TNT', curso: 'Pós-Graduação em Teologia Bíblica e Exegética do Novo Testamento', cargaCurso: 400, disciplinas: [
    d('TEOLOGIA BÍBLICA E EXEGÉTICA DOS EVANGELHOS DE MATEUS E MARCOS', 'Esp. Ricardo José Fernandes Aragão Júnior', FGV, 40),
    d('COSMOVISÃO JUDAICA, HELÊNICA E ROMANA DO PRIMEIRO SÉCULO', 'Me. Elton Roney Carvalho', 'Mestrado em Ciências das Religiões na UFPB', 40),
    d('PERÍODO INTERBÍBLICO E FORMAÇÃO DO CONTEXTO DO NOVO TESTAMENTO', 'Me. Rodrigo de Galiza Barbosa', 'Mestrado em História da Religião pela Andrews University, AU/EUA', 40, ['periodo interbiblico e a formacao do contexto do novo testamento']),
    d('ARQUEOLOGIA DO NOVO TESTAMENTO', 'Me. Luiz Alberto Teixeira Sayão', 'Mestrado em Língua Hebraica, Literatura e Cultura Judaica pela USP', 40, ['arqueologia aplicada ao novo testamento']),
    d('FERRAMENTAS EXEGÉTICAS PARA INTERPRETAÇÃO DO NOVO TESTAMENTO', 'Me. Gaspar Rodrigues de Souza Neto', 'Mestrado em Filosofia pela UFPE', 40),
    d('TEMAS CONTEMPORÂNEOS À LUZ DA TEOLOGIA DO NOVO TESTAMENTO', 'Dr. Emílio Garofalo Neto', 'Doutorado em Estudos Interculturais na Reformed Theological Seminary', 40),
    d('TEOLOGIA BÍBLICA E EXEGÉTICA DO EVANGELHO DE LUCAS E ATOS', 'Esp. Jorge Issao Noda', RTS, 40, ['teologia biblica e exegetica dos evangelhos de lucas e atos']),
    d('TEOLOGIA BÍBLICA E EXEGÉTICA DA EPÍSTOLA AOS HEBREUS E EPÍSTOLAS GERAIS', 'Me. Leonardo Paulino Alves', 'Mestrado em Filosofia pela UFPB', 40),
    d('TEOLOGIA BÍBLICA E EXEGÉTICA DOS ESCRITOS PAULINOS I', 'Esp. Willian Vitor Orlandi', 'Pós-graduado em Novo Testamento e em Psicolinguística', 40),
    d('TEOLOGIA BÍBLICA E EXEGÉTICA DOS ESCRITOS PAULINOS II', 'Me. Marcus Vinicius de Freitas', 'Mestrado em Divindade pela EPPIBA', 40),
    d('TEOLOGIA BÍBLICA E EXEGÉTICA DO LIVRO DO APOCALIPSE', 'Esp. Jorge Issao Noda', RTS, 40, ['teologia biblica e exegetica do livro de apocalipse']),
    d('TEOLOGIA BÍBLICA E EXEGÉTICA DO EVANGELHO DE JOÃO', 'Esp. Jorge Issao Noda', RTS, 40, ['teologia biblica e exegetica de joao e suas cartas']),
  ] },
  MIS: { sigla: 'MIS', curso: 'Pós-Graduação em Missiologia Urbana', cargaCurso: 360, disciplinas: [
    d('Teologia e Prática da Espiritualidade', 'Dr. Valdir Steuernagel', 'Mestrado e PhD da Lutheran School of Theology em Chicago/USA.', 30),
    d('Teologia da Missão Urbana', 'Dr. Sérgio Lyra/Dr. Mac Pier', 'Doutorado em Ministérios pelo Reformed Thological Seminary, Mestrado em Missiologia pelo Centro de Pós-Graduação Andrew Jumper - Mackenzie (SP).', 30, ['teologia biblica da missao urbana']),
    d('Contextualização do Evangelho e da Cultura', 'Esp. Pedro Lione', 'Bacharelado em Teologia pela Universidade Metodista/SP. Pós-graduado em Plantação e Revitalização de igrejas pela Faculdade de Teologia Evangélica de Curitiba.', 30),
    d('Missão Integral', 'Dr Chris Wright/Miss. Leandro Silva', 'Diretor internacional do Langham Partnership International/ Graduado em Teologia pela Faculdade Teológica Sul-Americana e Graduado em Liderança Avançada pelo Haggai Institute.', 30, ['missao integral da igreja']),
    d('Etnografia dos Grupos Urbanos', 'Esp. Renildo Diniz', 'Pós-graduado em Teologia e Interpretação Bíblica pela Faculdade Batista do Paraná, Graduado em Teologia pelo Seminário e Instituto Batista Bereano e em Ciências Sociais pela UFRN.', 30, ['etnografia urbana']),
    d('Eclesiologia Missional', 'Ms. Valtenci Oliveira', 'Mestrado em Ciências Sociais pela UFRN, Mestrado em Ciências da Religião (SINTEP/EPOE), Especialista em Teologia Sistemática e Pastoral (FABAT) e em Teologia do Antigo e Novo Testamento.', 30),
    d('Fé, Política e Cidadania', 'Ms. Davi Lago', 'Doutorado em Filosofia do Direito pela USP. Mestrado em Filosofia e Teoria do Direito (2013) e Graduado em Direito (2009) pela PUC/MG.', 30),
    d('Justiça, Pobreza e Transformação', 'Dr N. T. Wright/Ms. Bebeto Araújo', 'Doutorado em Divindade pela Universidade de Oxford/ Formação em Missiologia e Graduado em Engenharia Florestal.', 30),
    d('Igreja e Meio-Ambiente', 'Esp. José Marcos da Silva', 'Bacharelado em Teologia pelo STBN, em Psicologia pela UFPE e Pós-graduado em Ciências Políticas pela PUC/Rio.', 30),
    d('Liderança Missional Urbana', 'Dr. Sérgio Queiroz', SERGIO, 30),
    d('Captação de Recursos para Projetos Sociais', 'Ms Rafael Bandeira', 'Mestrado em Políticas Públicas pela UMC, MBA em Gestão Financeira pela FAMEESP, Especialista em Gestão de Projetos Sociais pela FLAM.', 30, ['captacao de recursos para projetos missionais']),
    d('Elaboração de Projetos Missionais Urbanos', 'Esp. Lisania Pereira', 'Bacharelado em Administração, com Pós-graduação em Gestão Estratégica de Marketing.', 30),
  ] },
  LC: { sigla: 'LC', curso: 'Pós-Graduação em Liderança Cristã', cargaCurso: 400, disciplinas: [
    d('Liderança Eclesiástica', 'Esp. José Marcelo de Castro Paes', GESTAO, 40),
    d('Os Propósitos da Igreja I', 'Me. Thiago de Medeiros Dutra', MDIR, 40),
    d('Os Propósitos da Igreja II', 'Dr. Saulo Duarte Lima Ribeiro', 'Doutor e Mestre em Ciências das Religiões pela Universidade Federal da Paraíba', 40),
    d('Cosmovisão Cristã', 'Dr. Sérgio Queiroz e Dr. Bruno Ribeiro', 'Doutor em Teologia pela Trinity International University (Chicago/USA); Doutor em Filosofia pela UFRN', 40, ['cosmovisao crista pos glc']),
    d('A Espiritualidade do líder', 'Me. Thiago de Medeiros Dutra', MDIR, 40),
    d('Teologia Bíblica da Liderança', 'Dr. Josemar Bandeira', 'Doutor em Administração pela Universidade Federal da Paraíba', 40),
    d('Teologia e Prática da Pregação Expositiva', 'Esp. Ricardo Aragão Júnior', FGV, 40),
    d('Plantação de Igrejas Missionais e Filosofia', 'Me. Thiago de Medeiros Dutra', MDIR, 40, ['plantacao de igrejas missionais']),
    d('Igrejas que transformam o Brasil', 'Dr. Sérgio Queiroz e Me. Thiago de Medeiros Dutra', 'Doutor em Teologia pela Trinity International University (Chicago/USA); Mestre em Direito pela Universidade Federal da Paraíba', 40, ['igrejas que transformam o brasil modulo optativo']),
    d('Gestão Eclesiástica', 'Esp. José Marcelo de Castro Paes', GESTAO, 40),
  ] },
  CP: { sigla: 'CP', curso: 'Pós-Graduação em Ciência Política e Atuação Pública', cargaCurso: 400, disciplinas: [
    d('Cosmovisão Cristã e Política', 'Dr. Bruno Nascimento', 'Doutorado em Filosofia (UFRN). Mestre em Comunicação e Culturas Midiáticas (UFPB).', 40),
    d('Ética Cristã', 'Esp. Edmilson Almeida', 'Especialista em Estado Constitucional e Liberdade Religiosa pela Universidade Presbiteriana Mackenzie.', 40),
    d('História do Pensamento Político', 'Me. Carlos Kleber', 'Mestrado em História pela UFPB, Especialista em Ciência Política pela Estácio de Sá, Especialista em Teologia Reformada pelo Instituto Reformado de São Paulo.', 40),
    d('Ideologias Políticas', 'Dr. David Koyzis', 'Doutorado em Governo e Estudos Internacionais pela University of Notre Dame.', 40, ['ideologias politicas contemporaneas']),
    d('Teoria Política Reformacional', 'Dr. Anderson Paz', 'Doutorado em Filosofia pela UFCE. Doutorado em Ciência Política pela UFPE. Mestrado em Filosofia pela UFPB e Mestre em Ciência Política e Relações Internacionais pela UFPB.', 40),
    d('Política e Ordem Jurídica', 'Me. Hertz Pires', 'Mestrado em Ciência Política pela UFCG. Bacharelado em Teologia pelo Instituto Teológico Superior de Missões - ITESMI.', 40),
    d('Cidadania e Ação Cívica', 'Me. Pedro Nascimento', 'Mestrado em Ciência Política (UFCG) e bacharel em Ciências Sociais (UFCG).', 40),
    d('O Cristão na Participação Cidadã', 'Dr. Sérgio Queiroz', SERGIO, 40),
    d('O Cristão na Prática Política', 'Me. Deltan Dallagnol', 'Mestrado em Direito pela Harvard Law School.', 40),
    d('O Cristão e a Liberdade Religiosa', 'Esp. Rafael Durand', 'Especialista em Direito Público. Graduado em Direito pelo Centro de Ciências Jurídicas da Universidade Estadual da Paraíba (CCJ/UEPB).', 40),
  ] },
}

export const normNomePos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/^\s*(\d{4}\.\d\s*-\s*)?(\d{1,2}\s+)?/, '').replace(/[^a-z0-9]+/g, ' ').trim()

/** Sigla do modelo a partir do curso como o prontuário o chama ("Pós · TNT", "Pós · MU" = Missiologia Urbana, "Pós · LC", "Pós · CP"). */
export function siglaPosDoCurso(curso: string): SiglaPos | null {
  const m = (curso ?? '').match(/^Pós · (\w+)$/i); if (!m) return null
  const s = m[1].toUpperCase()
  return s === 'TNT' ? 'TNT' : s === 'MU' || s === 'MIS' ? 'MIS' : s === 'LC' ? 'LC' : s === 'CP' ? 'CP' : null
}

export function acharNaMatrizPos(sigla: SiglaPos, nome: string): DiscPos | null {
  const n = normNomePos(nome); if (!n) return null
  return MATRIZES_POS[sigla].disciplinas.find((x) => normNomePos(x.nome) === n || (x.casa ?? []).includes(n)) ?? null
}

const NOMES_POS_GERAL: Record<string, string> = { ECC: 'Educação Cristã Clássica', GE: 'Gestão Escolar', HC: 'História do Cristianismo', PSIT: 'Psicoteologia', PSIP: 'Psicopedagogia', TS: 'Teologia Sistemática', FP: 'Formação Política e Atuação Pública' }
const ALIAS_SIGLA: Record<string, string> = { PSICOTEO: 'PSIT', PSICOPEDAG: 'PSIP', GESC: 'GE' }
/** Pós sem modelo próprio da secretaria: usam o mesmo layout (Desempenho Acadêmico), com as disciplinas do próprio aluno. Devolve a chave do grupo e o nome do curso. */
export function posGenerica(curso: string): { chave: string; curso: string } | null {
  const m = (curso ?? '').match(/^Pós · (\w+)$/i); if (!m) return null
  const raw = m[1].toUpperCase(); const sigla = ALIAS_SIGLA[raw] ?? raw
  return { chave: `pos-${sigla}`, curso: NOMES_POS_GERAL[sigla] ? `Pós-Graduação em ${NOMES_POS_GERAL[sigla]}` : `Pós-Graduação (${sigla})` }
}
