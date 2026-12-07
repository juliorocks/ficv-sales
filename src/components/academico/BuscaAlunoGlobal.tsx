/**
 * Busca rápida de aluno (estilo "Pesquisar por alunos" do Sponte): abre de qualquer tela pelo menu ou por Ctrl/Cmd+K,
 * lista os alunos e oferece atalhos que abrem o Prontuário já na aba escolhida.
 */
import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { Search, User, GraduationCap, Wallet, MonitorPlay, BookOpen, MessageSquare, X, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { withTimeout } from '@/utils/withTimeout'
import { useDebounce } from '@/hooks/use-debounce'
import type { AbaProntuario } from './ProntuarioAluno'

type Achado = { aluno_id: number; nome: string; cpf: string | null; ra: string | null; situacao: string | null; curso: string | null }

export const ATALHOS: { aba: AbaProntuario; titulo: string; Icon: React.ElementType }[] = [
  { aba: 'resumo', titulo: 'Cadastro e matrículas', Icon: User },
  { aba: 'notas', titulo: 'Notas e histórico', Icon: GraduationCap },
  { aba: 'financeiro', titulo: 'Financeiro', Icon: Wallet },
  { aba: 'moodle', titulo: 'Moodle (EAD)', Icon: MonitorPlay },
  { aba: 'ava', titulo: 'AVA', Icon: BookOpen },
  { aba: 'atendimento', titulo: 'Atendimento', Icon: MessageSquare },
]

const norm = (t?: string | null) => (t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
// verde = vigente; laranja = pré-matrícula, trancado, encerrado; vermelho = cancelado, rescindido
export function SituacaoBadge({ situacao }: { situacao?: string | null }) {
  const t = norm(situacao)
  const [cor, rotulo] = t.startsWith('vigente') ? ['bg-emerald-500/15 text-emerald-600', situacao]
    : /pre|tranc|encerr/.test(t) ? ['bg-orange-500/15 text-orange-600', situacao]
    : /cancel|rescind/.test(t) ? ['bg-red-500/15 text-red-600', situacao]
    : ['bg-slate-500/15 text-[var(--text-muted)]', situacao || 'Sem matrícula']
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${cor}`}>{rotulo}</span>
}

const mascaraCpf = (c?: string | null) => { const d = (c ?? '').replace(/\D/g, ''); return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : (c ?? '') }

export function BuscaAlunoGlobal({ aberta, onFechar, onAbrir }: { aberta: boolean; onFechar: () => void; onAbrir: (alunoId: number, aba: AbaProntuario) => void }) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const qd = useDebounce(q, 300)

  useEffect(() => { if (aberta) { setQ(''); setSel(0); setTimeout(() => inputRef.current?.focus(), 30) } }, [aberta])
  useEffect(() => {
    if (!aberta) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [aberta, onFechar])

  const busca = useQuery({
    queryKey: ['prontuario-busca', qd],
    enabled: aberta && qd.trim().length >= 2,
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('aluno_buscar', { p_q: qd }), 15000, 'Busca')
      if (error) throw error
      return (data ?? []) as Achado[]
    },
  })
  const lista = busca.data ?? []
  useEffect(() => { setSel(0) }, [qd])

  if (!aberta) return null
  const abrir = (id: number, aba: AbaProntuario) => { onAbrir(id, aba); onFechar() }
  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, lista.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
    else if (e.key === 'Enter' && lista[sel]) abrir(lista[sel].aluno_id, 'resumo')
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-start justify-center bg-black/40 p-4 pt-[12vh]" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3">
          <Search className="h-5 w-5 text-[var(--text-muted)]" />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={teclas}
            placeholder="Pesquisar aluno por nome, CPF, RA ou código"
            className="flex-1 bg-transparent text-base text-[var(--text-main)] outline-none placeholder:text-[var(--text-muted)]" />
          {busca.isFetching && <Loader2 className="h-4 w-4 animate-spin text-[var(--text-muted)]" />}
          <button type="button" onClick={onFechar} className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-main)]" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        <div className="max-h-[60vh] overflow-auto p-2">
          {qd.trim().length < 2 && <p className="p-4 text-sm text-[var(--text-muted)]">Digite ao menos 2 letras. Enter abre o prontuário; os ícones abrem direto na aba. Atalho: Ctrl/Cmd + K.</p>}
          {qd.trim().length >= 2 && !busca.isFetching && busca.error && <p className="p-4 text-sm text-red-500">Não foi possível buscar.</p>}
          {qd.trim().length >= 2 && !busca.isFetching && !busca.error && lista.length === 0 && <p className="p-4 text-sm text-[var(--text-muted)]">Nenhum aluno encontrado.</p>}
          {lista.map((a, i) => (
            <div key={a.aluno_id} onMouseEnter={() => setSel(i)}
              className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-3 py-2.5 ${i === sel ? 'bg-[var(--bg-card-hover)]' : ''}`}>
              <button type="button" onClick={() => abrir(a.aluno_id, 'resumo')} className="min-w-0 flex-1 text-left">
                <p className="truncate text-sm font-semibold text-[var(--text-main)]">{a.nome}</p>
                <p className="mt-0.5 flex items-center gap-2 text-xs text-[var(--text-muted)]"><SituacaoBadge situacao={a.situacao} /><span className="truncate">{[a.curso, a.ra && `RA ${a.ra}`, a.cpf && mascaraCpf(a.cpf)].filter(Boolean).join(' · ')}</span></p>
              </button>
              <div className="flex gap-1">
                {ATALHOS.map(({ aba, titulo, Icon }) => (
                  <button key={aba} type="button" title={titulo} aria-label={titulo} onClick={() => abrir(a.aluno_id, aba)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-500/15 text-[var(--text-muted)] transition-colors hover:bg-primary hover:text-white">
                    <Icon className="h-4 w-4" />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  )
}
