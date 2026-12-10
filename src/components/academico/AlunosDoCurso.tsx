import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { withTimeout } from '@/utils/withTimeout'
import { CAMPO } from '../cpa/cpaUi'
import { SituacaoBadge } from './BuscaAlunoGlobal'

type Linha = { aluno_id: number; nome: string; cpf: string | null; ra: string | null; celular: string | null; email: string | null; situacao: string | null; situacao_id: number | null; turma: string | null }
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const cpfMask = (c?: string | null) => { const d = (c ?? '').replace(/\D/g, ''); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : (c ?? '') }

/** Alunos de um cadastro de curso (pelas turmas dele), com atalho para a ficha de cada um. */
export function AlunosDoCurso({ programaId, onAbrir }: { programaId: number; onAbrir?: (alunoId: number) => void }) {
  const [filtro, setFiltro] = useState<'vigentes' | 'todos'>('vigentes')
  const [busca, setBusca] = useState('')
  const q = useQuery({
    queryKey: ['ac-programa-alunos', programaId],
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('ac_programa_alunos', { p_programa_id: programaId }), 20000, 'Alunos do curso')
      if (error) throw error
      return (data ?? []) as Linha[]
    },
  })
  const todos = q.data ?? []
  const vigentes = todos.filter(a => a.situacao_id === 1).length
  const lista = useMemo(() => todos.filter(a => (filtro === 'todos' || a.situacao_id === 1) && (!busca || norm(`${a.nome} ${a.cpf ?? ''} ${a.ra ?? ''}`).includes(norm(busca)))), [todos, filtro, busca])

  if (q.isLoading) return <p className="text-sm text-[var(--text-muted)]">Carregando alunos…</p>
  if (q.error) return <p className="text-sm text-red-500">Não foi possível carregar os alunos.</p>
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input className={`${CAMPO} !pl-9`} placeholder="Buscar por nome, CPF ou RA" value={busca} onChange={e => setBusca(e.target.value)} /></div>
        {([['vigentes', `Vigentes (${vigentes})`], ['todos', `Todos (${todos.length})`]] as const).map(([k, t]) => (
          <button key={k} onClick={() => setFiltro(k)} className={`rounded-full px-3 py-1.5 text-xs font-medium ${filtro === k ? 'bg-primary text-white' : 'bg-[var(--bg-card-hover)] text-[var(--text-muted)]'}`}>{t}</button>))}
      </div>
      {lista.length === 0 ? <p className="text-sm text-[var(--text-muted)]">Nenhum aluno neste cadastro.</p> : (
        <div className="max-h-[50vh] overflow-auto rounded-xl border border-[var(--border)]">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-[var(--bg-card)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><tr><th className="px-3 py-2">Aluno</th><th className="px-3 py-2">RA</th><th className="px-3 py-2">CPF</th><th className="px-3 py-2">Turma</th><th className="px-3 py-2">Situação</th></tr></thead>
            <tbody>{lista.map((a, i) => (
              <tr key={`${a.aluno_id}-${i}`} className="cursor-pointer border-t border-[var(--border)] hover:bg-[var(--bg-card-hover)]" onClick={() => onAbrir?.(a.aluno_id)}>
                <td className="px-3 py-2 font-medium text-primary">{a.nome}</td><td className="px-3 py-2 tabular-nums">{a.ra ?? '—'}</td><td className="px-3 py-2 tabular-nums">{cpfMask(a.cpf) || '—'}</td>
                <td className="px-3 py-2 text-[var(--text-muted)]">{a.turma ?? '—'}</td><td className="px-3 py-2"><SituacaoBadge situacao={a.situacao} /></td></tr>))}</tbody>
          </table>
        </div>)}
      <p className="mt-2 text-xs text-[var(--text-muted)]">{lista.length} {lista.length === 1 ? 'aluno' : 'alunos'}. Clique no nome para abrir a ficha (cadastro, notas, financeiro).</p>
    </div>
  )
}
