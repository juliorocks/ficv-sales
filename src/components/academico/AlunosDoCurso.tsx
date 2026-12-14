import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, Search } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { withTimeout } from '@/utils/withTimeout'
import { CAMPO } from '../cpa/cpaUi'
import { SituacaoBadge } from './BuscaAlunoGlobal'

type Linha = { aluno_id: number; nome: string; cpf: string | null; ra: string | null; celular: string | null; email: string | null; situacao: string | null; situacao_id: number | null; cad_situacao: string | null; turma: string | null; data_matricula: string | null; semestre: string | null; periodo: string | null; programa: string | null }
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const dataBr = (d?: string | null) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR') : '—')
const cpfMask = (c?: string | null) => { const d = (c ?? '').replace(/\D/g, ''); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : (c ?? '') }
const periodoDe = (a: Linha) => [a.semestre, a.periodo].filter(Boolean).join(' · ') || 'Sem período'
const Chip = ({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} className={`rounded-full px-3 py-1.5 text-xs font-medium ${ativo ? 'bg-primary text-white' : 'bg-[var(--bg-card-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)]'}`}>{children}</button>)

/**
 * Alunos de um ou mais cadastros de curso (pelas turmas deles), com filtros e atalho para a ficha de cada um.
 * `completo` mostra os filtros de situação, cadastro do aluno (ativo/inativo), período e cadastro do curso, e o CSV.
 */
export function AlunosDoCurso({ programaIds, onAbrir, completo }: { programaIds: number[]; onAbrir?: (alunoId: number) => void; completo?: boolean }) {
  const [sit, setSit] = useState('vigentes')
  const [cad, setCad] = useState('todos')
  const [per, setPer] = useState('todos')
  const [prog, setProg] = useState('todos')
  const [busca, setBusca] = useState('')
  const chave = programaIds.join(',')
  const q = useQuery({
    queryKey: ['ac-programas-alunos', chave],
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('ac_programas_alunos', { p_ids: programaIds }), 30000, 'Alunos do curso')
      if (error) throw error
      return (data ?? []) as Linha[]
    },
  })
  const todos = q.data ?? []
  const situacoes = useMemo(() => { const m = new Map<string, number>(); todos.forEach(a => m.set(a.situacao ?? 'Sem situação', (m.get(a.situacao ?? 'Sem situação') ?? 0) + 1)); return [...m.entries()].sort((x, y) => y[1] - x[1]) }, [todos])
  const periodos = useMemo(() => [...new Set(todos.map(periodoDe))].sort((x, y) => y.localeCompare(x)), [todos])
  const programas = useMemo(() => [...new Set(todos.map(a => a.programa ?? ''))].filter(Boolean).sort(), [todos])
  const vigentes = todos.filter(a => a.situacao_id === 1).length
  const lista = useMemo(() => todos.filter(a =>
    (sit === 'todos' || (sit === 'vigentes' ? a.situacao_id === 1 : (a.situacao ?? 'Sem situação') === sit)) &&
    (cad === 'todos' || (cad === 'ativo' ? a.cad_situacao === 'Ativo' : a.cad_situacao !== 'Ativo')) &&
    (per === 'todos' || periodoDe(a) === per) && (prog === 'todos' || a.programa === prog) &&
    (!busca || norm(`${a.nome} ${a.cpf ?? ''} ${a.ra ?? ''}`).includes(norm(busca)))).sort((x, y) => (y.data_matricula ?? '').localeCompare(x.data_matricula ?? '') || x.nome.localeCompare(y.nome)), [todos, sit, cad, per, prog, busca])

  function csv() {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const linhas = [['Nome', 'RA', 'CPF', 'Celular', 'E-mail', 'Situação', 'Cadastro do aluno', 'Período', 'Turma', 'Data da matrícula', 'Cadastro do curso'], ...lista.map(a => [a.nome, a.ra, cpfMask(a.cpf), a.celular, a.email, a.situacao, a.cad_situacao, periodoDe(a), a.turma, dataBr(a.data_matricula), a.programa])]
    const url = URL.createObjectURL(new Blob(['\ufeff' + linhas.map(l => l.map(esc).join(';')).join('\n')], { type: 'text/csv;charset=utf-8' }))
    const el = document.createElement('a'); el.href = url; el.download = 'alunos-do-curso.csv'; el.click(); URL.revokeObjectURL(url)
  }

  if (q.isLoading) return <p className="text-sm text-[var(--text-muted)]">Carregando alunos…</p>
  if (q.error) return <p className="text-sm text-red-500">Não foi possível carregar os alunos.</p>
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input className={`${CAMPO} !pl-9`} placeholder="Buscar por nome, CPF ou RA" value={busca} onChange={e => setBusca(e.target.value)} /></div>
        {!completo && <><Chip ativo={sit === 'vigentes'} onClick={() => setSit('vigentes')}>Vigentes ({vigentes})</Chip><Chip ativo={sit === 'todos'} onClick={() => setSit('todos')}>Todos ({todos.length})</Chip></>}
        {completo && <button type="button" onClick={csv} disabled={!lista.length} className="flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text-main)] hover:bg-white/5 disabled:opacity-50"><Download className="h-3.5 w-3.5" />CSV</button>}
      </div>
      {completo && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5"><span className="w-20 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Situação</span>
            <Chip ativo={sit === 'vigentes'} onClick={() => setSit('vigentes')}>Vigentes ({vigentes})</Chip>
            {situacoes.filter(([s]) => s !== 'Vigente').map(([s, n]) => <Chip key={s} ativo={sit === s} onClick={() => setSit(s)}>{s} ({n})</Chip>)}
            <Chip ativo={sit === 'todos'} onClick={() => setSit('todos')}>Todas ({todos.length})</Chip></div>
          <div className="flex flex-wrap items-center gap-1.5"><span className="w-20 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Cadastro</span>
            {([['todos', 'Todos'], ['ativo', 'Ativos'], ['inativo', 'Inativos']] as const).map(([k, t]) => <Chip key={k} ativo={cad === k} onClick={() => setCad(k)}>{t}</Chip>)}</div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-20 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Período</span>
            <select className={`${CAMPO} !w-auto`} value={per} onChange={e => setPer(e.target.value)}><option value="todos">Todos os períodos</option>{periodos.map(x => <option key={x} value={x}>{x}</option>)}</select>
            {programas.length > 1 && <select className={`${CAMPO} !w-auto`} value={prog} onChange={e => setProg(e.target.value)}><option value="todos">Todos os cadastros</option>{programas.map(x => <option key={x} value={x}>{x}</option>)}</select>}
          </div>
        </div>
      )}
      {lista.length === 0 ? <p className="text-sm text-[var(--text-muted)]">Nenhum aluno com esses filtros.</p> : (
        <div className="max-h-[50vh] overflow-auto rounded-xl border border-[var(--border)]">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-[var(--bg-card)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><tr><th className="px-3 py-2">Aluno</th><th className="px-3 py-2">RA</th><th className="px-3 py-2">CPF</th>{completo && <th className="px-3 py-2">Período</th>}<th className="px-3 py-2">Turma</th><th className="px-3 py-2">Matrícula</th><th className="px-3 py-2">Situação</th></tr></thead>
            <tbody>{lista.map((a, i) => (
              <tr key={`${a.aluno_id}-${i}`} className="cursor-pointer border-t border-[var(--border)] hover:bg-[var(--bg-card-hover)]" onClick={() => onAbrir?.(a.aluno_id)}>
                <td className="px-3 py-2 font-medium text-primary">{a.nome}</td><td className="px-3 py-2 tabular-nums">{a.ra ?? '—'}</td><td className="px-3 py-2 tabular-nums">{cpfMask(a.cpf) || '—'}</td>
                {completo && <td className="px-3 py-2 text-[var(--text-muted)]">{periodoDe(a)}</td>}
                <td className="px-3 py-2 text-[var(--text-muted)]">{a.turma ?? '—'}</td><td className="px-3 py-2 tabular-nums">{dataBr(a.data_matricula)}</td><td className="px-3 py-2"><SituacaoBadge situacao={a.situacao} /></td></tr>))}</tbody>
          </table>
        </div>)}
      <p className="text-xs text-[var(--text-muted)]">{lista.length} {lista.length === 1 ? 'aluno' : 'alunos'}. Clique no nome para abrir a ficha (cadastro, notas, financeiro).</p>
    </div>
  )
}
