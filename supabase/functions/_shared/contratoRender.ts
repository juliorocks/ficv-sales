// CÓPIA de src/utils/contratoRender.ts (mesma regra no navegador e no servidor). Mudou lá, copie para cá: cp ../../../src/utils/contratoRender.ts _shared/contratoRender.ts
/**
 * Contrato de matrícula: monta as variáveis a partir do que o aluno preencheu e da oferta (curso/turma), e preenche o
 * modelo. Sem dependências, para ser copiado igual para uma edge function (a mesma regra roda no navegador e no servidor).
 *
 * Sintaxe do modelo: {{variavel}}; blocos {{#se cond}} ... {{senao}} ... {{/se}} (cond pode vir com ! de negação);
 * linhas "| Rótulo | valor" viram tabela; "# " título; "## " seção.
 */

export type Pessoa = {
  nome: string; cpf: string; email: string; telefone: string
  cep?: string; logradouro?: string; numero?: string; complemento?: string; bairro?: string; cidade?: string; uf?: string
}
export type OfertaContrato = {
  curso: string; turma: string; semestre_letivo: string; periodo_letivo: string; turno: string
  modalidade: string; carga_horaria: number | null; nivel: 'graduacao' | 'pos'
  data_inicio: string; data_termino: string // AAAA-MM-DD
  valor_total: number | null; num_parcelas: number | null; valor_parcela: number | null; dia_vencimento: number | null
  pontualidade_pct?: number | null; min_alunos: number | null; prazo_min_alunos: string | null; prazo_restituicao_dias: number | null
  ano_letivo?: string | null
}
export type DadosContrato = {
  aluno: Pessoa; responsavel?: Pessoa | null; responsavel_e_aluno: boolean
  oferta: OfertaContrato; matricula_numero?: number | string | null; cupom_pct?: number | null; data?: Date
}

const UN = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove']
const DZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa']
const CT = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos']

function ate999(n: number): string {
  if (n === 100) return 'cem'
  const c = Math.floor(n / 100), r = n % 100, partes: string[] = []
  if (c) partes.push(CT[c])
  if (r) partes.push(r < 20 ? UN[r] : DZ[Math.floor(r / 10)] + (r % 10 ? ' e ' + UN[r % 10] : ''))
  return partes.join(' e ')
}
export function extenso(n: number): string {
  n = Math.floor(n)
  if (n === 0) return 'zero'
  if (n < 0 || n > 999999999) return String(n)
  const mi = Math.floor(n / 1_000_000), mil = Math.floor((n % 1_000_000) / 1000), resto = n % 1000, partes: string[] = []
  if (mi) partes.push(ate999(mi) + (mi === 1 ? ' milhão' : ' milhões'))
  if (mil) partes.push(mil === 1 ? 'mil' : ate999(mil) + ' mil')
  if (resto) partes.push(ate999(resto))
  // "e" entre as partes só quando a última é menor que 100 ou centena redonda (mil e quinhentos, mil cento e dez)
  return partes.reduce((acc, p, i) => i === 0 ? p : acc + (i === partes.length - 1 && (resto < 100 || resto % 100 === 0) ? ' e ' : ' ') + p, '')
}
export function moedaExtenso(v: number): string {
  const cent = Math.round(v * 100), reais = Math.floor(cent / 100), c = cent % 100
  const r = reais === 0 ? '' : `${extenso(reais)} ${reais === 1 ? 'real' : reais % 1_000_000 === 0 && reais >= 1_000_000 ? 'de reais' : 'reais'}`
  const k = c === 0 ? '' : `${extenso(c)} ${c === 1 ? 'centavo' : 'centavos'}`
  return r && k ? `${r} e ${k}` : r || k || 'zero reais'
}

const brMoeda = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const brData = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '')
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const cpfMascara = (c: string) => { const d = (c || '').replace(/\D/g, ''); return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : c }
const telMascara = (t: string) => { const d = (t || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''); return d.length === 11 ? d.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3') : d.length === 10 ? d.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3') : t }
function endereco(p: Pessoa): string {
  const via = [p.logradouro, p.numero && `nº ${p.numero}`, p.complemento].filter(Boolean).join(', ')
  const cidade = [p.cidade, p.uf].filter(Boolean).join('/')
  const cep = p.cep ? `CEP ${p.cep.replace(/\D/g, '').replace(/(\d{5})(\d{3})/, '$1-$2')}` : ''
  return [via, p.bairro, cidade, cep].filter(Boolean).join(', ')
}
const MODALIDADE: Record<string, string> = { presencial: 'Presencial', semipresencial: 'Semipresencial', ead: 'EaD (educação a distância)' }

export type Variaveis = { valores: Record<string, string>; flags: Record<string, boolean> }

/** Variáveis do contrato. O que não existe vira string vazia (e o modelo avisa quais ficaram vazias em "faltando"). */
export function montarVariaveis(d: DadosContrato): Variaveis {
  const o = d.oferta, a = d.aluno
  const resp = d.responsavel_e_aluno || !d.responsavel ? a : d.responsavel
  const modal = MODALIDADE[(o.modalidade || '').toLowerCase()] ?? o.modalidade
  const hoje = d.data ?? new Date()
  const n = (x: number | null | undefined) => (x == null ? '' : String(x))
  const ext = (x: number | null | undefined) => (x == null ? '' : extenso(x))
  const money = (x: number | null | undefined) => (x == null ? '' : brMoeda(x))
  const moneyExt = (x: number | null | undefined) => (x == null ? '' : moedaExtenso(x))
  const pct = (x: number | null | undefined) => (x == null ? '' : `${String(x).replace('.', ',')}% (${extenso(x)} por cento)`)
  const valores: Record<string, string> = {
    aluno_nome: a.nome, aluno_cpf: cpfMascara(a.cpf), aluno_endereco: endereco(a), aluno_telefone: telMascara(a.telefone), aluno_email: a.email,
    matricula_numero: d.matricula_numero == null ? '' : String(d.matricula_numero),
    turma: o.turma, semestre_letivo: o.semestre_letivo, curso: o.curso, turno: o.turno, modalidade: modal,
    carga_horaria: o.carga_horaria ? `${o.carga_horaria} horas` : '', periodo_letivo: o.periodo_letivo,
    resp_nome: resp.nome, resp_cpf: cpfMascara(resp.cpf), resp_endereco: endereco(resp), resp_telefone: telMascara(resp.telefone), resp_email: resp.email,
    valor_total: money(o.valor_total), valor_total_extenso: moneyExt(o.valor_total),
    num_parcelas: n(o.num_parcelas), num_parcelas_extenso: ext(o.num_parcelas),
    valor_parcela: money(o.valor_parcela), valor_parcela_extenso: moneyExt(o.valor_parcela),
    dia_vencimento: n(o.dia_vencimento), pontualidade_pct: pct(o.pontualidade_pct), cupom_pct: pct(d.cupom_pct),
    ano_letivo: o.ano_letivo || (o.data_inicio ? o.data_inicio.slice(0, 4) : ''),
    data_inicio: brData(o.data_inicio), data_termino: brData(o.data_termino),
    min_alunos: n(o.min_alunos), min_alunos_extenso: ext(o.min_alunos), prazo_min_alunos: brData(o.prazo_min_alunos),
    prazo_restituicao: n(o.prazo_restituicao_dias), prazo_restituicao_extenso: ext(o.prazo_restituicao_dias),
    data_atual: `${hoje.getDate()} de ${MESES[hoje.getMonth()]} de ${hoje.getFullYear()}`,
  }
  const flags = {
    pos: o.nivel === 'pos',
    presencial: /presencial/i.test(o.modalidade || '') ,
    pontualidade: !!o.pontualidade_pct && o.pontualidade_pct > 0,
    cupom: !!d.cupom_pct && d.cupom_pct > 0,
    resp_proprio: d.responsavel_e_aluno || !d.responsavel,
  }
  return { valores, flags }
}

/** Preenche o modelo. `faltando` lista as variáveis vazias nos trechos que valem para este aluno. */
export function renderContrato(modelo: string, v: Variaveis): { texto: string; faltando: string[] } {
  let t = modelo
  const bloco = /\{\{#se (!?)(\w+)\}\}\n?([\s\S]*?)(?:\{\{senao\}\}\n?([\s\S]*?))?\{\{\/se\}\}\n?/g
  for (let i = 0; i < 5 && bloco.test(t); i++) {
    bloco.lastIndex = 0
    t = t.replace(bloco, (_m, neg, cond, sim, nao) => ((v.flags[cond] ?? false) !== (neg === '!') ? sim : (nao ?? '')))
  }
  const faltando = new Set<string>()
  t = t.replace(/\{\{(\w+)\}\}/g, (_m, k) => {
    const x = v.valores[k]
    if (x === undefined || x === '') { faltando.add(k); return `«${k}»` }
    return x
  })
  return { texto: t.replace(/\n{3,}/g, '\n\n').trim(), faltando: [...faltando] }
}

export type BlocoContrato =
  | { tipo: 'titulo' | 'secao' | 'texto' | 'item'; texto: string }
  | { tipo: 'tabela'; linhas: [string, string][] }

export function blocosDoContrato(texto: string): BlocoContrato[] {
  const out: BlocoContrato[] = []
  for (const linha of texto.split('\n')) {
    const l = linha.trim()
    if (!l) continue
    if (l.startsWith('| ')) {
      const [r, ...resto] = l.slice(2).split(' | ')
      const ult = out[out.length - 1]
      const par: [string, string] = [r.trim(), resto.join(' | ').trim()]
      if (ult && ult.tipo === 'tabela') ult.linhas.push(par); else out.push({ tipo: 'tabela', linhas: [par] })
    } else if (l.startsWith('## ')) out.push({ tipo: 'secao', texto: l.slice(3) })
    else if (l.startsWith('# ')) out.push({ tipo: 'titulo', texto: l.slice(2) })
    else if (/^([a-z]\)|[IVX]+\.)\s/.test(l)) out.push({ tipo: 'item', texto: l })
    else out.push({ tipo: 'texto', texto: l })
  }
  return out
}
