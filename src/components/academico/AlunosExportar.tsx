/** Alunos > "Listar e exportar": seleciona alunos por situação, nível, semestre, curso/turma etc. e baixa em CSV (SendPulse ou completo). */
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { Download, Loader2, Search, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { showError } from '@/utils/toast'
import { withTimeout } from '@/utils/withTimeout'
import { CAMPO } from '../cpa/cpaUi'
import { grupoDoCurso } from '@/utils/cursoNome'

type Linha = {
  aluno_id: number; nome: string | null; email: string | null; celular: string | null; cpf: string | null; ra: string | null; curso: string | null; turma: string | null
  situacao: string | null; data_matricula: string | null; portal: boolean; inadimplente: boolean; total: number
}
type Turma = { turma: string; alunos: number; pos: boolean }
const SITUACOES: [number, string][] = [[1, 'Vigente'], [6, 'Pré-matrícula'], [5, 'Trancado'], [2, 'Encerrado'], [3, 'Rescindido'], [4, 'Cancelado']]

const titulo = (s: string | null) => (s ?? '').toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\s(Da|De|Do|Das|Dos|E)\s/g, (m) => m.toLowerCase())
const fone = (s: string | null) => { let d = (s ?? '').replace(/\D/g, ''); if (d.length === 10 || d.length === 11) d = '55' + d; return d.length >= 12 && d.length <= 13 ? d : '' }
const brData = (d: string | null) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR') : '')
const cursoDaTurma = (t: string) => {
  const g = grupoDoCurso(t)
  if (g.chave !== 'outros') return g.nome
  const base = t.split(' - ')[0].trim()
  return base ? titulo(base) : 'Outros'
}
const periodoDaTurma = (t: string) => {
  const p = t.match(/\bP(\d{1,2})\b/i); if (p) return `P${p[1]}`
  const tm = t.match(/\/(T\d+)\b/i); if (tm) return tm[1].toUpperCase()
  const c = t.match(/\bCiclo\s+([IVX]+)\b/i); if (c) return `Ciclo ${c[1].toUpperCase()}`
  if (/modular/i.test(t)) return 'Modular'
  if (/reposi/i.test(t)) return 'Reposição'
  return 'Sem período'
}
const ordemPeriodo = (p: string) => { const n = p.match(/^P(\d+)$/); if (n) return Number(n[1]); const tt = p.match(/^T(\d+)$/); if (tt) return 20 + Number(tt[1]); return p.startsWith('Ciclo') ? 40 : p === 'Modular' ? 50 : p === 'Reposição' ? 51 : 99 }
const semestreDe = (t: string) => t.match(/20\d\d\.[12]/)?.[0] ?? null

function baixar(nome: string, sep: string, cab: string[], linhas: string[][]) {
  const esc = (v: string) => (/["\n;,]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const url = URL.createObjectURL(new Blob(['﻿' + [cab, ...linhas].map((l) => l.map(esc).join(sep)).join('\n')], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = nome; a.click(); URL.revokeObjectURL(url)
}

export function AlunosExportar({ onFechar, onAbrirAluno }: { onFechar: () => void; onAbrirAluno?: (id: number) => void }) {
  const [sit, setSit] = useState<number[]>([1])
  const [nivel, setNivel] = useState('graduacao')
  const [semestre, setSemestre] = useState('')
  const [termo, setTermo] = useState('')
  const [cursos, setCursos] = useState<string[]>([])
  const [periodos, setPeriodos] = useState<string[]>([])
  const [turmas, setTurmas] = useState<string[]>([])
  const [buscaTurma, setBuscaTurma] = useState('')
  const [portal, setPortal] = useState('')
  const [inad, setInad] = useState('')
  const [cadAtivo, setCadAtivo] = useState('')
  const [soEmail, setSoEmail] = useState(true)
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<Linha[] | null>(null)

  const opc = useQuery({
    queryKey: ['alunos-filtros-opcoes'], staleTime: 10 * 60_000, retry: 0,
    queryFn: async () => { const { data, error } = await withTimeout(supabase.rpc('alunos_filtros_opcoes'), 30000, 'opções'); if (error) throw error; return (data as { turmas: Turma[] }).turmas },
  })
  const semestres = useMemo(() => [...new Set((opc.data ?? []).map((t) => semestreDe(t.turma)).filter(Boolean) as string[])].sort().reverse(), [opc.data])
  const alternar = (set: React.Dispatch<React.SetStateAction<string[]>>, v: string) => { setTurmas([]); set((l) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v])) }
  // turmas que passam por nível, semestre, curso(s) e período(s); as listas de curso e período se montam em cascata
  const base = useMemo(() => (opc.data ?? []).filter((t) => (!nivel || (nivel === 'pos') === t.pos) && (!semestre || t.turma.includes(semestre))), [opc.data, nivel, semestre])
  const listaCursos = useMemo(() => [...new Set(base.map((t) => cursoDaTurma(t.turma)))].sort((a, b) => a.localeCompare(b)), [base])
  const listaPeriodos = useMemo(() => [...new Set(base.filter((t) => !cursos.length || cursos.includes(cursoDaTurma(t.turma))).map((t) => periodoDaTurma(t.turma)))].sort((a, b) => ordemPeriodo(a) - ordemPeriodo(b)), [base, cursos])
  const filtradas = useMemo(() => base.filter((t) => (!cursos.length || cursos.includes(cursoDaTurma(t.turma))) && (!periodos.length || periodos.includes(periodoDaTurma(t.turma)))), [base, cursos, periodos])
  const turmasVisiveis = useMemo(() => filtradas.filter((t) => !buscaTurma || t.turma.toLowerCase().includes(buscaTurma.toLowerCase())), [filtradas, buscaTurma])

  async function buscar() {
    setBusy(true)
    try {
      await supabase.auth.getSession()
      const doFiltro = cursos.length || periodos.length ? (filtradas.length ? filtradas.map((t) => t.turma) : ['__nenhuma__']) : []
      const f = { situacoes: sit, nivel: nivel || null, semestre: semestre || null, termo: termo || null, turmas: turmas.length ? turmas : doFiltro, portal: portal || null, inadimplencia: inad || null,
        cadastro_ativo: cadAtivo === '' ? null : cadAtivo === 'sim', so_com_email: soEmail, matricula_de: de || null, matricula_ate: ate || null }
      const { data, error } = await withTimeout(supabase.rpc('alunos_exportar', { p_f: f }), 60000, 'Seleção de alunos')
      if (error) throw error
      setRes((data ?? []) as Linha[])
    } catch (e: any) { showError(e?.message ?? 'Não foi possível buscar.') } finally { setBusy(false) }
  }

  const sendpulse = useMemo(() => {
    const vistos = new Set<string>(); const out: string[][] = []; let semEmail = 0, repetidos = 0
    for (const r of res ?? []) {
      const em = (r.email ?? '').trim().toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { semEmail++; continue }
      if (vistos.has(em)) { repetidos++; continue }
      vistos.add(em)
      const nome = titulo(r.nome)
      out.push([em, nome, nome.split(' ')[0] ?? '', fone(r.celular), titulo(r.curso ?? '').replace(/\s*\(.*\)\s*$/, ''), r.turma ?? ''])
    }
    return { out, semEmail, repetidos }
  }, [res])

  const nomeArq = `alunos_${nivel || 'todos'}_${semestre || 'todos'}_${new Date().toISOString().slice(0, 10)}`
  const exportarSendpulse = () => baixar(`${nomeArq}_sendpulse.csv`, ',', ['Email', 'Name', 'Primeiro nome', 'Phone', 'Curso', 'Turma'], sendpulse.out)
  const exportarCompleto = () => baixar(`${nomeArq}_completo.csv`, ';', ['Nome', 'E-mail', 'Celular', 'CPF', 'RA', 'Curso', 'Turma', 'Situação', 'Data da matrícula', 'Portal', 'Inadimplente'],
    (res ?? []).map((r) => [r.nome ?? '', r.email ?? '', r.celular ?? '', r.cpf ?? '', r.ra ?? '', r.curso ?? '', r.turma ?? '', r.situacao ?? '', brData(r.data_matricula), r.portal ? 'Sim' : 'Não', r.inadimplente ? 'Sim' : 'Não']))

  const chip = (on: boolean) => `rounded-full px-3 py-1.5 text-xs font-semibold border ${on ? 'bg-[var(--primary)] text-white border-transparent' : 'border-[var(--border)] text-[var(--text-muted)]'}`
  const rot = 'block text-xs text-[var(--text-muted)] mb-1'

  return createPortal(
    <div className="fixed inset-0 z-[140] flex items-start justify-center overflow-y-auto bg-black/60 p-3 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <div className="relative w-full max-w-5xl space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-main,var(--bg-card))] p-4 shadow-2xl sm:p-5">
        <button type="button" onClick={onFechar} aria-label="Fechar" className="absolute right-3 top-3 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/10"><X className="h-5 w-5" /></button>
        <div>
          <h3 className="text-lg font-semibold text-[var(--text-main)]">Listar e exportar alunos</h3>
          <p className="text-xs text-[var(--text-muted)]">Escolha o grupo, clique em Buscar e baixe o CSV. Cada aluno aparece uma vez só. A exportação fica registrada no histórico de auditoria.</p>
        </div>

        <div>
          <span className={rot}>Situação da matrícula</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={chip(sit.length === SITUACOES.length)} onClick={() => setSit(sit.length === SITUACOES.length ? [1] : SITUACOES.map(([id]) => id))}>Todas</button>{SITUACOES.map(([id, nome]) => <button key={id} type="button" className={chip(sit.includes(id))} onClick={() => setSit((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))}>{nome}</button>)}</div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label><span className={rot}>Nível</span><select className={CAMPO} value={nivel} onChange={(e) => { setNivel(e.target.value); setTurmas([]); setCursos([]); setPeriodos([]) }}><option value="">Graduação e pós</option><option value="graduacao">Graduação</option><option value="pos">Pós-graduação</option></select></label>
          <label><span className={rot}>Semestre da turma</span><select className={CAMPO} value={semestre} onChange={(e) => { setSemestre(e.target.value); setTurmas([]); setCursos([]); setPeriodos([]) }}><option value="">Todos</option>{semestres.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label><span className={rot}>Curso ou turma contém</span><input className={CAMPO} placeholder="Ex.: Direito, Teologia EAD, P4" value={termo} onChange={(e) => setTermo(e.target.value)} /></label>
          <label><span className={rot}>Acesso ao Portal</span><select className={CAMPO} value={portal} onChange={(e) => setPortal(e.target.value)}><option value="">Tanto faz</option><option value="com">Já tem conta no Portal</option><option value="sem">Ainda sem conta</option></select></label>
          <label><span className={rot}>Financeiro</span><select className={CAMPO} value={inad} onChange={(e) => setInad(e.target.value)}><option value="">Tanto faz</option><option value="adimplentes">Adimplentes (sem parcela vencida em aberto)</option><option value="inadimplentes">Inadimplentes</option></select></label>
          <label><span className={rot}>Cadastro do aluno</span><select className={CAMPO} value={cadAtivo} onChange={(e) => setCadAtivo(e.target.value)}><option value="">Tanto faz</option><option value="sim">Ativo</option><option value="nao">Inativo</option></select></label>
          <label><span className={rot}>Matriculado a partir de</span><input type="date" className={CAMPO} value={de} onChange={(e) => setDe(e.target.value)} /></label>
          <label><span className={rot}>Matriculado até</span><input type="date" className={CAMPO} value={ate} onChange={(e) => setAte(e.target.value)} /></label>
          <label className="flex items-end gap-2 pb-2 text-sm text-[var(--text-main)]"><input type="checkbox" checked={soEmail} onChange={(e) => setSoEmail(e.target.checked)} /> Só quem tem e-mail</label>
        </div>

        <div className="space-y-3 rounded-xl border border-[var(--border)] p-3">
          <div>
            <span className={rot}>Por curso {cursos.length ? `(${cursos.length} marcado${cursos.length > 1 ? 's' : ''})` : '(sem marcar, vale todos)'}</span>
            <div className="flex flex-wrap gap-2">{opc.isLoading ? <span className="text-xs text-[var(--text-muted)]">Carregando…</span> : listaCursos.map((c) => <button key={c} type="button" className={chip(cursos.includes(c))} onClick={() => alternar(setCursos, c)}>{c}</button>)}</div>
          </div>
          <div>
            <span className={rot}>Por período {periodos.length ? `(${periodos.length} marcado${periodos.length > 1 ? 's' : ''})` : '(sem marcar, vale todos)'}</span>
            <div className="flex flex-wrap gap-2">{listaPeriodos.map((p) => <button key={p} type="button" className={chip(periodos.includes(p))} onClick={() => alternar(setPeriodos, p)}>{p}</button>)}</div>
          </div>
          {(cursos.length > 0 || periodos.length > 0) && <p className="text-xs text-[var(--text-muted)]">{filtradas.length} turma{filtradas.length === 1 ? '' : 's'} nessa seleção. {filtradas.some((t) => t.alunos > 0) ? '' : 'Nenhuma com aluno vigente; marque outras situações acima se for o caso.'}</p>}
        </div>

        <details className="rounded-xl border border-[var(--border)] p-3">
          <summary className="cursor-pointer text-sm font-semibold text-[var(--text-main)]">Ajustar turma por turma {turmas.length ? `(${turmas.length} marcadas, valem só elas)` : '(opcional: sem marcar, vale a seleção acima)'}</summary>
          <div className="mt-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[12rem]"><Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" /><input className={`${CAMPO} !pl-9`} placeholder="Filtrar a lista de turmas" value={buscaTurma} onChange={(e) => setBuscaTurma(e.target.value)} /></div>
              <button type="button" className={chip(false)} onClick={() => setTurmas((t) => [...new Set([...t, ...turmasVisiveis.map((x) => x.turma)])])}>Marcar as {turmasVisiveis.length} da lista</button>
              <button type="button" className={chip(false)} onClick={() => setTurmas([])}>Limpar</button>
            </div>
            {opc.isLoading ? <p className="text-xs text-[var(--text-muted)]">Carregando turmas…</p> : (
              <div className="grid max-h-60 gap-1 overflow-y-auto sm:grid-cols-2">
                {turmasVisiveis.map((t) => (
                  <label key={t.turma} className="flex items-center gap-2 text-xs text-[var(--text-main)]">
                    <input type="checkbox" checked={turmas.includes(t.turma)} onChange={() => setTurmas((l) => (l.includes(t.turma) ? l.filter((x) => x !== t.turma) : [...l, t.turma]))} />
                    <span className="truncate">{t.turma}</span><span className="ml-auto shrink-0 text-[var(--text-muted)]">{t.alunos} vig.</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </details>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={buscar} disabled={busy || !sit.length} className="inline-flex items-center gap-2 rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Buscar alunos
          </button>
          {res && <span className="text-sm text-[var(--text-main)]"><b>{res.length}</b> {res.length === 1 ? 'aluno encontrado' : 'alunos encontrados'}{res.length >= 30000 ? ' (limite de 30.000)' : ''}</span>}
        </div>

        {res && res.length > 0 && (
          <>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={exportarSendpulse} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"><Download className="h-4 w-4" /> CSV para o SendPulse ({sendpulse.out.length})</button>
              <button type="button" onClick={exportarCompleto} className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--text-main)]"><Download className="h-4 w-4" /> CSV completo ({res.length})</button>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              CSV do SendPulse: colunas Email, Name, Primeiro nome, Phone, Curso e Turma, separadas por vírgula. Fica de fora quem não tem e-mail válido ({sendpulse.semEmail}) e e-mails repetidos ({sendpulse.repetidos}). O CSV completo traz CPF, RA e situação, separado por ponto e vírgula para abrir direto no Excel.
            </p>
            <div className="max-h-80 overflow-auto rounded-xl border border-[var(--border)]">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-[var(--bg-card)] text-left text-[var(--text-muted)]"><tr><th className="p-2">Aluno</th><th>E-mail</th><th>Turma</th><th>Situação</th><th>Portal</th><th>Financeiro</th></tr></thead>
                <tbody>
                  {res.slice(0, 100).map((r) => (
                    <tr key={r.aluno_id} className="border-t border-[var(--border)] text-[var(--text-main)]">
                      <td className="p-2">{onAbrirAluno ? <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => onAbrirAluno(r.aluno_id)}>{titulo(r.nome)}</button> : titulo(r.nome)}</td>
                      <td className="max-w-[14rem] truncate">{r.email ?? '—'}</td><td>{r.turma}</td><td>{r.situacao}</td><td>{r.portal ? 'Sim' : 'Não'}</td><td>{r.inadimplente ? 'Inadimplente' : 'Em dia'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {res.length > 100 && <p className="p-2 text-center text-[11px] text-[var(--text-muted)]">Mostrando os 100 primeiros. O CSV traz todos.</p>}
            </div>
          </>
        )}
        {res && res.length === 0 && <p className="text-sm text-[var(--text-muted)]">Nenhum aluno com esses filtros.</p>}
      </div>
    </div>,
    document.body,
  )
}
