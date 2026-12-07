/**
 * Revisão do histórico anterior: nomes das planilhas do Prime e do Sponte antigo que não casaram sozinhos com um aluno
 * (mais de um cadastro com o mesmo nome, ou nenhum). A secretaria liga a um aluno ou ignora. RPCs legado_revisao_*.
 */
import React, { useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Search, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { showError, showSuccess } from '@/utils/toast'
import { withTimeout } from '@/utils/withTimeout'
import { useDebounce } from '@/hooks/use-debounce'
import { CAMPO } from '../cpa/cpaUi'

type Sugestao = { aluno_id: number; nome: string; ra: string | null; cpf: string | null; situacao: string | null; cursos: string[] | null }
type Grupo = { nome: string; motivo: 'ambiguo' | 'sem_match'; linhas: number; fontes: string[]; ano_min: number | null; ano_max: number | null; cursos: string[] | null; sugestoes: Sugestao[] }
type Achado = { aluno_id: number; nome: string; cpf: string | null; ra: string | null; situacao: string | null; curso: string | null }

const FONTE: Record<string, string> = { prime_historico: 'Prime · histórico', prime_notas: 'Prime · notas por corte', prime_parciais: 'Prime · parciais', sponte_historico: 'Sponte antigo · histórico', sponte_retroativo: 'Sponte antigo · por turma' }
const cpfParcial = (c: string | null) => { const d = (c ?? '').replace(/\D/g, ''); return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : '—' }

export function LegadoRevisao({ onFechar, onAbrirAluno }: { onFechar: () => void; onAbrirAluno?: (id: number) => void }) {
  const qc = useQueryClient()
  const lista = useQuery({
    queryKey: ['legado-revisao'],
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('legado_revisao_listar'), 25000, 'Revisão do histórico anterior')
      if (error) throw error
      return (data ?? []) as Grupo[]
    },
  })
  const agir = useMutation({
    mutationFn: async (a: { nome: string; alunoId?: number }) => {
      await supabase.auth.getSession()
      const r = a.alunoId != null
        ? await supabase.rpc('legado_revisao_ligar', { p_nome: a.nome, p_aluno_id: a.alunoId })
        : await supabase.rpc('legado_revisao_ignorar', { p_nome: a.nome })
      if (r.error) throw r.error
      return r.data as number
    },
    onSuccess: (n, a) => { showSuccess(a.alunoId != null ? `${n} registros ligados ao aluno.` : `${n} registros ignorados.`); qc.invalidateQueries({ queryKey: ['legado-revisao'] }); if (a.alunoId != null) qc.invalidateQueries({ queryKey: ['historico-legado', a.alunoId] }) },
    onError: () => showError('Não foi possível salvar. Tente de novo.'),
  })
  const grupos = lista.data ?? []
  return createPortal(
    <div className="fixed inset-0 z-[140] flex items-start justify-center overflow-y-auto bg-black/60 p-3 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <div className="relative w-full max-w-4xl space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-main,var(--bg-card))] p-4 shadow-2xl sm:p-5">
        <button type="button" onClick={onFechar} aria-label="Fechar" className="absolute right-3 top-3 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/10"><X className="h-5 w-5" /></button>
        <div>
          <h3 className="text-lg font-semibold text-[var(--text-main)]">Revisão do histórico anterior</h3>
          <p className="text-xs text-[var(--text-muted)]">Notas dos sistemas antigos (Prime e Sponte) que o sistema não conseguiu ligar sozinho a um aluno. Escolha o aluno certo, ou ignore se a pessoa não precisa do histórico aqui.</p>
        </div>
        {lista.isLoading && <p className="flex items-center gap-2 text-sm text-[var(--text-muted)]"><Loader2 className="h-4 w-4 animate-spin" />Carregando…</p>}
        {lista.error && <p className="text-sm text-red-500">Não foi possível carregar a lista.</p>}
        {!lista.isLoading && !lista.error && grupos.length === 0 && <p className="text-sm text-[var(--text-muted)]">Nada pendente: todos os nomes foram ligados ou ignorados.</p>}
        {grupos.length > 0 && <p className="text-xs text-[var(--text-muted)]">{grupos.length} {grupos.length === 1 ? 'nome pendente' : 'nomes pendentes'}</p>}
        <div className="space-y-3">
          {grupos.map((g) => <Cartao key={g.nome} g={g} ocupado={agir.isPending} onLigar={(id) => agir.mutate({ nome: g.nome, alunoId: id })} onIgnorar={() => agir.mutate({ nome: g.nome })} onAbrirAluno={onAbrirAluno} />)}
        </div>
      </div>
    </div>, document.body)
}

function Cartao({ g, ocupado, onLigar, onIgnorar, onAbrirAluno }: { g: Grupo; ocupado: boolean; onLigar: (id: number) => void; onIgnorar: () => void; onAbrirAluno?: (id: number) => void }) {
  const [q, setQ] = useState('')
  const qd = useDebounce(q, 350)
  const busca = useQuery({
    queryKey: ['legado-revisao-busca', qd],
    enabled: qd.trim().length >= 3,
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('aluno_buscar', { p_q: qd }), 15000, 'Busca')
      if (error) throw error
      return (data ?? []) as Achado[]
    },
  })
  const anos = g.ano_min ? (g.ano_min === g.ano_max ? String(g.ano_min) : `${g.ano_min}–${g.ano_max}`) : null
  return (
    <div className="glass-card space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-[var(--text-main)]">{g.nome}</p>
          <p className="text-xs text-[var(--text-muted)]">
            {g.motivo === 'ambiguo' ? 'Mais de um cadastro com esse nome' : 'Nenhum cadastro com esse nome'} · {g.linhas} registros{anos ? ` · ${anos}` : ''} · {g.fontes.map((f) => FONTE[f] ?? f).join(', ')}
          </p>
          {g.cursos && g.cursos.length > 0 && <p className="text-xs text-[var(--text-muted)]">Cursos nas planilhas: {g.cursos.slice(0, 4).join('; ')}</p>}
        </div>
        <button type="button" disabled={ocupado} onClick={onIgnorar} className="rounded-lg border border-[var(--border)] px-3 py-1 text-xs text-[var(--text-muted)] hover:bg-white/10 disabled:opacity-50">Ignorar</button>
      </div>
      {g.sugestoes.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Candidatos</p>
          {g.sugestoes.map((s) => (
            <Linha key={s.aluno_id} nome={s.nome} ra={s.ra} cpf={s.cpf} situacao={s.situacao} cursos={s.cursos ?? []} ocupado={ocupado} onLigar={() => onLigar(s.aluno_id)} onAbrir={onAbrirAluno ? () => onAbrirAluno(s.aluno_id) : undefined} />
          ))}
        </div>
      )}
      <div>
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input className={`${CAMPO} !pl-9`} placeholder="Buscar outro aluno (nome, CPF ou RA)" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {busca.isFetching && <p className="mt-1 text-xs text-[var(--text-muted)]">Buscando…</p>}
        <div className="mt-2 space-y-2">
          {(busca.data ?? []).slice(0, 6).map((s) => (
            <Linha key={s.aluno_id} nome={s.nome} ra={s.ra} cpf={s.cpf} situacao={s.situacao} cursos={s.curso ? [s.curso] : []} ocupado={ocupado} onLigar={() => onLigar(s.aluno_id)} onAbrir={onAbrirAluno ? () => onAbrirAluno(s.aluno_id) : undefined} />
          ))}
        </div>
      </div>
    </div>
  )
}

function Linha({ nome, ra, cpf, situacao, cursos, ocupado, onLigar, onAbrir }: { nome: string; ra: string | null; cpf: string | null; situacao: string | null; cursos: string[]; ocupado: boolean; onLigar: () => void; onAbrir?: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] px-3 py-2">
      <div className="min-w-0">
        <p className="text-sm text-[var(--text-main)]">{nome} <span className="text-xs text-[var(--text-muted)]">· RA {ra ?? '—'} · CPF {cpfParcial(cpf)} · {situacao ?? '—'}</span></p>
        {cursos.length > 0 && <p className="truncate text-xs text-[var(--text-muted)]">{cursos.slice(0, 3).join('; ')}</p>}
      </div>
      <div className="flex gap-2">
        {onAbrir && <button type="button" onClick={onAbrir} className="rounded-lg border border-[var(--border)] px-3 py-1 text-xs text-[var(--text-main)] hover:bg-white/10">Ver ficha</button>}
        <button type="button" disabled={ocupado} onClick={onLigar} className="rounded-lg bg-primary px-3 py-1 text-xs font-medium text-white disabled:opacity-50">É este aluno</button>
      </div>
    </div>
  )
}
