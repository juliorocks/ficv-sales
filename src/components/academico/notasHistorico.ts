// Montagem das notas e dos modelos do Histórico Escolar a partir do Sponte, Moodle e histórico anterior (funções puras: a tela e a auditoria usam as mesmas).
import { parteNome } from '@/utils/cursoNome'
import { acharNaMatriz, MATRIZ_TEOLOGIA } from '@/utils/historicoDireito'
import type { ItemAgr } from './CursosEmAbas'
import type { HistoricoManual, ItemOrigem, LinhaOrigem, ModeloHistorico } from './HistoricoEscolar'

export const semAcento = (t: string) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^\s*\d+\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim()
/** Sponte guarda 0–100 em parte dos lançamentos e o Moodle 0–10: tudo aparece de 0 a 10 (mesma regra do Portal: acima de 10 divide por 10). */
export const escala10 = (v: any): string | null => {
  if (v == null || String(v).trim() === '') return null
  const n = Number(String(v).replace(/\./g, '').replace(',', '.'))
  if (!Number.isFinite(n)) return String(v)
  return (n > 10 ? n / 10 : n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })
}
export type LinhaNota = { calculada?: boolean; chave: string; disciplina: string; notas: string; media: string | null; exame: string | null; faltas: string | null; situacao: string | null; moodle: boolean }
export type TurmaNota = { turma: string; semestre: string | null; linhas: LinhaNota[] }

/** Histórico do Sponte completado com o Moodle: período sem boletim no Sponte entra pelos cursos do Moodle, e disciplina sem nota no Sponte ganha a nota final do Moodle. */
export const MEDIA_APROVACAO = 7
export const numNota = (v: string | null) => { if (v == null) return null; const n = Number(String(v).replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : null }
/** Situação calculada pela média (7,0), só para período encerrado ou curso do Moodle concluído; fora disso fica sem situação. */
export const situacaoCalculada = (media: string | null, fechado: boolean) => {
  const n = numNota(media)
  if (!fechado || n == null) return null
  return n >= MEDIA_APROVACAO ? 'Aprovado' : 'Reprovado'
}


/** Curso do Moodle terminado: marcado como concluído ou com a data de término já passada (o Moodle quase nunca marca conclusão). */
const cursoTerminado = (c: any) => !!c?.concluido || (!!c?.fim && new Date(c.fim).getTime() < Date.now())

// turma antiga do Sponte sem hífens ("Teologia Pres 2020.1"): o período está no próprio nome
const periodoDoNome = (turma: string): string | null => { const m = turma.match(/\b(20\d\d)[./]([12])\b/); return m ? `${m[1]}.${m[2]}` : null }

export function itensDeNotas(h: any[], moodle: any[], matriculas: any[]): ItemAgr<TurmaNota>[] {
  const encerradaPorTurma = new Set(matriculas.filter((m) => /encerrad/i.test(m.situacao ?? '')).map((m) => m.turma_id))
  const encerradaPorPeriodo = new Set(matriculas.filter((m) => /encerrad/i.test(m.situacao ?? '')).map((m) => { const t = parteNome(m.nome_turma ?? ''); return `${t.curso.toLowerCase()}|${t.aba}|${t.semestre ?? ''}` }))
  const vigentePorTurma = new Set(matriculas.filter((m) => /vigente/i.test(m.situacao ?? '')).map((m) => m.turma_id))
  const naoZero = (v: any) => (v == null || Number(String(v).replace(',', '.')) === 0 ? null : v)
  const porTurma = new Map<string, any[]>()
  h.forEach((x) => porTurma.set(x.nome_turma ?? 'Sem turma', [...(porTurma.get(x.nome_turma ?? 'Sem turma') ?? []), x]))
  const mo = new Map<string, any>() // curso|aba|semestre|disciplina -> curso do Moodle
  const moItens = moodle.map((c) => ({ c, t: parteNome(c.nome) })).filter((x) => x.t.aba !== 'Geral' && x.t.resto)
  moItens.forEach(({ c, t }) => mo.set(`${t.curso.toLowerCase()}|${t.aba}|${t.semestre ?? ''}|${semAcento(t.resto)}`, c))
  const usados = new Set<string>()
  const tNota = (c: any) => (c?.nota_final ?? null)
  const itens: ItemAgr<TurmaNota>[] = []
  for (const [turma, ds] of porTurma) {
    const t = parteNome(turma)
    const linhas = ds.map((x): LinhaNota => {
      const k = `${t.curso.toLowerCase()}|${t.aba}|${t.semestre ?? ''}|${semAcento(x.disciplina)}`
      const sponteNotas = [x.nota1, x.nota2, x.nota3, x.nota4].filter(Boolean).map(escala10).join(' · ')
      const c = mo.get(k); usados.add(k)
      const usaMoodle = !sponteNotas && !x.media && tNota(c)
      const media = escala10(usaMoodle ? tNota(c) : x.media)
      const fechado = encerradaPorTurma.has(x.turma_id) || (usaMoodle && cursoTerminado(c))
      const calc = !x.situacao ? situacaoCalculada(media, fechado) : null
      return { chave: String(x.disciplina_id), disciplina: x.disciplina, notas: sponteNotas, media, exame: escala10(naoZero(x.exame_final)), faltas: x.faltas, situacao: x.situacao ?? calc ?? (usaMoodle ? 'Nota do Moodle' : !sponteNotas && !x.media && vigentePorTurma.has(x.turma_id) ? 'Cursando' : null), calculada: !!calc, moodle: !!usaMoodle && !calc }
    })
    itens.push({ dado: { turma, semestre: t.semestre, linhas }, curso: t.curso, semestre: t.semestre, aba: t.aba })
  }
  // períodos/disciplinas que o Sponte não tem: vêm do Moodle
  const extras = new Map<string, { t: ReturnType<typeof parteNome>; linhas: LinhaNota[] }>()
  for (const { c, t } of moItens) {
    const k = `${t.curso.toLowerCase()}|${t.aba}|${t.semestre ?? ''}|${semAcento(t.resto)}`
    if (usados.has(k)) continue
    const g = `${t.curso.toLowerCase()}|${t.aba}|${t.semestre ?? ''}`
    const e = extras.get(g) ?? { t, linhas: [] }
    const media = escala10(tNota(c))
    const fechado = cursoTerminado(c) || encerradaPorPeriodo.has(g)
    const calc = situacaoCalculada(media, fechado)
    e.linhas.push({ chave: `m${c.curso_id}`, disciplina: t.resto, notas: '', media, exame: null, faltas: null, situacao: calc ?? (c.concluido ? 'Concluído (Moodle)' : c.progresso != null ? `Moodle · ${Math.round(c.progresso)}%` : 'Moodle'), calculada: !!calc, moodle: !calc })
    extras.set(g, e)
  }
  // período que já existe no Sponte (mesmo curso/aba/semestre) recebe as disciplinas extras na turma dele; senão vira turma do Moodle
  for (const { t, linhas } of extras.values()) {
    const existente = itens.find((i) => i.curso.toLowerCase() === t.curso.toLowerCase() && i.aba === t.aba && (i.semestre ?? '') === (t.semestre ?? ''))
    if (existente) {
      // turma com matrícula Vigente: disciplina que só o Moodle tem e ainda não foi concluída está sendo cursada
      const vigente = matriculas.some((m) => /vigente/i.test(m.situacao ?? '') && m.nome_turma === existente.dado.turma)
      existente.dado.linhas.push(...(vigente ? linhas.map((l) => (l.moodle && !/^conclu/i.test(l.situacao ?? '') ? { ...l, situacao: 'Cursando', moodle: false } : l)) : linhas))
    }
    else itens.push({ dado: { turma: `${t.curso}${t.semestre ? ` - ${t.semestre}` : ''} - ${t.aba} (Moodle)`, semestre: t.semestre, linhas }, curso: t.curso, semestre: t.semestre, aba: t.aba })
  }
  return itens
}

export type ModelosHistorico = Map<string, { modelo: ModeloHistorico; itens: ItemOrigem[] }>
export function modelosDeHistorico(itens: ItemAgr<TurmaNota>[], legadoModelos: { tipo: 'direito' | 'teologia'; itens: ItemOrigem[] }[], manualDireito: HistoricoManual | null, moodle: any[]): ModelosHistorico {
  const tNota = (c: any) => (c?.nota_final ?? null)
  const modelos = new Map<string, { modelo: ModeloHistorico; itens: ItemOrigem[] }>()
  for (const i of itens) {
    const tipo = /direito|djireito/i.test(i.curso) ? 'direito' : /teologia|\bteo\b/i.test(i.curso) ? 'teologia' : 'generico'
    const chave = tipo === 'generico' ? i.curso.toLowerCase() : tipo
    const curso = tipo === 'direito' ? 'Bacharelado em Direito' : tipo === 'teologia' ? 'Bacharelado em Teologia' : i.curso
    const g = modelos.get(chave) ?? { modelo: { tipo, curso } as ModeloHistorico, itens: [] }
    g.itens.push({ semestre: i.semestre ?? periodoDoNome(i.dado.turma), aba: i.aba, linhas: i.dado.linhas }); modelos.set(chave, g)
  }
  // histórico anterior (Prime e Sponte antigo) entra só no histórico escolar, não na tabela da tela
  for (const lm of legadoModelos) {
    const curso = lm.tipo === 'direito' ? 'Bacharelado em Direito' : 'Bacharelado em Teologia'
    const g = modelos.get(lm.tipo) ?? { modelo: { tipo: lm.tipo, curso } as ModeloHistorico, itens: [] }
    g.itens.push(...lm.itens); modelos.set(lm.tipo, g)
  }
  // histórico de Direito conferido à mão: o botão existe mesmo sem nota no Sponte atual
  if (manualDireito && !modelos.has('direito')) modelos.set('direito', { modelo: { tipo: 'direito', curso: 'Bacharelado em Direito' } as ModeloHistorico, itens: [] })
  // seminários vocacionais (optativas de Direito) só existem no Moodle: concluídos (100% e nota >= 7) entram no histórico de Direito
  const dirModelo = modelos.get('direito')
  if (dirModelo) {
    const porPeriodo = new Map<string, LinhaOrigem[]>()
    for (const c of moodle) {
      if (!/^semin[aá]rio vocacional/i.test(c.nome ?? '')) continue
      const media = escala10(tNota(c)); const n = Number(String(media ?? '').replace(',', '.'))
      if (!media || !Number.isFinite(n) || n < MEDIA_APROVACAO || !(c.concluido || Number(c.progresso) >= 100)) continue
      const d = (c.inicio ?? '').match(/^(\d{4})-(\d\d)/); const per = d ? `${d[1]}.${Number(d[2]) <= 6 ? 1 : 2}` : ''
      porPeriodo.set(per, [...(porPeriodo.get(per) ?? []), { chave: `sem${c.curso_id}`, disciplina: c.nome, notas: '', media, situacao: 'Aprovado', moodle: true, calculada: true }])
    }
    porPeriodo.forEach((linhas, per) => dirModelo.itens.push({ semestre: per || null, aba: 'Geral', linhas }))
  }
  // Teologia: os seminários vocacionais concluídos ocupam os espaços Seminário Vocacional I a VI da matriz (o aluno cursa vários, a matriz só tem 6 espaços)
  const teoModelo = modelos.get('teologia')
  if (teoModelo) {
    const cand: { titulo: string; media: string; per: string; sit: string; calc: boolean; origem: 'sponte' | 'moodle'; chave: string }[] = []
    const vistos = new Set<string>()
    const tit = (t: string) => semAcento(t).replace(/^seminario vocacional\s*[:-]?\s*/, '').replace(/[^a-z0-9]+/g, ' ').trim()
    teoModelo.itens = teoModelo.itens.map((it) => ({ ...it, linhas: it.linhas.filter((l) => {
      if (!/^semin[aá]rio vocacional\s*[:-]/i.test(l.disciplina ?? '') || !/^aprovad/i.test(l.situacao ?? '')) return true
      const k = tit(l.disciplina); if (vistos.has(k)) return false
      vistos.add(k); cand.push({ titulo: l.disciplina, media: (l.media ?? '').trim(), per: it.semestre ?? '', sit: 'Aprovado', calc: !!l.calculada, origem: 'sponte', chave: l.chave }); return false
    }) }))
    for (const c of moodle) {
      if (!/^semin[aá]rio vocacional/i.test(c.nome ?? '')) continue
      const media = escala10(tNota(c)); const n = Number(String(media ?? '').replace(',', '.'))
      if (!media || !Number.isFinite(n) || n < MEDIA_APROVACAO || !(c.concluido || Number(c.progresso) >= 100)) continue
      const k = tit(c.nome); if (vistos.has(k)) continue; vistos.add(k)
      const d = (c.inicio ?? '').match(/^(\d{4})-(\d\d)/)
      cand.push({ titulo: c.nome, media, per: d ? `${d[1]}.${Number(d[2]) <= 6 ? 1 : 2}` : '', sit: 'Aprovado', calc: true, origem: 'moodle', chave: `sem${c.curso_id}` })
    }
    cand.sort((a, b) => (a.per || '9999').localeCompare(b.per || '9999') || a.titulo.localeCompare(b.titulo))
    const ROMANO = ['I', 'II', 'III', 'IV', 'V', 'VI']
    const novos: ItemOrigem[] = []
    // espaço já preenchido por registro do Sponte/histórico com o nome do espaço ("Seminário Vocacional IV") não é usado de novo
    const ocupados = new Set<number>()
    for (const it of teoModelo.itens) for (const l of it.linhas) { const m = semAcento(l.disciplina ?? '').match(/^seminario vocacional (i|ii|iii|iv|v|vi)$/); if (m && /^aprovad|^ae$|aproveit/i.test(l.situacao ?? '')) ocupados.add(['i', 'ii', 'iii', 'iv', 'v', 'vi'].indexOf(m[1])) }
    const livres = [0, 1, 2, 3, 4, 5].filter((i) => !ocupados.has(i))
    const usados = cand.slice(0, livres.length)
    usados.forEach((c, j) => {
      const i = livres[j]
      // período = o mais comum entre as outras disciplinas do mesmo semestre da matriz; sem elas, o do próprio seminário
      const cont = new Map<string, number>()
      for (const it of teoModelo.itens) if (it.semestre && /^\d{4}\.\d$/.test(it.semestre)) for (const l of it.linhas) { const mm = acharNaMatriz(l.disciplina ?? '', null, MATRIZ_TEOLOGIA); if (mm && mm.semestre === i + 1 && !/semin/i.test(mm.nome)) cont.set(it.semestre, (cont.get(it.semestre) ?? 0) + 1) }
      const doSem = { semestre: [...cont.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null }
      novos.push({ semestre: doSem?.semestre ?? (c.per || null), aba: `P${i + 1}`, linhas: [{ chave: `semslot${i + 1}`, disciplina: `Seminário Vocacional ${ROMANO[i]}`, notas: '', media: c.media, situacao: c.sit, moodle: false, calculada: c.calc }] })
    })
    // inscrição sem nota do mesmo seminário (ou o genérico "Seminário de Vocação") não fica duplicada ao lado do espaço preenchido
    if (usados.length) {
      const titulosUsados = new Set(usados.map((c) => tit(c.titulo)))
      teoModelo.itens = teoModelo.itens.map((it) => ({ ...it, linhas: it.linhas.filter((l) => {
        const d = l.disciplina ?? ''; if (!/^semin[aá]rio/i.test(d) || /^aprovad/i.test(l.situacao ?? '') || (l.media ?? '').trim()) return true
        return !(titulosUsados.has(tit(d)) || /^semin[aá]rio de voca/i.test(d))
      }) }))
    }
    // o que passar de 6 volta como linha avulsa, como antes
    cand.slice(livres.length).filter((c) => c.origem === 'sponte').forEach((c) => novos.push({ semestre: c.per || null, aba: 'Geral', linhas: [{ chave: c.chave, disciplina: c.titulo, notas: '', media: c.media, situacao: c.sit, moodle: false, calculada: c.calc }] }))
    teoModelo.itens.push(...novos)
  }
  return modelos
}
