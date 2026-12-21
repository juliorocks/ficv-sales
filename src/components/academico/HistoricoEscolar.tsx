/** Histórico escolar no modelo da secretaria (Direito, Teologia; os demais cursos usam o layout da Teologia com os dados do próprio aluno). Monta a prévia a partir das notas do prontuário
 *  (Sponte + Moodle), sem optativas; a secretaria confere/edita e imprime (ou salva em PDF). */
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Printer, X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { withTimeout } from '@/utils/withTimeout'
import { showError } from '@/utils/toast'
import { emitirDocumento, rodapeAutenticidade } from '@/utils/documentoAutentico'
import { CAMPO } from '../cpa/cpaUi'
import { MATRIZES_POS, acharNaMatrizPos, normNomePos, type SiglaPos } from '@/utils/historicoPos'
import { ordemAba } from '@/utils/cursoNome'
import { acharNaMatriz, ehOptativa, MATRIZ_DIREITO, MATRIZ_TEOLOGIA } from '@/utils/historicoDireito'

export type ModeloHistorico = { tipo: 'direito' | 'teologia' | 'generico' | 'pos'; curso: string; sigla?: SiglaPos }

export type LinhaOrigem = { notas?: string; chave: string; disciplina: string; media: string | null; situacao: string | null; moodle: boolean; calculada?: boolean; legado?: boolean }
export type ItemOrigem = { semestre: string | null; aba: string; linhas: LinhaOrigem[] }
type Linha = { titulacao?: string; opt?: boolean; manual?: boolean; revisar?: string; legado: boolean; moodle: boolean; semTxt: string; id: string; incluir: boolean; periodo: string; semestre: number | null; disciplina: string; docente: string; ch: string; freq: string; media: string; sit: string; calculada: boolean }

/** Histórico conferido à mão pela secretaria (tabela ac_historico_manual): vale mais que qualquer geração automática. */
export type HistoricoManual = { curso: string; arquivo: string | null; cabecalho: Record<string, any>; linhas: { periodo: string; semestre: number | null; disciplina: string; ch: string; freq: string; media: string; sit: string }[] }
export function useHistoricoManual(alunoId: number) {
  return useQuery({
    queryKey: ['historico-manual', alunoId],
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('aluno_historico_manual', { p_aluno_id: alunoId }), 15000, 'Histórico conferido')
      if (error) throw error
      return (data ?? []) as HistoricoManual[]
    },
  })
}
const vazioManual = (v?: string | null) => { const t = (v ?? '').trim(); return !t || t === '-' || t === '0' ? '' : t }
function linhasDoManual(m: HistoricoManual): Linha[] {
  return m.linhas.map((l, i) => ({
    id: `conferido-${i}`, incluir: true, moodle: false, legado: false, calculada: false, periodo: l.periodo, semestre: l.semestre, semTxt: l.semestre ? `${l.semestre}° Semestre` : '',
    disciplina: l.disciplina, docente: acharNaMatriz(l.disciplina, l.semestre, MATRIZ_DIREITO)?.docente ?? '', ch: l.ch, freq: l.freq, media: l.media, sit: l.sit,
  }))
}

const sa = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const SIT = (s: string | null): string | null => (/^aprovad/i.test(s ?? '') ? 'AP' : /^reprovad/i.test(s ?? '') ? 'RM' : /cursand/i.test(s ?? '') ? 'CURS' : /aproveit/i.test(s ?? '') ? 'AE' : null)
const brData = (d?: string | null) => { const m = (d ?? '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? `${m[3]}/${m[2]}/${m[1]}` : '' }
const cpfMasc = (v?: string | null) => { const d = (v ?? '').replace(/\D/g, ''); return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d\d)/, '$1.$2.$3-$4') : (v ?? '') }
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function montarLinhas(itens: ItemOrigem[], tipo: ModeloHistorico['tipo'], ead: boolean): Linha[] {
  const matriz = tipo === 'direito' ? MATRIZ_DIREITO : tipo === 'teologia' ? MATRIZ_TEOLOGIA : []
  const porChave = new Map<string, Linha>()
  const semNota = new Map<string, { it: ItemOrigem; l: LinhaOrigem; pn: number | null }>()
  const alt = new Map<string, string>() // nota de disciplina ainda "cursando" no Sponte atual, para o aviso de revisão
  for (const it of itens) {
    const pn = it.aba.match(/^P(\d+)$/i)
    for (const l of it.linhas) {
      const sit = SIT(l.situacao)
      // só o que foi realmente cursado e tem nota (aproveitamento de estudos não tem nota)
      // nota final: a média; sem ela (disciplina fechada no Sponte guarda só a nota lançada), a última nota
      const nota = (l.media ?? '').trim() || (l.notas ?? '').split(' · ').filter(Boolean).pop() || ''
      if (sit === 'CURS' && nota) { const mc = matriz.length ? acharNaMatriz(l.disciplina, pn ? Number(pn[1]) : null, matriz) : null; alt.set(mc ? mc.nome : sa(l.disciplina), nota) }
      const mat = matriz.length ? acharNaMatriz(l.disciplina, pn ? Number(pn[1]) : null, matriz) : null
      // Direito: só entra o que está no modelo oficial; atividade complementar vai só no rodapé, nunca na grade
      if (/atividades? complementar/i.test(l.disciplina) || (tipo === 'direito' && !mat)) continue
      // inscrita mas sem nota nem resultado (e fora da matriz, que já entra inteira como "a cursar"): consta no histórico em branco
      if (!sit && (!nota || Number(nota.replace(',', '.')) === 0) && !l.moodle && !mat && !ehOptativa(l.disciplina)) { const ch0 = sa(l.disciplina); if (!semNota.has(ch0)) semNota.set(ch0, { it, l, pn: pn ? Number(pn[1]) : null }); continue }
      // situação oficial do Sponte (aprovado/reprovado) vale mesmo sem nota lançada (ex.: TCC); calculada, Moodle e histórico anterior precisam de nota
      const oficialSemNota = !nota && (sit === 'AP' || sit === 'RM') && !l.moodle && !l.calculada && !l.legado
      if (!sit || sit === 'CURS' || (sit !== 'AE' && !nota && !oficialSemNota)) continue
      if (ehOptativa(l.disciplina) && !mat) continue
      // reprovação de disciplina que não é da matriz (optativa sem o nome, duplicata com outro nome): não entra
      if (matriz.length && !mat && sit === 'RM') continue
      const chave = mat ? mat.nome : sa(l.disciplina)
      const semNum = mat?.semestre ?? (pn ? Number(pn[1]) : null)
      const ch = ead && mat?.ead?.ch != null ? mat.ead.ch : mat?.ch
      const nova: Linha = {
        id: `${it.aba}|${l.chave}`, incluir: true, moodle: l.moodle, legado: !!l.legado, periodo: it.semestre ?? '', semestre: semNum, semTxt: semNum ? `${semNum}° Semestre` : /^geral$/i.test(it.aba) ? '' : it.aba,
        disciplina: tipo === 'teologia' ? (mat?.nome ?? l.disciplina) : (mat?.nome ?? l.disciplina).toUpperCase(),
        docente: (ead && mat?.ead?.docente) || mat?.docente || '', ch: ch != null ? String(ch) : '',
        freq: sit === 'AP' || sit === 'RM' ? 'FS' : '', media: nota, sit, calculada: !!l.calculada,
      }
      if (l.legado && l.calculada) nova.revisar = 'Sem linha final no histórico anterior: nota calculada pelas avaliações (Prime/Sponte antigo) e situação presumida Aprovado. Confira.'
      const antiga = porChave.get(chave)
      // mesma disciplina em várias origens: vale a oficial (Sponte), depois o histórico anterior (Prime/Sponte antigo), depois o Moodle; entre iguais, a aprovada
      const peso = (x: { moodle: boolean; calculada: boolean; legado: boolean; sit: string }) => (x.moodle || x.calculada ? 0 : x.legado ? 0.5 : 2) + (x.sit === 'AP' ? 3 : 0)
      const melhor = !antiga || peso({ moodle: l.moodle, calculada: !!l.calculada, legado: !!l.legado, sit }) > peso({ moodle: antiga.moodle, calculada: antiga.calculada, legado: antiga.legado, sit: antiga.sit })
      // empate entre origens: vale o período mais antigo (quando cursou de fato)
      const empate = !!antiga && peso({ moodle: l.moodle, calculada: !!l.calculada, legado: !!l.legado, sit }) === peso({ moodle: antiga.moodle, calculada: antiga.calculada, legado: antiga.legado, sit: antiga.sit }) && !!nova.periodo && !!antiga.periodo && nova.periodo < antiga.periodo
      if (melhor || empate) porChave.set(chave, nova)
    }
  }
  semNota.forEach(({ it, l, pn }, k) => {
    if (porChave.has(k)) return
    porChave.set(k, { id: `${it.aba}|${l.chave}`, incluir: true, moodle: false, legado: !!l.legado, periodo: '', semestre: pn, semTxt: pn ? `${pn}° Semestre` : /^geral$/i.test(it.aba) ? '' : it.aba,
      disciplina: tipo === 'teologia' ? l.disciplina : l.disciplina.toUpperCase(), docente: '', ch: '', freq: '', media: '', sit: '', calculada: false,
      revisar: 'Inscrito(a) nesta disciplina, mas sem nota nem resultado registrados. Confira se deve constar e preencha C.H., docente e resultado.' })
  })
  const lista = [...porChave.values()]
  // período só com o ano ("2022") adota o ano.semestre das outras disciplinas do mesmo semestre ("2022.1"); sem nenhum, deduz pela sequência (2022.1 -> 2022.2)
  const proximo = (p: string) => { const [a, s] = p.split('.').map(Number); return s === 1 ? `${a}.2` : `${a + 1}.1` }
  const dom = new Map<number, string>()
  const cont = new Map<number, Map<string, number>>()
  for (const l of lista) if (l.semestre != null && /^\d{4}\.\d$/.test(l.periodo)) { const m = cont.get(l.semestre) ?? new Map(); m.set(l.periodo, (m.get(l.periodo) ?? 0) + 1); cont.set(l.semestre, m) }
  cont.forEach((m, n) => dom.set(n, [...m].sort((a, b) => b[1] - a[1])[0][0]))
  const sems = [...new Set(lista.map((l) => l.semestre).filter((x): x is number => x != null))].sort((a, b) => a - b)
  for (const n of sems) if (!dom.has(n) && dom.has(n - 1)) dom.set(n, proximo(dom.get(n - 1)!))
  // período só com o ano: se o Moodle tem a disciplina naquele ano, usa o semestre do nome do curso dele ("... - 2025.2 - P1 - ...")
  const moodlePer = new Map<string, Set<string>>()
  for (const it of itens) if (it.semestre && /^\d{4}\.\d$/.test(it.semestre)) for (const x of it.linhas) if (x.moodle) { const k = sa(x.disciplina); moodlePer.set(k, (moodlePer.get(k) ?? new Set()).add(it.semestre)) }
  for (const l of lista) {
    if (!/^\d{4}$/.test(l.periodo)) continue
    const cand = [...(moodlePer.get(sa(l.disciplina)) ?? [])].filter((x) => x.startsWith(l.periodo)).sort()
    if (cand.length) l.periodo = cand[cand.length - 1]
  }
  for (const l of lista) {
    if (/^\d{4}$/.test(l.periodo) && l.semestre != null) { const d = dom.get(l.semestre); if (d && d.startsWith(l.periodo)) l.periodo = d }
    const n = Number(l.media.replace(',', '.'))
    if (l.sit === 'RM' && Number.isFinite(n) && n >= 7) {
      const a = alt.get(sa(l.disciplina)) ?? [...alt].find(([k]) => sa(k) === sa(l.disciplina))?.[1]
      l.revisar = `Reprovado com média 7 ou mais: confira (pode ter sido refeita ou ser reprovação por falta).${a ? ` O Sponte atual registra nota ${a} (ainda "cursando").` : ''}`
    }
  }
  return lista.sort((a, b) => (a.semestre ?? 99) - (b.semestre ?? 99) || a.semTxt.localeCompare(b.semTxt) || a.periodo.localeCompare(b.periodo) || a.disciplina.localeCompare(b.disciplina))
}

const fmtNota = (v: string) => { const n = Number(v.replace(',', '.')); return v.trim() && Number.isFinite(n) ? (n >= 10 ? '10' : (Math.round(n * 10) / 10).toFixed(1).replace('.', ',')) : v.trim() }
/** Pós com modelo da secretaria (TNT, MIS, LC, CP): só as disciplinas da matriz que o aluno cursou com resultado; reprovada entra desmarcada. A ordem é a do modelo. */
export function montarLinhasPos(itens: ItemOrigem[], sigla?: SiglaPos): Linha[] {
  const M = sigla ? MATRIZES_POS[sigla] : null
  const bonito = (t: string) => { const x = t.replace(/^\s*(\d{4}\.\d\s*-\s*)?\d{1,2}\s+/, '').trim(); return x === x.toUpperCase() ? x.toLowerCase().replace(/(^|[\s(-])(\S)/g, (_, a, c) => a + c.toUpperCase()).replace(/\b(Da|De|Do|Das|Dos|E|Em|Para|Com|Ao|Aos|À|A|O|Na|No|Um|Uma)\b(?!$)/g, (w) => w.toLowerCase()).replace(/^./, (c) => c.toUpperCase()) : x }
  const porChave = new Map<string, Linha>()
  const peso = (x: { moodle: boolean; calculada: boolean; legado: boolean; sit: string }) => (x.moodle || x.calculada ? 0 : x.legado ? 0.5 : 2) + (x.sit === 'AP' ? 3 : 0)
  for (const it of itens) for (const l of it.linhas) {
    if (!sigla && /^\s*(\d+\s+)?introdu[cç][aã]o ao ead/i.test(l.disciplina.replace(/^\d{4}\.\d\s*-\s*/, ''))) continue
    const mat = sigla ? acharNaMatrizPos(sigla, l.disciplina) : { nome: bonito(l.disciplina), docente: '', titulacao: '', ch: 0 }; if (!mat) continue
    const chave = sigla ? mat.nome : normNomePos(l.disciplina)
    let sit = SIT(l.situacao)
    const nota = (l.media ?? '').trim() || (l.notas ?? '').split(' · ').filter(Boolean).pop() || ''
    // pós: o curso do Moodle não tem data de término; 100% assistido com nota vale como disciplina concluída (aprovado pela média 7,0)
    let calc = !!l.calculada
    if (!sit && l.moodle && nota && (/conclu/i.test(l.situacao ?? '') || Number((l.situacao ?? '').match(/(\d+)%/)?.[1] ?? 0) >= 100)) { const n = Number(nota.replace(',', '.')); if (Number.isFinite(n)) { sit = n >= 7 ? 'AP' : 'RM'; calc = true } }
    if (sit !== 'AP' && sit !== 'RM') continue
    if (!nota && (sit !== 'AP' || l.moodle || calc || l.legado)) continue
    const idx = M ? M.disciplinas.indexOf(mat as any) : (ordemAba(it.aba) * 100 + (Number((l.disciplina.match(/^(?:\d{4}\.\d\s*-\s*)?(\d{1,2})\s/) ?? [])[1]) || 50))
    const nova: Linha = { id: `${it.aba}|${l.chave}`, incluir: sit === 'AP', moodle: l.moodle, legado: !!l.legado, calculada: calc, periodo: it.semestre ?? '', semestre: idx + 1, semTxt: '',
      disciplina: mat.nome, docente: mat.docente, titulacao: mat.titulacao, ch: mat.ch ? String(mat.ch) : '', freq: '', media: fmtNota(nota), sit }
    if (sit === 'RM') nova.revisar = 'Reprovado nesta disciplina: não entra no desempenho a menos que você marque (confira se foi refeita).'
    const antiga = porChave.get(chave)
    const pn = peso({ moodle: l.moodle, calculada: calc, legado: !!l.legado, sit }), pa = antiga ? peso({ moodle: antiga.moodle, calculada: antiga.calculada, legado: antiga.legado, sit: antiga.sit }) : -1
    if (!antiga || pn > pa) porChave.set(chave, nova)
  }
  return [...porChave.values()].sort((a, b) => (a.semestre ?? 9999) - (b.semestre ?? 9999) || a.disciplina.localeCompare(b.disciplina))
}

/**
 * Disciplinas que o aluno está cursando agora (situação "Cursando" no Sponte atual, sem nota), só do período mais avançado.
 * Entram com a sigla CURS; disciplina que já tem resultado no histórico não é repetida. No histórico conferido à mão, a linha em branco
 * da matriz vira CURS.
 */
export function comCursando(base: Linha[], itens: ItemOrigem[], tipo: ModeloHistorico['tipo'], ead: boolean): Linha[] {
  const matriz = tipo === 'direito' ? MATRIZ_DIREITO : tipo === 'teologia' ? MATRIZ_TEOLOGIA : []
  const cands: { pn: number | null; aba: string; periodo: string; disciplina: string; chave: string; mat: ReturnType<typeof acharNaMatriz> | null }[] = []
  for (const it of itens) {
    const pn = it.aba.match(/^P(\d+)$/i)
    for (const l of it.linhas) {
      if (l.moodle || l.legado || SIT(l.situacao) !== 'CURS') continue
      const n = pn ? Number(pn[1]) : null
      const mat = matriz.length ? acharNaMatriz(l.disciplina, n, matriz) : null
      if ((ehOptativa(l.disciplina) && !mat) || (tipo === 'direito' && !mat) || /atividades? complementar/i.test(l.disciplina)) continue
      cands.push({ pn: n, aba: it.aba, periodo: it.semestre ?? '', disciplina: l.disciplina, chave: mat ? mat.nome : sa(l.disciplina), mat })
    }
  }
  const maior = Math.max(-1, ...cands.map((c) => c.pn ?? -1))
  const atuais = cands.filter((c) => (c.pn ?? -1) === maior)
  const out = base.map((l) => ({ ...l }))
  const chaveDe = (l: Linha) => (matriz.length ? acharNaMatriz(l.disciplina, l.semestre, matriz)?.nome : null) ?? sa(l.disciplina)
  for (const c of atuais) {
    const existente = out.find((l) => chaveDe(l) === c.chave)
    if (existente) { if (!existente.sit && !existente.media.trim()) { existente.sit = 'CURS'; existente.freq = ''; existente.periodo = existente.periodo || c.periodo } continue }
    const ch = ead && c.mat?.ead?.ch != null ? c.mat.ead.ch : c.mat?.ch
    const semNum = c.mat?.semestre ?? c.pn ?? null
    out.push({
      id: `cursando|${c.chave}`, incluir: true, moodle: false, legado: false, calculada: false, periodo: c.periodo, semestre: semNum, semTxt: semNum ? `${semNum}° Semestre` : /^geral$/i.test(c.aba) ? '' : c.aba,
      disciplina: tipo === 'teologia' ? (c.mat?.nome ?? c.disciplina) : (c.mat?.nome ?? c.disciplina).toUpperCase(),
      docente: (ead && c.mat?.ead?.docente) || c.mat?.docente || '', ch: ch != null ? String(ch) : '', freq: '', media: '', sit: 'CURS',
    })
  }
  return out
}

/** Optativa ou seminário vocacional: no histórico de Teologia vão para uma seção separada. */
export const ehOptSem = (d: string) => /^semin[aá]rio/i.test(d) || ehOptativa(d)
const MAX_SEMINARIOS = 6
/** Teologia e Direito: marca optativas e seminários (seção própria no PDF), tira os não cursados e deixa marcados só os MAX_SEMINARIOS seminários de melhor nota (os demais ficam desmarcados na prévia). `limitar=false` (histórico de Direito conferido à mão) mantém todos os cursados. */
export function separarOptativas(base: Linha[], tipo: ModeloHistorico['tipo'], limitar = true): Linha[] {
  if (tipo !== 'teologia' && tipo !== 'direito') return base
  const nota = (l: Linha) => { const n = Number(l.media.replace(',', '.')); return l.media.trim() && Number.isFinite(n) ? n : -1 }
  const cursada = (l: Linha) => !!l.sit && l.sit !== 'A CURSAR'
  const opt = base.filter((l) => ehOptSem(l.disciplina) && cursada(l)).map((l) => ({ ...l, opt: true, semestre: null, semTxt: '', ch: l.ch || (/^semin/i.test(l.disciplina) ? '20' : '') }))
  const demais = base.filter((l) => !ehOptSem(l.disciplina))
  const sems = opt.filter((l) => /^semin/i.test(l.disciplina)).sort((a, b) => (l2(b) - l2(a)) || nota(b) - nota(a) || a.disciplina.localeCompare(b.disciplina))
  function l2(l: Linha) { return l.sit === 'CURS' ? 0 : 1 } // seminário em andamento não concorre com os concluídos
  const mantidos = new Set((limitar ? sems.slice(0, MAX_SEMINARIOS) : sems).map((l) => l.id))
  return [...demais, ...opt.map((l) => (/^semin/i.test(l.disciplina) && !mantidos.has(l.id) ? { ...l, incluir: false } : l))]
}

/** Histórico completo: toda disciplina da matriz que o aluno ainda não cursou entra em branco (sem período, nota e situação), para ele ver o que falta. */
export function comPendentes(base: Linha[], tipo: ModeloHistorico['tipo'], ead: boolean, ingresso = ''): Linha[] {
  const matriz = tipo === 'direito' ? MATRIZ_DIREITO : tipo === 'teologia' ? MATRIZ_TEOLOGIA : []
  if (!matriz.length) return base
  const tem = new Map<string, number>()
  for (const l of base) { const k = acharNaMatriz(l.disciplina, l.semestre, matriz)?.nome ?? sa(l.disciplina); tem.set(k, (tem.get(k) ?? 0) + 1) }
  // período previsto das pendentes: segue a sequência do aluno (o período dominante de cada semestre, contado a partir do mais avançado)
  const soma = (p: string, n: number) => { const [a, sm] = p.split('.').map(Number); const i = a * 2 + (sm - 1) + n; return `${Math.floor(i / 2)}.${(i % 2) + 1}` }
  const cont = new Map<number, Map<string, number>>()
  for (const l of base) if (l.semestre != null && /^\d{4}\.\d$/.test(l.periodo) && (l.sit === 'AP' || l.sit === 'RM' || l.sit === 'CURS')) { const m2 = cont.get(l.semestre) ?? new Map(); m2.set(l.periodo, (m2.get(l.periodo) ?? 0) + 1); cont.set(l.semestre, m2) }
  const tot = (m2: Map<string, number>) => [...m2.values()].reduce((x, y) => x + y, 0)
  const ancora = [...cont].filter(([, m2]) => tot(m2) >= 3).sort((a, b) => b[0] - a[0])[0] ?? [...cont].sort((a, b) => tot(b[1]) - tot(a[1]))[0] ?? (/^\d{4}\.\d$/.test(ingresso) ? ([1, new Map([[ingresso, 1]])] as [number, Map<string, number>]) : undefined)
  const prever = (sem: number) => (ancora ? soma([...ancora[1]].sort((a, b) => b[1] - a[1])[0][0], sem - ancora[0]) : '')
  const out = base.map((l) => (!l.sit && !l.periodo && l.semestre != null && !l.manual && ancora ? { ...l, periodo: prever(l.semestre) } : l))
  for (const m of matriz) {
    if (ehOptSem(m.nome)) continue // optativas e seminários só aparecem se o aluno cursou (seção própria)
    const n = tem.get(m.nome) ?? 0
    if (n > 0) { tem.set(m.nome, n - 1); continue }
    const ch = ead && m.ead?.ch != null ? m.ead.ch : m.ch
    out.push({ id: `pendente|${m.semestre}|${m.nome}`, incluir: true, moodle: false, legado: false, calculada: false, periodo: prever(m.semestre), semestre: m.semestre, semTxt: `${m.semestre}° Semestre`,
      disciplina: tipo === 'teologia' ? m.nome : m.nome.toUpperCase(), docente: (ead && m.ead?.docente) || m.docente || '', ch: String(ch), freq: '', media: '', sit: 'A CURSAR' })
  }
  return out.map((l) => (!l.sit && !l.media.trim() && !l.manual ? { ...l, sit: 'A CURSAR' } : l))
}

export const ordenarLinhas = (ls: Linha[]) => [...ls].sort((a, b) => (a.semestre ?? 99) - (b.semestre ?? 99) || (a.periodo ? 0 : 1) - (b.periodo ? 0 : 1) || a.periodo.localeCompare(b.periodo) || a.disciplina.localeCompare(b.disciplina))

function html(tipo: ModeloHistorico['tipo'], d: { curso: string; natural: string; nome: string; nasc: string; nac: string; rg: string; mat: string; cpf: string; ano: string; realizado: string; forma: string; periodoCurso: string; emCurso?: string; ativ: string; total: string; cra: string; enade: string; conclusao: string; colacao: string; expedicao: string; mostrarMedia: boolean; nacDir?: string; comNac?: boolean; comNatural?: boolean; cargaCurso?: string }, linhas: Linha[], rodape = '') {
  const hoje = new Date()
  if (tipo === 'pos') return htmlPos(d, linhas, rodape)
  if (tipo !== 'direito') return htmlTeologia(d, linhas, hoje, rodape)
  const opts = linhas.filter((l) => l.opt).sort((a, b) => (Number(b.media.replace(',', '.')) || 0) - (Number(a.media.replace(',', '.')) || 0) || a.disciplina.localeCompare(b.disciplina))
  linhas = linhas.filter((l) => !l.opt)
  const linhaDir = (l: Linha, sem: string) => `<tr><td class="c">${esc(l.periodo)}</td><td class="c sm">${sem}</td><td><b>${esc(l.disciplina.toUpperCase())}</b>${l.docente ? `<div class="doc">${esc(l.docente)}</div>` : ''}</td><td class="c">${esc(l.ch)}</td><td class="c">${esc(l.freq)}</td><td class="c">${d.mostrarMedia ? esc(l.media) : ''}</td><td class="c">${esc(l.sit)}</td></tr>`
  const rowsOpt = opts.length ? `<tr><td class="sec" colspan="7">OPTATIVAS E SEMINÁRIOS</td></tr>${opts.map((l) => linhaDir(l, '')).join('')}` : ''
  const rows = linhas.map((l) => `<tr><td class="c">${esc(l.periodo)}</td><td class="c sm">${l.semestre ? `${l.semestre}° Semestre` : esc(l.semTxt)}</td><td><b>${esc(l.disciplina.toUpperCase())}</b>${l.docente ? `<div class="doc">${esc(l.docente)}</div>` : ''}</td><td class="c">${esc(l.ch)}</td><td class="c">${esc(l.freq)}</td><td class="c">${d.mostrarMedia ? esc(l.media) : ''}</td><td class="c">${esc(l.sit)}</td></tr>`).join('') + rowsOpt
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Histórico acadêmico - ${esc(d.nome)}</title><style>
@page{size:A4;margin:14mm 12mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;font-size:10.5px;color:#000;margin:0}
.t{text-align:center}.t h1{font-size:15px;margin:6px 0 2px}.t p{margin:1px 0;font-size:10px}.h2{text-align:center;font-weight:700;text-decoration:underline;font-size:13px;margin:12px 0 10px}
table{width:100%;border-collapse:collapse;margin-bottom:10px}td,th{border:1px solid #000;padding:2px 5px;vertical-align:middle}th{background:#fff}.sec{font-weight:700}.c{text-align:center}.sm{font-size:9px}.doc{font-size:9.5px;margin-top:2px}
tr{page-break-inside:avoid}.cab img{height:62px}.nb td{border:none}
</style></head><body>
<div class="cab"><img src="${location.origin}/email/logo-ficv.png" alt="FICV"></div>
<div class="t"><h1>FACULDADE INTERNACIONAL CIDADE VIVA</h1><p>Rua Luzia Simões Bertolini, nº 100, Aeroclube, João Pessoa/PB, Brasil - CEP: 58036-630</p><p>(83) 3041-7471</p><p>Credenciada pela Portaria MEC nº 35 de 18 de janeiro de 2018, D.O.U. nº 14, Seção 1, pág. 16, publicado em 19/01/2018.</p></div>
<div class="h2">HISTÓRICO ACADÊMICO</div>
<table><tr><td class="sec" colspan="3">IDENTIFICAÇÃO</td></tr><tr><td colspan="3">Nome do aluno: ${esc(d.nome)}</td></tr><tr><td>Data de nascimento: ${esc(d.nasc)}</td>${(() => { const ex = [...(d.comNac ? [`Nacionalidade: ${d.nacDir ?? ''}`] : []), ...(d.comNatural === false ? [] : [`Naturalidade: ${d.natural}`])]; return ex.length === 2 ? `<td>${esc(ex[0])}</td><td>${esc(ex[1])}</td>` : `<td colspan="2">${esc(ex[0] ?? '')}</td>` })()}</tr><tr><td>R.G: ${esc(d.rg)}</td><td>Nº matrícula: ${esc(d.mat)}</td><td>CPF: ${esc(d.cpf)}</td></tr></table>
<table><tr><td class="sec" colspan="2">PROCESSO SELETIVO</td></tr><tr><td>Ano/Semestre: ${esc(d.ano)}</td><td>Realizado em: ${esc(d.realizado)}</td></tr><tr><td colspan="2">Forma de Ingresso: ${esc(d.forma)}</td></tr></table>
<table><tr><td class="sec" colspan="2">CURSO</td></tr><tr><td>Curso: ${esc(d.curso)}</td><td>Período de realização do curso: ${esc(d.periodoCurso)}</td></tr>${d.emCurso?.trim() ? `<tr><td colspan="2">Período em curso: ${esc(d.emCurso)}</td></tr>` : ''}</table>
<table><tr><td class="sec" colspan="7">DISCIPLINAS</td></tr><tr><th style="width:9%">Período</th><th style="width:11%">Semestre</th><th>Disciplina</th><th style="width:6%">C.H.</th><th style="width:6%">Freq.</th><th style="width:7%">Média</th><th style="width:9%">Sit.</th></tr>${rows}
${d.ativ.trim() ? `<tr><td colspan="4" class="c"><b>Atividades Complementares:</b></td><td colspan="3" class="c">${esc(d.ativ)}</td></tr>` : ''}<tr><td colspan="4" class="c"><b>Total de Horas-Aula:</b></td><td colspan="3" class="c">${esc(d.total)}</td></tr><tr><td colspan="4" class="c"><b>Coeficiente de Rendimento (C.R.A):</b></td><td colspan="3" class="c">${esc(d.cra)}</td></tr></table>
<table><tr><td class="sec" colspan="5">LEGENDA</td></tr><tr><td><b>RF</b> - Reprovado(a) por falta</td><td><b>RM</b> - Reprovado(a) por média</td><td><b>MAT</b> - Matriculado(a)</td><td><b>A CURSAR</b> - Disciplina a cursar</td><td><b>CURS</b> - Cursando</td></tr><tr><td><b>FS</b> - Frequência Suficiente</td><td><b>FI</b> - Frequência Insuficiente</td><td><b>AP</b> - Aprovado(a)</td><td><b>AE</b> - Aproveitamento de Estudos</td><td><b>TRANC</b> - Trancado</td></tr>
<tr><td class="sec" colspan="5">OBSERVAÇÕES</td></tr><tr><td colspan="5"><b>Situação ENADE:</b> ${esc(d.enade)}</td></tr><tr><td colspan="5"><b>Data de Conclusão do curso:</b> ${esc(d.conclusao)}</td></tr><tr><td colspan="5"><b>Data de Colação de Grau:</b> ${esc(d.colacao)}</td></tr><tr><td colspan="5"><b>Data de Expedição do Diploma:</b> ${esc(d.expedicao)}</td></tr></table>
<p class="t" style="margin-top:18px">JOÃO PESSOA/PB, ${hoje.getDate()} de ${MESES[hoje.getMonth()]} de ${hoje.getFullYear()}</p>
${rodape}<script>window.onload=()=>setTimeout(()=>window.print(),400)</script></body></html>`
}

export function htmlPos(d: { curso: string; nome: string; cra: string; cargaCurso?: string; mostrarMedia: boolean }, linhas: Linha[], rodape = '') {
  const rows = linhas.map((l) => `<tr><td><b>${esc(l.disciplina.toUpperCase())}</b></td><td class="b">${esc(l.docente)}</td><td>${esc(l.titulacao ?? '')}</td><td class="c">${l.ch ? esc(l.ch) + 'h' : ''}</td><td class="c">${d.mostrarMedia ? esc(l.media) : ''}</td></tr>`).join('')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Desempenho acadêmico - ${esc(d.nome)}</title><style>
@page{size:A4 landscape;margin:8mm 12mm}*{box-sizing:border-box}body{font-family:Calibri,Arial,Helvetica,sans-serif;font-size:11px;color:#000;margin:0}
.cab{position:relative;height:96px}.cab img{height:92px}h1{position:absolute;left:0;right:0;top:36px;font-size:12px;text-align:center;text-decoration:underline;margin:0}
.id{display:flex;justify-content:space-between;font-size:12px;margin:6px 0 8px}.id p{margin:1px 0}
table{width:100%;border-collapse:collapse}td,th{border:1px solid #000;padding:3px 6px;vertical-align:middle}th{background:#d9d9d9;font-size:11px}.c{text-align:center}.b{vertical-align:bottom}tr{page-break-inside:avoid}
.end{font:10px Georgia,serif;color:#555;margin-top:14px;line-height:1.35}
</style></head><body>
<div class="cab"><img src="${location.origin}/documentos/logo-ficv-cinza.png" alt="FICV"><h1>DESEMPENHO ACADÊMICO</h1></div>
<div class="id"><div><p><b>Nome do(a) aluno(a):</b> ${esc(d.nome)}</p><p><b>Curso:</b> ${esc(d.curso)}</p></div><div><p><b>Carga horária do curso:</b> ${esc(d.cargaCurso ?? '')}</p><p><b>Coeficiente de Rendimento (C.R.A):</b> ${esc(d.cra)}</p></div></div>
<table><tr><th style="width:27%">Disciplina</th><th style="width:21%">Docente Responsável</th><th>Titulação/Instituição</th><th style="width:5%">C.H</th><th style="width:7%">Média Final</th></tr>${rows}</table>
<div class="end">Rua Luzia Simões Bertolini - 50<br>Aeroclube - João Pessoa - Paraíba<br>Cep: 58.036-630<br>Fone: +55 (83) 3246-7471</div>
${rodape}<script>window.onload=()=>setTimeout(()=>window.print(),400)</script></body></html>`
}

function htmlTeologia(d: { curso: string; natural: string; nome: string; nasc: string; nac: string; rg: string; mat: string; cpf: string; ano: string; realizado: string; forma: string; periodoCurso: string; emCurso?: string; ativ: string; total: string; cra: string; enade: string; conclusao: string; colacao: string; expedicao: string; mostrarMedia: boolean }, linhas: Linha[], hoje: Date, rodape = '') {
  const opts = linhas.filter((l) => l.opt).sort((a, b) => (Number(b.media.replace(',', '.')) || 0) - (Number(a.media.replace(',', '.')) || 0) || a.disciplina.localeCompare(b.disciplina))
  linhas = linhas.filter((l) => !l.opt)
  const rows = linhas.map((l) => `<tr><td class="c">${esc(l.periodo)}</td><td class="c sm">${esc(l.semTxt.replace('° Semestre', 'º Sem'))}</td><td><b>${esc(l.disciplina.toUpperCase())}</b>${l.docente ? `<div class="doc">${esc(l.docente)}</div>` : ''}</td><td>${l.ch ? esc(l.ch) + 'h/a' : ''}</td><td class="c">${esc(l.freq)}</td><td class="c">${d.mostrarMedia ? esc(l.media) : ''}</td><td class="c">${esc(l.sit)}</td></tr>`).join('')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Histórico escolar - ${esc(d.nome)}</title><style>
@page{size:A4;margin:14mm 12mm}*{box-sizing:border-box}body{font-family:Calibri,Arial,Helvetica,sans-serif;font-size:11px;color:#000;margin:0}
.t{text-align:center}.t p{margin:1px 0;font-size:11px}.h2{text-align:center;text-decoration:underline;font-size:14px;margin:12px 0 10px}
table{width:100%;border-collapse:collapse;margin-bottom:10px}td,th{border:1px solid #888;padding:2px 5px;vertical-align:middle}th{background:#eee;font-weight:400}.sec{text-align:center;background:#eee}.c{text-align:center}.sm{font-size:10px}.doc{font-size:10.5px;margin-top:1px}
tr{page-break-inside:avoid}.cab img{height:62px}
</style></head><body>
<div class="cab"><img src="${location.origin}/email/logo-ficv.png" alt="FICV"></div>
<div class="t"><p style="font-size:13px">FACULDADE INTERNACIONAL CIDADE VIVA</p><p>Rua Luzia Simões Bartolini, nº 50, Aeroclube, João Pessoa/PB, Brasil – CEP: 58.036-630</p><p>+55 83 3246-7471 | ficv.edu.br</p><p>Credenciada pela Portaria MEC nº 35 de 18 de janeiro de 2018,</p><p>D.O.U. nº 14, Seção 1, pág. 16, publicado em 19/01/2018.</p></div>
<div class="h2">HISTÓRICO ESCOLAR</div>
<table><tr><td class="sec" colspan="3">IDENTIFICAÇÃO DO(A) ALUNO(A)</td></tr><tr><td colspan="3">Nome do(a) aluno(a): ${esc(d.nome)}</td></tr><tr><td>Data de nascimento: ${esc(d.nasc)}</td><td>Naturalidade: ${esc(d.natural)}</td><td>Nacionalidade: ${esc(d.nac)}</td></tr><tr><td>R.G: ${esc(d.rg)}</td><td>Nº da matrícula: ${esc(d.mat)}</td><td>CPF: ${esc(d.cpf)}</td></tr></table>
<table><tr><td colspan="2" style="background:#eee">PROCESSO SELETIVO</td></tr><tr><td>Ano/Semestre: ${esc(d.ano)}</td><td>Realizado em: ${esc(d.realizado)}</td></tr><tr><td colspan="2">Forma de Ingresso: ${esc(d.forma)}</td></tr></table>
<table><tr><td colspan="2" style="background:#eee">CURSO</td></tr><tr><td>Curso: ${esc(d.curso)}</td><td>Período de realização do curso: ${esc(d.periodoCurso)}</td></tr>${d.emCurso?.trim() ? `<tr><td colspan="2">Período em curso: ${esc(d.emCurso)}</td></tr>` : ''}</table>
<table><tr><td class="sec" colspan="7">DISCIPLINAS</td></tr><tr><th style="width:8%">Período</th><th style="width:9%">Semestre</th><th>Disciplina<br>Docente/Titulação</th><th style="width:8%">C. H.</th><th style="width:6%">Freq.</th><th style="width:7%">Média</th><th style="width:9%">Sit.</th></tr>${rows}
${opts.length ? `<tr><td class="sec" colspan="7">OPTATIVAS E SEMINÁRIOS</td></tr>${opts.map((l) => `<tr><td class="c">${esc(l.periodo)}</td><td class="c sm"></td><td><b>${esc(l.disciplina.toUpperCase())}</b>${l.docente ? `<div class="doc">${esc(l.docente)}</div>` : ''}</td><td>${l.ch ? esc(l.ch) + 'h/a' : ''}</td><td class="c">${esc(l.freq)}</td><td class="c">${d.mostrarMedia ? esc(l.media) : ''}</td><td class="c">${esc(l.sit)}</td></tr>`).join('')}` : ''}
${d.ativ.trim() ? `<tr><td colspan="4" class="c">Atividades Complementares:</td><td colspan="3" class="c">${esc(d.ativ)}</td></tr>` : ''}<tr><td colspan="4" class="c">Total de Horas-Aula:</td><td colspan="3" class="c">${esc(d.total)}</td></tr><tr><td colspan="4" class="c">Coeficiente de Rendimento (C.R.A):</td><td colspan="3" class="c">${esc(d.cra)}</td></tr></table>
<table><tr><td class="sec" colspan="5">LEGENDA</td></tr><tr><td>RF – Reprovado(a) por falta</td><td>RM – Reprovado(a) por média</td><td>MAT – Matriculado(a)</td><td>A CURSAR – Disciplina a cursar</td><td>CURS – Cursando</td></tr><tr><td>FS – Frequência Suficiente</td><td>FI – Frequência Insuficiente</td><td>AP – Aprovado(a)</td><td>AE – Aproveitamento de Estudos</td><td>TRANC – Trancado</td></tr>
<tr><td class="sec" colspan="5">OBSERVAÇÕES</td></tr><tr><td colspan="5">Situação ENADE: ${esc(d.enade)}</td></tr><tr><td colspan="5">Data de Conclusão do curso: ${esc(d.conclusao)}</td></tr><tr><td colspan="5">Data da Colação de Grau: ${esc(d.colacao)}</td></tr><tr><td colspan="5">Data da Expedição do Diploma: ${esc(d.expedicao)}</td></tr></table>
<p class="t" style="margin-top:18px">João Pessoa/PB, ${hoje.getDate()} de ${MESES[hoje.getMonth()]} de ${hoje.getFullYear()}.</p>
<p class="t" style="margin-top:50px">______________________________<br>Secretaria Acadêmica<br>Faculdade Internacional Cidade Viva</p>
${rodape}<script>window.onload=()=>setTimeout(()=>window.print(),400)</script></body></html>`
}

type Rascunho = { f: Record<string, any>; linhas: Linha[]; ead: boolean; usaManual: boolean }
/** Edições da secretaria ficam salvas por aluno e curso (ac_historico_rascunho) e voltam ao reabrir. */
export function HistoricoEscolar(props: { c: any; matriculas: any[]; itens: ItemOrigem[]; modelo: ModeloHistorico; manual?: HistoricoManual | null; onFechar: () => void }) {
  const alunoId = props.c?.aluno_id ?? null
  const q = useQuery({
    queryKey: ['historico-rascunho', alunoId, props.modelo.curso],
    enabled: alunoId != null,
    gcTime: 0,
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('historico_rascunho_ler', { p_aluno_id: alunoId, p_curso: props.modelo.curso }), 15000, 'Edições salvas')
      if (error) throw error
      return (data?.dados ?? null) as Rascunho | null
    },
  })
  if (alunoId != null && q.isLoading) return createPortal(<div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/60 text-sm text-white">Carregando…</div>, document.body)
  return <HistoricoEscolarEditor {...props} rascunho={q.data ?? null} />
}

function HistoricoEscolarEditor({ c, matriculas, itens, modelo, manual, onFechar, rascunho }: { c: any; matriculas: any[]; itens: ItemOrigem[]; modelo: ModeloHistorico; manual?: HistoricoManual | null; onFechar: () => void; rascunho: Rascunho | null }) {
  const { tipo } = modelo
  const chaveCurso = tipo === 'direito' ? /direito/i : tipo === 'teologia' ? /teologia/i : new RegExp(modelo.curso.replace(/[^\wÀ-ú]+/g, '.*'), 'i')
  const dir = matriculas.filter((m) => chaveCurso.test(`${m.curso ?? ''} ${m.nome_turma ?? ''}`)).map((m) => m.data_matricula).filter(Boolean).sort()
  const ing = dir[0] ? new Date(dir[0]) : null
  const ingPer = ing ? `${ing.getFullYear()}.${ing.getMonth() < 6 ? 1 : 2}` : ''
  const comFS = (ls: Linha[]) => ls.map((l) => (!l.freq && (l.sit === 'AP' || l.sit === 'RM') ? { ...l, freq: 'FS' } : l))
  const gerar = (usa: boolean, e: boolean) => tipo === 'pos' ? montarLinhasPos(itens, modelo.sigla) : comFS(separarOptativas(comPendentes(comCursando(usa && manual ? linhasDoManual(manual) : montarLinhas(itens, tipo, e), itens, tipo, e), tipo, e, ingPer), tipo, !(usa && manual)))
  const [ead, setEad] = useState(() => rascunho?.ead ?? (tipo === 'teologia' && !itens.some((i) => /pres/i.test(i.aba)) && !matriculas.some((m) => /teologia.*pres/i.test(`${m.nome_turma ?? ''}`) && !/ead/i.test(m.nome_turma ?? ''))))
  const [usaManual, setUsaManual] = useState(rascunho ? rascunho.usaManual : !!manual)
  const [linhas, setLinhas] = useState<Linha[]>(() => {
    const novas = gerar(rascunho ? rascunho.usaManual : !!manual, rascunho?.ead ?? ead)
    if (!rascunho) return novas
    // o que a secretaria editou vale; disciplina nova que apareceu depois entra; linha criada à mão é mantida
    const salvas = new Map(rascunho.linhas.map((l) => [l.id, l]))
    const base = novas.map((l) => { const sv = salvas.get(l.id); return sv ? { ...l, ...sv } : l })
    const ids = new Set(novas.map((l) => l.id))
    return [...base, ...rascunho.linhas.filter((l) => l.manual && !ids.has(l.id))]
  })
  const [origem, setOrigem] = useState<Map<string, { media: string; sit: string }>>(() => new Map(gerar(rascunho ? rascunho.usaManual : !!manual, rascunho?.ead ?? ead).map((l) => [l.id, { media: l.media, sit: l.sit }])))
  const refazer = (v: boolean, e: boolean) => { const n = gerar(v, e); setLinhas(n); setOrigem(new Map(n.map((l) => [l.id, { media: l.media, sit: l.sit }]))) }
  // Ano/Semestre do processo seletivo = primeiro período cursado (o mais antigo das disciplinas); sem período, cai na data da matrícula
  const primeiro = linhas.map((l) => l.periodo).filter((p) => /^\d{4}\.\d$/.test(p)).sort()[0]
  const [f, setF] = useState({
    curso: modelo.curso, natural: c?.cidade_natal ?? '', nome: c?.nome ?? '', nasc: brData(c?.data_nascimento), nac: 'Brasileiro(a)', rg: c?.rg ?? '', mat: c?.ra ?? '', cpf: cpfMasc(c?.cpf),
    ano: ing ? `${ing.getFullYear()}.${ing.getMonth() < 6 ? 1 : 2}` : '', realizado: '', forma: 'Seleção Simplificada', periodoCurso: '', emCurso: '',
    cargaCurso: modelo.sigla ? `${MATRIZES_POS[modelo.sigla].cargaCurso} horas` : '', ativ: '', cra: '', enade: 'Dispensado(a)', conclusao: '', colacao: '', expedicao: '', totalManual: '', mostrarMedia: true, nacDir: '', comNac: false, comNatural: true,
    ...(manual ? (() => { const k = manual.cabecalho
      // bloco IDENTIFICAÇÃO como está no docx: nome com acento, rótulo Nacionalidade e/ou Naturalidade conforme o arquivo
      const cel = (manual.cabecalho.identificacao ?? []).flat().map((t: string) => String(t))
      const val = (rot: string) => { const t = cel.find((x: string) => x.startsWith(`${rot}:`)); return t == null ? null : t.slice(rot.length + 1).trim() }
      const comNac = val('Nacionalidade') != null, comNatural = val('Naturalidade') != null || !comNac
      return {
      nome: k['Nome do aluno'] || (c?.nome ?? ''), nasc: val('Data de nascimento') ?? brData(c?.data_nascimento), rg: val('R.G') ?? (c?.rg ?? ''), mat: val('Nº matrícula') ?? (c?.ra ?? ''), cpf: val('CPF') ?? cpfMasc(c?.cpf),
      nacDir: val('Nacionalidade') ?? '', comNac, comNatural,
      natural: vazioManual(val('Naturalidade') ?? k['Naturalidade']), ano: vazioManual(k['Ano/Semestre']), realizado: vazioManual(k['Realizado em']), forma: vazioManual(k['Forma de Ingresso']) || 'Seleção Simplificada',
      periodoCurso: vazioManual(k['Período de realização do curso']), ativ: vazioManual(k['Atividades Complementares']), cra: '', enade: vazioManual(k['Situação ENADE']) || 'Dispensado(a)',
      conclusao: vazioManual(k['Data de Conclusão do curso']), colacao: vazioManual(k['Data de Colação de Grau']), expedicao: vazioManual(k['Data de Expedição do Diploma']), totalManual: vazioManual(k['Total de Horas-Aula']),
    } })() : {}),
    ...(primeiro ? { ano: primeiro } : {}),
    ...(rascunho?.f ?? {}),
  })
  const incl = linhas.filter((l) => l.incluir)
  const totalAuto = useMemo(() => String(incl.filter((l) => l.sit && l.sit !== 'CURS' && l.sit !== 'A CURSAR').reduce((s, l) => s + (Number(l.ch) || 0), 0) + (Number(f.ativ) || 0)), [incl, f.ativ])
  const total = f.totalManual || totalAuto
  // C.R.A = média das notas ponderada pela carga horária (todas as disciplinas com nota numérica; conferido contra o 9,1 do Felipe)
  const craAuto = useMemo(() => {
    let num = 0, den = 0
    for (const l of incl) { const n = Number(l.media.replace(',', '.')), ch = Number(l.ch); if (l.media.trim() && Number.isFinite(n) && ch > 0) { num += n * ch; den += ch } }
    return den ? (Math.round((num / den) * 10) / 10).toFixed(1).replace('.', ',') : ''
  }, [incl])
  const cra = f.cra || craAuto
  // período em curso: o(s) semestre(s) das disciplinas marcadas CURS (editável)
  const emCursoAuto = useMemo(() => {
    const cs = incl.filter((l) => l.sit === 'CURS')
    if (!cs.length) return ''
    const sems = [...new Set(cs.map((l) => l.semestre).filter((x): x is number => x != null))].sort((a, b) => a - b)
    const per = [...new Set(cs.map((l) => l.periodo).filter(Boolean))].join(', ')
    return `${sems.length ? sems.map((n) => `${n}° Semestre`).join(', ') : cs[0].semTxt}${per ? ` (${per})` : ''}`
  }, [incl])
  const emCurso = f.emCurso || emCursoAuto
  const set = (k: string, v: string | boolean) => setF((x) => ({ ...x, [k]: v }))
  const edit = (id: string, k: keyof Linha, v: string | boolean) => setLinhas((ls) => ls.map((l) => (l.id === id ? { ...l, [k]: v } : l)))
  const [salvo, setSalvo] = useState<'' | 'salvando' | 'salvo' | 'erro'>('')
  const tocou = useRef(false)
  useEffect(() => {
    if (!tocou.current) { tocou.current = true; return }
    if (c?.aluno_id == null) return
    setSalvo('salvando')
    const t = setTimeout(async () => {
      try {
        await supabase.auth.getSession()
        const { error } = await withTimeout(supabase.rpc('historico_rascunho_salvar', { p_aluno_id: c.aluno_id, p_curso: modelo.curso, p_dados: { f, linhas, ead, usaManual } }), 15000, 'Salvar edições')
        setSalvo(error ? 'erro' : 'salvo')
      } catch { setSalvo('erro') }
    }, 1200)
    return () => clearTimeout(t)
  }, [f, linhas, ead, usaManual])
  async function descartarEdicoes() {
    if (!window.confirm('Descartar as edições salvas e voltar ao que o sistema gera?')) return
    await supabase.auth.getSession()
    const { error } = await withTimeout(supabase.rpc('historico_rascunho_apagar', { p_aluno_id: c?.aluno_id, p_curso: modelo.curso }), 15000, 'Descartar edições')
    if (error) { showError(error.message); return }
    onFechar()
  }
  const adicionar = () => setLinhas((ls) => [...ls, { id: `manual-${Date.now()}`, manual: true, incluir: true, legado: false, moodle: false, semTxt: '', periodo: '', semestre: null, disciplina: '', docente: '', ch: '', freq: 'FS', media: '', sit: 'AP', calculada: false }])
  async function imprimir() {
    const w = window.open('', '_blank') // abre já, no clique, para o navegador não bloquear
    if (!w) { showError('O navegador bloqueou a janela. Libere pop-ups para este site.'); return }
    w.document.write('<p style="font-family:sans-serif;padding:24px">Gerando o documento com código de autenticidade…</p>')
    try {
      const ls = ordenarLinhas(incl)
      const dados = { ...f, total, cra, emCurso }
      const alteracoes = incl.flatMap((l) => { const o = origem.get(l.id); if (!o || l.manual) return []; const r: { disciplina: string; campo: string; de: string; para: string }[] = []; if (o.media !== l.media) r.push({ disciplina: l.disciplina, campo: 'média', de: o.media, para: l.media }); if (o.sit !== l.sit) r.push({ disciplina: l.disciplina, campo: 'situação', de: o.sit, para: l.sit }); return r })
      if (alteracoes.length) {
        await supabase.auth.getSession()
        const { error } = await withTimeout(supabase.rpc('historico_notas_registrar', { p_aluno_id: c?.aluno_id ?? null, p_curso: f.curso, p_alteracoes: alteracoes }), 15000, 'Registrar alterações')
        if (error) throw new Error(error.message)
      }
      const doc = await emitirDocumento({
        tipo: 'historico_escolar', alunoId: c?.aluno_id ?? null, alunoNome: f.nome, curso: f.curso,
        conteudo: { modelo: tipo, dados, ...(alteracoes.length ? { alteracoes } : {}), linhas: ls.map((l) => ({ ...(l.opt ? { optativa: true } : {}), periodo: l.periodo, semestre: l.semestre, disciplina: l.disciplina, docente: l.docente, ...(tipo === 'pos' ? { titulacao: l.titulacao ?? '' } : {}), ch: l.ch, freq: l.freq, media: f.mostrarMedia ? l.media : '', sit: l.sit })) },
      })
      const rodape = await rodapeAutenticidade(doc)
      w.document.open(); w.document.write(html(tipo, dados, ls, rodape)); w.document.close()
    } catch (e: any) {
      w.close(); showError(e?.message ?? 'Não foi possível gerar o documento.')
    }
  }
  const Inp = ({ k, rot, cls = '' }: { k: keyof typeof f; rot: string; cls?: string }) => (
    <label className={`block text-xs text-[var(--text-muted)] ${cls}`}>{rot}<input className={`${CAMPO} mt-0.5`} value={String(f[k])} onChange={(e) => set(k, e.target.value)} /></label>
  )
  return createPortal(
    <div className="fixed inset-0 z-[160] flex items-start justify-center overflow-y-auto bg-black/60 p-3 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <div className="relative w-full max-w-5xl space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-main,var(--bg-card))] p-4 shadow-2xl sm:p-5">
        <button type="button" onClick={onFechar} aria-label="Fechar" className="absolute right-3 top-3 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/10"><X className="h-5 w-5" /></button>
        <div>
          <h3 className="text-lg font-semibold text-[var(--text-main)]">{tipo === 'pos' ? 'Desempenho acadêmico' : 'Histórico escolar'} · {f.curso}</h3>
          <p className="text-xs text-[var(--text-muted)]">{tipo === 'pos' ? 'Modelo de Desempenho Acadêmico da pós (folha em paisagem). Entram as disciplinas do curso que o aluno cursou e foi aprovado; reprovadas aparecem desmarcadas. ' + (modelo.sigla ? 'Docente, titulação e C.H. vêm do modelo da secretaria. ' : 'Este curso não tem grade própria da secretaria: as disciplinas são as do aluno; preencha docente, titulação, C.H. e a carga horária do curso. ') : tipo === 'direito' ? 'Modelo de Direito da secretaria. ' : tipo === 'teologia' ? 'Modelo de Teologia da secretaria. ' : 'Layout do modelo de Teologia, com os dados do próprio aluno (C.H. e docente a preencher). '}{tipo !== 'pos' && 'Entram as disciplinas cursadas e com nota, mais as do período em curso (sigla CURS, sem nota e fora do total de horas). '}Confira e ajuste o que precisar antes de imprimir (inclusive média e situação): toda nota ou situação alterada aqui fica registrada com o nome de quem mudou e consta no documento emitido; o cadastro de notas do aluno não é alterado.</p>
        </div>
        {manual && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-[var(--text-main)]">
            <span>{usaManual ? <>Aberto com o histórico <b>conferido pela secretaria</b> ({manual.arquivo}), com todas as disciplinas do modelo. Docente e C.H. vêm da matriz quando faltam.</> : 'Mostrando o que o sistema gera pelos dados (não é o histórico conferido).'}</span>
            <button type="button" className="rounded-lg border border-[var(--border)] px-3 py-1 hover:bg-white/10" onClick={() => { const v = !usaManual; setUsaManual(v); refazer(v, ead) }}>{usaManual ? 'Ver o que o sistema gera' : 'Voltar ao conferido'}</button>
          </div>
        )}
        {tipo === 'pos' ? (
          <div className="glass-card grid gap-3 p-4 sm:grid-cols-4">
            <Inp k="nome" rot="Nome do aluno" cls="sm:col-span-2" /><Inp k="cargaCurso" rot="Carga horária do curso" /><Inp k="curso" rot="Curso" cls="sm:col-span-3" />
          </div>
        ) : (
        <div className="glass-card grid gap-3 p-4 sm:grid-cols-4">
          <Inp k="nome" rot="Nome do aluno" cls="sm:col-span-2" /><Inp k="nasc" rot="Data de nascimento" />{tipo !== 'direito' && <Inp k="nac" rot="Nacionalidade" />}{tipo === 'direito' && f.comNac && <Inp k="nacDir" rot="Nacionalidade" />}
          <Inp k="curso" rot="Curso" cls="sm:col-span-2" />{f.comNatural && <Inp k="natural" rot="Naturalidade" />}<Inp k="rg" rot="R.G" /><Inp k="mat" rot="Nº matrícula" /><Inp k="cpf" rot="CPF" /><Inp k="ano" rot="Processo seletivo: ano/semestre" />
          <Inp k="realizado" rot="Realizado em" /><Inp k="forma" rot="Forma de ingresso" /><Inp k="periodoCurso" rot="Período de realização do curso" cls="sm:col-span-2" />
          <label className="block text-xs text-[var(--text-muted)] sm:col-span-2">Período em curso (automático pelas disciplinas "Cursando": {emCursoAuto || '—'})<input className={`${CAMPO} mt-0.5`} value={f.emCurso} placeholder={emCursoAuto} onChange={(e) => set('emCurso', e.target.value)} /></label>
        </div>
        )}
        <div className="glass-card overflow-x-auto p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-[var(--text-main)]">Disciplinas ({incl.length} de {linhas.length})</p>
            {tipo === 'teologia' && (
              <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">Versão
                <select className={`${CAMPO} !w-auto`} value={ead ? 'ead' : 'pres'} onChange={(e) => { const v = e.target.value === 'ead'; setEad(v); refazer(usaManual, v) }}><option value="pres">Presencial</option><option value="ead">EAD</option></select>
              </label>
            )}
            <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]"><input type="checkbox" checked={f.mostrarMedia} onChange={(e) => set('mostrarMedia', e.target.checked)} />Mostrar a média (aparece no PDF)</label>
          </div>
          <div className="mb-2"><button type="button" onClick={adicionar} className="rounded-lg border border-[var(--border)] px-3 py-1 text-xs text-[var(--text-main)] hover:bg-white/10">+ Adicionar disciplina à mão</button> <span className="text-xs text-[var(--text-muted)]">para o que não está nos dados (optativas, núcleo, trilhas). Marque o semestre e o período.</span></div>
          {linhas.length === 0 && <p className="text-sm text-[var(--text-muted)]">Nenhuma disciplina do curso com resultado para listar.</p>}
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="w-8 py-1"></th><th className="px-2">Período</th><th className="px-2">Sem.</th><th className="px-2">Disciplina / docente</th><th className="px-2">C.H.</th><th className="px-2">Média</th><th className="px-2">Sit.</th></tr></thead>
            <tbody>
              {[...linhas].sort((a, b) => (a.opt ? 1 : 0) - (b.opt ? 1 : 0) || (a.semestre ?? 99) - (b.semestre ?? 99)).map((l, i) => (
                <tr key={l.id} className={`border-t border-[var(--border)] align-bottom ${i % 2 ? 'bg-[color-mix(in_srgb,var(--text-main)_7%,transparent)]' : ''} ${l.incluir ? '' : 'opacity-40'}`}>
                  <td className="align-top pb-2 pl-2 pr-1 pt-5"><input type="checkbox" checked={l.incluir} onChange={(e) => edit(l.id, 'incluir', e.target.checked)} /></td>
                  <td className="align-top px-2 py-2"><input className={`${CAMPO} !w-20 !h-10 !py-0`} value={l.periodo} onChange={(e) => edit(l.id, 'periodo', e.target.value)} /></td>
                  <td className="align-top px-2 py-2 text-xs leading-10 text-[var(--text-muted)]">{l.manual ? <input className={`${CAMPO} !w-12 !h-10 !py-0`} value={l.semestre ?? ''} onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, '')) || null; setLinhas((ls) => ls.map((x) => (x.id === l.id ? { ...x, semestre: n, semTxt: n ? `${n}° Semestre` : '' } : x))) }} /> : l.semestre ? `${l.semestre}°` : '—'}</td>
                  <td className="align-bottom px-2 py-2">{l.manual ? <input className={CAMPO} placeholder="Disciplina" value={l.disciplina} onChange={(e) => edit(l.id, 'disciplina', e.target.value.toUpperCase())} /> : <p className="font-bold uppercase leading-10 text-[var(--text-main)]">{l.disciplina}{l.opt && <span className="ml-1 rounded bg-sky-500/20 px-1 text-[11px] text-sky-600">optativas e seminários</span>}{l.revisar && <span title={l.revisar} className="ml-1 cursor-help rounded bg-amber-500/20 px-1 text-[11px] text-amber-600">⚠ revisar</span>}{l.calculada && <span className="ml-1 text-[11px] text-[var(--text-muted)]">· situação calculada</span>}</p>}
                    <input className={`${CAMPO} mt-1 !h-10 !py-0`} placeholder="Docente" value={l.docente} onChange={(e) => edit(l.id, 'docente', e.target.value)} />{tipo === 'pos' && <textarea rows={2} className={`${CAMPO} mt-1`} placeholder="Titulação/Instituição" value={l.titulacao ?? ''} onChange={(e) => edit(l.id, 'titulacao', e.target.value)} />}</td>
                  <td className="align-bottom px-2 py-2"><input className={`${CAMPO} !w-16 !h-10 !py-0`} value={l.ch} onChange={(e) => edit(l.id, 'ch', e.target.value)} /></td>
                  <td className="align-bottom px-2 py-2 text-[var(--text-main)]"><input className={`${CAMPO} !w-16 !h-10 !py-0`} value={l.media} placeholder="—" onChange={(e) => edit(l.id, 'media', e.target.value)} /></td>
                  <td className="align-bottom px-2 py-2 font-medium text-[var(--text-main)]"><select className={`${CAMPO} !w-auto !h-10 !py-0`} value={l.sit} onChange={(e) => edit(l.id, 'sit', e.target.value)}>{!['AP', 'RM', 'AE', 'CURS', 'A CURSAR'].includes(l.sit) && <option value={l.sit}>{l.sit || '—'}</option>}<option value="AP">AP</option><option value="RM">RM</option><option value="AE">AE</option><option value="CURS">CURS</option><option value="A CURSAR">A CURSAR</option></select></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {tipo === 'pos' ? (
          <div className="glass-card grid gap-3 p-4 sm:grid-cols-4">
            <label className="block text-xs text-[var(--text-muted)]">C.R.A (automático: {craAuto || '—'}, média ponderada pela C.H.)<input className={`${CAMPO} mt-0.5`} value={f.cra} placeholder={craAuto} onChange={(e) => set('cra', e.target.value)} /></label>
          </div>
        ) : (
        <div className="glass-card grid gap-3 p-4 sm:grid-cols-4">
          <Inp k="ativ" rot="Atividades complementares (h, se houver)" />
          <label className="block text-xs text-[var(--text-muted)]">Total de horas-aula (soma automática: {totalAuto})<input className={`${CAMPO} mt-0.5`} value={f.totalManual} placeholder={totalAuto} onChange={(e) => set('totalManual', e.target.value)} /></label>
          <label className="block text-xs text-[var(--text-muted)]">C.R.A (automático: {craAuto || '—'}, média ponderada pela C.H.)<input className={`${CAMPO} mt-0.5`} value={f.cra} placeholder={craAuto} onChange={(e) => set('cra', e.target.value)} /></label><Inp k="enade" rot="Situação ENADE" />
          <Inp k="conclusao" rot="Data de conclusão do curso" /><Inp k="colacao" rot="Data de colação de grau" /><Inp k="expedicao" rot="Data de expedição do diploma" />
        </div>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="mr-auto text-xs text-[var(--text-muted)]">{salvo === 'salvando' ? 'Salvando edições…' : salvo === 'salvo' ? 'Edições salvas' : salvo === 'erro' ? 'Não foi possível salvar as edições' : 'As edições ficam salvas automaticamente'}</span>
          <button type="button" onClick={descartarEdicoes} className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-muted)]">Descartar edições</button>
          <button type="button" onClick={onFechar} className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-main)]">Fechar</button>
          <button type="button" onClick={imprimir} disabled={!incl.length} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"><Printer className="h-4 w-4" />Imprimir / salvar PDF</button>
        </div>
      </div>
    </div>, document.body)
}
