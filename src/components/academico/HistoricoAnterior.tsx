/**
 * "Histórico anterior" na aba Notas do prontuário: notas do Prime e do Sponte antigo (tabela ac_historico_legado),
 * lidas pela RPC aluno_historico_legado. Fica separado das notas do Sponte atual de propósito (fontes diferentes
 * podem divergir) e começa recolhido.
 */
import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, History, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { withTimeout } from '@/utils/withTimeout'
import type { ItemOrigem } from './HistoricoEscolar'

type Linha = {
  fonte: string; id_origem: string | null; ra_origem: string | null; nome_origem: string | null; aluno_id: number; match_tipo: string
  curso: string | null; turma: string | null; ciclo: string | null; ano: number | null; semestre: number | null; disciplina: string | null
  nota: number | null; frequencia: number | null; situacao: string | null; carga_horaria: number | null; detalhes: Record<string, any> | null
}

const FONTES: Record<string, { nome: string; origem: string }> = {
  prime_historico: { nome: 'Histórico final', origem: 'Prime' },
  prime_notas: { nome: 'Notas por corte', origem: 'Prime' },
  prime_parciais: { nome: 'Notas parciais', origem: 'Prime' },
  sponte_historico: { nome: 'Histórico', origem: 'Sponte antigo' },
  sponte_retroativo: { nome: 'Notas por turma', origem: 'Sponte antigo' },
}
const SITUACAO: Record<string, string> = { APR: 'Aprovado', REPN: 'Reprovado por nota', REPF: 'Reprovado por falta', REPNF: 'Reprovado por nota e falta', DSP: 'Dispensado', RPV: 'Reprovado (RPV)' }
const MATCH: Record<string, string> = { ra: 'ligado pelo RA', nome: 'ligado pelo nome', nome_curso: 'ligado pelo nome e curso', manual: 'ligado pela secretaria', id: 'ligado pelo ID' }

const fmt = (n: number | null | undefined) => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 }))
const ROTULO_DET: Record<string, string> = { Nota1: 'N1', Nota2: 'N2', Nota3: 'N3', Nota4: 'N4', Recuperacao1: 'Rec1', Recuperacao2: 'Rec2', RecuperacaoFinal: 'Rec. final', ExameFinal: 'Exame', Media: 'Média', TotalFaltas: 'Faltas' }
const DET_OCULTO = new Set(['MediaFinal', 'SituacaoDidaticaID', 'TurmaID', 'DisciplinaID', 'obs', 'classificacao', 'id_disciplina', 'total_horas'])

function avaliacoes(l: Linha): string {
  const d = l.detalhes ?? {}
  const itens = Object.entries(d).filter(([k, v]) => !DET_OCULTO.has(k) && v != null && v !== '' && typeof v !== 'object')
  return itens.map(([k, v]) => `${ROTULO_DET[k] ?? k.replace(/^corte/, 'Corte ').replace(/^recup/, 'Recup. ')} ${typeof v === 'number' ? fmt(v) : v}`).join(' · ')
}

export function useHistoricoLegado(alunoId: number) {
  return useQuery({
    queryKey: ['historico-legado', alunoId],
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('aluno_historico_legado', { p_aluno_id: alunoId }), 20000, 'Histórico anterior')
      if (error) throw error
      return (data ?? []) as Linha[]
    },
  })
}

/**
 * Histórico final do Prime e do Sponte antigo (só Teologia e Direito) no formato do Histórico Escolar: período pelo ciclo (P1…),
 * ano/semestre da turma. As fontes parciais (por corte/avaliação) não entram: não têm situação final.
 */
export function legadoParaModelos(linhas: Linha[]): { tipo: 'direito' | 'teologia'; itens: ItemOrigem[] }[] {
  const grupos = new Map<string, { tipo: 'direito' | 'teologia'; item: ItemOrigem }>()
  // linha final só com o ano: o semestre vem das notas/parciais do Prime da mesma disciplina e ano ("2023/1")
  const nz = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
  const semDoPrime = new Map<string, number>()
  for (const l of linhas) if ((l.fonte === 'prime_notas' || l.fonte === 'prime_parciais') && l.disciplina && l.ano && l.semestre) semDoPrime.set(`${nz(l.disciplina)}|${l.ano}`, Math.min(l.semestre, semDoPrime.get(`${nz(l.disciplina)}|${l.ano}`) ?? 9))
  linhas.forEach((l, i) => {
    if (l.fonte !== 'prime_historico' && l.fonte !== 'sponte_historico') return
    const txt = `${l.curso ?? ''} ${l.turma ?? ''}`
    const tipo = /direito/i.test(txt) ? 'direito' : /teologia|\bteo\b/i.test(txt) ? 'teologia' : null
    if (!tipo || !l.disciplina) return
    const sit = l.situacao === 'APR' || /^aprovad/i.test(l.situacao ?? '') ? 'Aprovado'
      : l.situacao === 'DSP' ? 'Aproveitamento de estudos'
      : /^rep|^reprov|^rpv/i.test(l.situacao ?? '') ? 'Reprovado' : null
    const m = (l.turma ?? '').match(/(20\d\d)\.(\d)/)
    const sp = l.ano ? semDoPrime.get(`${nz(l.disciplina)}|${l.ano}`) : undefined
    const periodo = m ? `${m[1]}.${m[2]}` : l.ano ? (sp ? `${l.ano}.${sp}` : String(l.ano)) : null
    const aba = l.ciclo && /^\d+$/.test(l.ciclo) ? `P${l.ciclo}` : 'Geral'
    const k = `${tipo}|${aba}|${periodo ?? ''}`
    const g = grupos.get(k) ?? { tipo, item: { semestre: periodo, aba, linhas: [] } }
    g.item.linhas.push({ chave: `legado-${i}`, disciplina: l.disciplina, notas: '', media: l.nota != null ? String(l.nota).replace('.', ',') : null, situacao: sit, moodle: false, legado: true })
    grupos.set(k, g)
  })
  // disciplinas sem linha final (Prime e Sponte antigo): a nota sai das avaliações (corte 1 do Prime; senão (AV1+AV2)/2 sem AV3; senão a nota do Sponte antigo >= 7)
  const norm = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
  const finais = new Set(linhas.filter((l) => (l.fonte === 'prime_historico' || l.fonte === 'sponte_historico') && l.disciplina).map((l) => norm(l.disciplina!)))
  const arred = (n: number) => Math.round(n * 10 + 1e-9) / 10
  const derivadas = new Map<string, { l: Linha; nota: number; ord: number }>()
  const num = (v: any) => (typeof v === 'number' && v >= 0 ? v : null)
  const guarda = (l: Linha, nota: number, prio: number) => {
    const k = norm(l.disciplina!); const m = (l.turma ?? '').match(/(20\d\d)[./](\d)/); const ord = prio * 1e5 + (m ? Number(m[1]) * 10 + Number(m[2]) : 0)
    const ant = derivadas.get(k); if (!ant || ord > ant.ord) derivadas.set(k, { l, nota, ord })
  }
  for (const l of linhas) {
    if (!l.disciplina || finais.has(norm(l.disciplina))) continue
    const d: any = l.detalhes ?? {}
    if (l.fonte === 'prime_notas') { const c = num(d.corte1); if (c) guarda(l, c, 3) }
    else if (l.fonte === 'prime_parciais') {
      const g = (p: string) => num(Object.entries(d).find(([k]) => k.startsWith(p))?.[1])
      const a1 = g('AV1'), a2 = g('AV2'), a3 = g('AV3')
      if (a1 != null && a2 != null && a3 == null) guarda(l, arred((a1 + a2) / 2), 2)
    } else if (l.fonte === 'sponte_retroativo') { const n = l.nota != null ? Number(l.nota) : null; if (n != null && n >= 7) guarda(l, n, 1) }
  }
  derivadas.forEach(({ l, nota }) => {
    const txt = `${l.curso ?? ''} ${l.turma ?? ''}`
    const tipo = /direito|\bdir\b/i.test(txt) ? 'direito' : /teologia|\bteo\b/i.test(txt) ? 'teologia' : null
    if (!tipo) return
    const m = (l.turma ?? '').match(/(20\d\d)[./](\d)/)
    const periodo = m ? `${m[1]}.${m[2]}` : l.ano ? String(l.ano) : null
    const pm = (l.turma ?? '').match(/\bP(\d+)\b/i)
    const aba = pm ? `P${pm[1]}` : l.ciclo && /^\d+$/.test(l.ciclo) ? `P${l.ciclo}` : 'Geral'
    const k = `${tipo}|${aba}|${periodo ?? ''}`
    const g = grupos.get(k) ?? { tipo, item: { semestre: periodo, aba, linhas: [] } }
    g.item.linhas.push({ chave: `legado-calc-${g.item.linhas.length}-${norm(l.disciplina!)}`, disciplina: l.disciplina!, notas: '', media: String(nota).replace('.', ','), situacao: 'Aprovado', moodle: false, legado: true, calculada: true })
    grupos.set(k, g)
  })
  // inscrito no Prime mas sem nenhuma nota (nem final, nem parcial): consta em branco
  const jaTem = new Set([...finais, ...[...derivadas.keys()]])
  const vazias = new Map<string, Linha>()
  for (const l of linhas) {
    if (l.fonte !== 'prime_parciais' || !l.disciplina || jaTem.has(norm(l.disciplina)) || vazias.has(norm(l.disciplina))) continue
    const d: any = l.detalhes ?? {}
    if (Object.values(d).some((v) => num(v) != null)) continue
    vazias.set(norm(l.disciplina), l)
  }
  vazias.forEach((l) => {
    const txt = `${l.curso ?? ''} ${l.turma ?? ''}`
    const tipo = /direito|\bdir\b/i.test(txt) ? 'direito' : /teologia|\bteo\b/i.test(txt) ? 'teologia' : null
    if (!tipo) return
    const pm = (l.turma ?? '').match(/\bP(\d+)\b/i)
    const aba = pm ? `P${pm[1]}` : 'Geral'
    const m = (l.turma ?? '').match(/(20\d\d)[./](\d)/)
    const k = `${tipo}|${aba}|${m ? `${m[1]}.${m[2]}` : ''}`
    const g = grupos.get(k) ?? { tipo, item: { semestre: m ? `${m[1]}.${m[2]}` : null, aba, linhas: [] } }
    g.item.linhas.push({ chave: `legado-vazia-${g.item.linhas.length}`, disciplina: l.disciplina!, notas: '', media: null, situacao: null, moodle: false, legado: true })
    grupos.set(k, g)
  })
  const out = new Map<'direito' | 'teologia', ItemOrigem[]>()
  grupos.forEach((g) => out.set(g.tipo, [...(out.get(g.tipo) ?? []), g.item]))
  return [...out].map(([tipo, itens]) => ({ tipo, itens }))
}

export function HistoricoAnterior({ alunoId }: { alunoId: number }) {
  const [aberto, setAberto] = useState(false)
  const { data, isLoading, error } = useHistoricoLegado(alunoId)
  const linhas = data ?? []
  if (isLoading) return <p className="flex items-center gap-2 text-xs text-[var(--text-muted)]"><Loader2 className="h-3 w-3 animate-spin" />Carregando histórico anterior…</p>
  if (error) return <p className="text-xs text-red-500">Não foi possível carregar o histórico anterior.</p>
  if (!linhas.length) return null

  const porFonte = new Map<string, Linha[]>()
  linhas.forEach((l) => porFonte.set(l.fonte, [...(porFonte.get(l.fonte) ?? []), l]))
  const ordem = Object.keys(FONTES).filter((f) => porFonte.has(f))

  return (
    <div className="glass-card p-4">
      <button type="button" onClick={() => setAberto(!aberto)} className="flex w-full items-center gap-2 text-left">
        {aberto ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        <History className="h-4 w-4 text-[var(--text-muted)]" />
        <span className="text-sm font-semibold text-[var(--text-main)]">Histórico anterior (Prime e Sponte antigo)</span>
        <span className="text-xs text-[var(--text-muted)]">· {linhas.length} registros</span>
      </button>
      {aberto && (
        <div className="mt-4 space-y-5">
          {ordem.map((f) => <Fonte key={f} fonte={f} linhas={porFonte.get(f)!} />)}
          <p className="text-xs text-[var(--text-muted)]">Vem de planilhas dos sistemas anteriores, ligadas ao aluno pelo RA ou pelo nome. Pode divergir do Sponte atual e de uma fonte para outra; a situação mostrada é a do sistema de origem.</p>
        </div>
      )}
    </div>
  )
}

function Fonte({ fonte, linhas }: { fonte: string; linhas: Linha[] }) {
  const info = FONTES[fonte]
  const grupos = new Map<string, Linha[]>()
  linhas.forEach((l) => {
    const ano = l.ano ? `${l.ano}${l.semestre ? `.${l.semestre}` : ''}` : 'Sem ano'
    const k = [l.turma || l.curso || 'Sem turma', ano].join('|')
    grupos.set(k, [...(grupos.get(k) ?? []), l])
  })
  const lista = [...grupos].sort((a, b) => a[0].split('|')[1].localeCompare(b[0].split('|')[1]) || a[0].localeCompare(b[0]))
  const comMatch = [...new Set(linhas.map((l) => MATCH[l.match_tipo] ?? l.match_tipo))].join(', ')
  const detalhado = fonte === 'prime_notas' || fonte === 'prime_parciais' || fonte === 'sponte_retroativo'
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{info.origem} · {info.nome} <span className="font-normal normal-case">({linhas.length} linhas, {comMatch})</span></p>
      <div className="space-y-3">
        {lista.map(([k, ls]) => {
          const [titulo, ano] = k.split('|')
          return (
            <div key={k} className="overflow-x-auto">
              <p className="mb-1 text-xs font-medium text-[var(--text-muted)]">{titulo} · {ano}{ls[0].ciclo && !detalhado ? ` · ciclo ${ls[0].ciclo}` : ''}</p>
              <table className="w-full table-fixed text-sm">
                <colgroup><col />{detalhado && <col className="w-[22%]" />}<col className="w-16" /><col className="w-16" /><col className="w-14" /><col className="w-44" /></colgroup>
                <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-1 pr-3">Disciplina</th>{detalhado && <th className="pr-3">Avaliações</th>}<th className="pr-3">Nota</th><th className="pr-3">Freq.</th><th className="pr-3">C.H.</th><th>Situação</th>
                </tr></thead>
                <tbody>
                  {ls.map((l, i) => {
                    const sit = l.situacao ? (SITUACAO[l.situacao] ?? l.situacao) : null
                    return (
                      <tr key={i} className="border-t border-[var(--border)] text-[var(--text-main)]">
                        <td className="py-1.5 pr-3 uppercase">{l.disciplina ?? '—'}</td>
                        {detalhado && <td className="pr-3 text-xs text-[var(--text-muted)]">{avaliacoes(l) || '—'}</td>}
                        <td className="pr-3">{fmt(l.nota)}</td><td className="pr-3">{l.frequencia != null ? `${fmt(l.frequencia)}%` : '—'}</td><td className="pr-3">{fmt(l.carga_horaria)}</td>
                        <td className={/^aprov/i.test(sit ?? '') ? 'text-emerald-600' : /^reprov/i.test(sit ?? '') ? 'text-red-500' : ''}>{sit ?? '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        })}
      </div>
    </div>
  )
}
