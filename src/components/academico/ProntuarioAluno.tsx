/**
 * Prontuário do aluno (menu "Prontuário", secretaria/coordenação/agente/admin): a vida inteira do aluno numa tela só,
 * lida do NOSSO banco (cadastro e histórico espelhados do Sponte, mais Portal, chamados, atendimento e CPA).
 * Dados pelas RPCs aluno_buscar e aluno_prontuario (SECURITY DEFINER, checam o papel).
 */
import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, GraduationCap, Loader2, Search, Users, UserCheck, Clock, Archive, UserX, Globe, AlertTriangle, UserPlus, ArrowLeft, X, Download, Pencil, User, Camera, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/use-auth'
import { showError, showSuccess } from '@/utils/toast'
import { withTimeout } from '@/utils/withTimeout'
import { useDebounce } from '@/hooks/use-debounce'
import { CAMPO, Inp } from '../cpa/cpaUi'
import { parteNome } from '@/utils/cursoNome'
import { ATALHOS, SituacaoBadge } from './BuscaAlunoGlobal'
import { LeadDialogById } from '../kanban/LeadDialogById'
import { TicketDetail } from '../tickets/TicketDetail'
import type { Ticket } from '@/types/database'
import { CursosEmAbas, type ItemAgr } from './CursosEmAbas'
import { LegadoRevisao } from './LegadoRevisao'
import { DocumentosAluno } from './DocumentosAluno'
import { DocumentosEmitidos } from '../documentos/DocumentosEmitidos'
import { HistoricoAnterior, legadoParaModelos, useHistoricoLegado } from './HistoricoAnterior'
import { HistoricoEscolar, useHistoricoManual, type ItemOrigem, type ModeloHistorico } from './HistoricoEscolar'

type Achado = { aluno_id: number; nome: string; cpf: string | null; ra: string | null; situacao: string | null; curso: string | null }
export type AbaProntuario = 'resumo' | 'notas' | 'moodle' | 'ava' | 'financeiro' | 'atendimento'
const ABAS = [['resumo', 'Resumo'], ['notas', 'Notas e histórico'], ['moodle', 'Moodle (EAD)'], ['ava', 'AVA'], ['financeiro', 'Financeiro'], ['atendimento', 'Atendimento']] as const

const brData = (s?: string | null) => (s ? new Date(s.length === 10 ? `${s}T12:00:00` : s).toLocaleDateString('pt-BR') : '—')
const brMoeda = (v?: number | null) => (v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const mascaraCpf = (c?: string | null) => { const d = (c ?? '').replace(/\D/g, ''); return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : (c ?? '—') }

function Campo({ rotulo, valor }: { rotulo: string; valor?: string | number | null }) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">{rotulo}</p>
      <p className="text-sm text-[var(--text-main)] break-words">{valor === null || valor === undefined || valor === '' ? '—' : valor}</p>
    </div>
  )
}
const Bloco = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <div className="glass-card p-5 space-y-3">
    <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">{titulo}</p>
    {children}
  </div>
)
const Vazio = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-[var(--text-muted)]">{children}</p>

export type AlvoProntuario = { id: number; aba: AbaProntuario; n: number }

type Resumo = Record<string, number | string | null>
const nf = (v: unknown) => Number(v ?? 0).toLocaleString('pt-BR')
const pct = (a: unknown, b: unknown) => (Number(b) ? `${Math.round((Number(a) / Number(b)) * 100)}%` : '–')

function Numero({ icon: Icon, titulo, valor, nota, tom = 'text-primary', onClick }: { icon: React.ElementType; titulo: string; valor: string; nota?: string; tom?: string; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className="glass-card p-4 text-left transition hover:ring-2 hover:ring-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]"><Icon className={`h-4 w-4 ${tom}`} />{titulo}</div>
      <p className="mt-2 text-2xl font-bold text-[var(--text-main)]">{valor}</p>
      {nota && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{nota}</p>}
    </button>
  )
}


type LinhaAluno = { aluno_id: number; nome: string | null; cpf: string | null; ra: string | null; celular: string | null; email: string | null; situacao: string | null; curso: string | null; total: number }
const TAM = 50

function ListaSegmento({ segmento, titulo, onFechar, onAbrir }: { segmento: string; titulo: string; onFechar: () => void; onAbrir: (id: number) => void }) {
  const [q, setQ] = useState('')
  const [linhas, setLinhas] = useState<LinhaAluno[]>([])
  const [total, setTotal] = useState(0)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState(false)
  const qd = useDebounce(q, 350)

  async function buscar(offset: number, limite = TAM): Promise<LinhaAluno[]> {
    const { data, error } = await withTimeout(supabase.rpc('alunos_lista', { p_segmento: segmento, p_q: qd || null, p_limit: limite, p_offset: offset }), 30000, 'Lista')
    if (error) throw error
    return (data ?? []) as LinhaAluno[]
  }
  useEffect(() => {
    let vivo = true
    setCarregando(true); setErro(false)
    buscar(0).then((r) => { if (vivo) { setLinhas(r); setTotal(r[0] ? Number(r[0].total) : 0) } })
      .catch(() => vivo && setErro(true)).finally(() => vivo && setCarregando(false))
    return () => { vivo = false }
  }, [segmento, qd])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onFechar])

  async function maisUm() {
    setCarregando(true)
    try { const r = await buscar(linhas.length); setLinhas((a) => [...a, ...r]) } catch { setErro(true) } finally { setCarregando(false) }
  }
  async function csv() {
    setCarregando(true)
    try {
      const r = await buscar(0, 6000)
      const cel = (v: string | null) => `"${(v ?? '').replace(/"/g, '""')}"`
      const txt = ['Nome;CPF;RA;Celular;E-mail;Situação;Curso', ...r.map((a) => [a.nome, a.cpf, a.ra, a.celular, a.email, a.situacao, a.curso].map(cel).join(';'))].join('\n')
      const url = URL.createObjectURL(new Blob(['\ufeff' + txt], { type: 'text/csv;charset=utf-8' }))
      const el = document.createElement('a'); el.href = url; el.download = `alunos-${segmento}.csv`; el.click(); URL.revokeObjectURL(url)
    } catch { setErro(true) } finally { setCarregando(false) }
  }

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-[var(--border)] p-4">
          <div className="mr-auto">
            <h3 className="text-lg font-bold text-[var(--text-main)]">{titulo}</h3>
            <p className="text-xs text-[var(--text-muted)]">{carregando && !linhas.length ? 'Carregando…' : `${total.toLocaleString('pt-BR')} aluno${total === 1 ? '' : 's'}${qd ? ' na busca' : ''}`}</p>
          </div>
          <button type="button" onClick={csv} disabled={carregando || !total} className="flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text-main)] hover:bg-white/5 disabled:opacity-50"><Download className="h-3.5 w-3.5" />CSV</button>
          <button type="button" onClick={onFechar} className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/5" aria-label="Fechar"><X className="h-5 w-5" /></button>
        </div>
        <div className="border-b border-[var(--border)] p-3">
          <Inp placeholder="Filtrar esta lista por nome ou CPF" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {erro && <p className="p-4 text-sm text-red-500">Não foi possível carregar a lista.</p>}
          {!erro && !carregando && linhas.length === 0 && <Vazio>Nenhum aluno nesta lista.</Vazio>}
          {linhas.map((a) => (
            <button key={a.aluno_id} type="button" onClick={() => onAbrir(a.aluno_id)} className="w-full rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-card-hover)]">
              <p className="text-sm font-medium text-[var(--text-main)]">{a.nome ?? `Aluno ${a.aluno_id}`}</p>
              <p className="mt-0.5 flex items-center gap-2 text-xs text-[var(--text-muted)]"><SituacaoBadge situacao={a.situacao} /><span className="truncate">{[a.curso, a.ra && `RA ${a.ra}`, a.cpf && mascaraCpf(a.cpf), a.celular].filter(Boolean).join(' · ')}</span></p>
            </button>
          ))}
          {linhas.length < total && (
            <button type="button" onClick={maisUm} disabled={carregando} className="mx-auto my-3 block rounded-lg border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-main)] hover:bg-white/5 disabled:opacity-50">
              {carregando ? 'Carregando…' : `Mostrar mais (${(total - linhas.length).toLocaleString('pt-BR')} restantes)`}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

function ResumoAlunos({ onAbrir }: { onAbrir: (id: number) => void }) {
  const [aberto, setAberto] = useState<{ segmento: string; titulo: string } | null>(null)
  const abrir = (segmento: string, titulo: string) => () => setAberto({ segmento, titulo })
  const { data: r, isLoading, error } = useQuery({
    queryKey: ['alunos-resumo'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('alunos_resumo'), 20000, 'Resumo')
      if (error) throw error
      return data as Resumo
    },
  })
  if (isLoading) return <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]"><Loader2 className="h-4 w-4 animate-spin" />Carregando números…</div>
  if (error || !r) return <p className="text-sm text-[var(--text-muted)]">Não foi possível carregar o resumo.</p>
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Numero icon={Users} onClick={abrir('total', 'Total na base')} titulo="Total na base" valor={nf(r.total_base)} nota={`${nf(r.cadastro_ativo)} ativos · ${nf(r.cadastro_inativo)} inativos`} />
        <Numero icon={UserCheck} tom="text-emerald-500" onClick={abrir('vigentes', 'Matriculados (vigentes)')} titulo="Matriculados (vigentes)" valor={nf(r.vigentes)} nota={`${pct(r.vigentes, r.total_base)} da base`} />
        <Numero icon={GraduationCap} onClick={abrir('vigentes_graduacao', 'Vigentes na graduação')} titulo="Vigentes na graduação" valor={nf(r.vigentes_graduacao)} nota={`${pct(r.vigentes_graduacao, r.vigentes)} dos vigentes`} />
        <Numero icon={GraduationCap} tom="text-violet-500" onClick={abrir('vigentes_pos', 'Vigentes na pós-graduação')} titulo="Vigentes na pós-graduação" valor={nf(r.vigentes_pos)} nota={`${pct(r.vigentes_pos, r.vigentes)} dos vigentes`} />
        <Numero icon={Clock} tom="text-amber-500" onClick={abrir('pre_e_trancados', 'Pré-matrícula e trancados')} titulo="Pré-matrícula" valor={nf(r.pre_matricula)} nota={`${nf(r.trancados)} trancados`} />
        <Numero icon={Archive} tom="text-slate-400" onClick={abrir('encerrados', 'Encerrados')} titulo="Encerrados" valor={nf(r.encerrados)} nota="concluíram ou terminaram o período" />
        <Numero icon={UserX} tom="text-red-500" onClick={abrir('cancelados_rescindidos', 'Cancelados e rescindidos')} titulo="Cancelados e rescindidos" valor={nf(Number(r.cancelados) + Number(r.rescindidos))} nota={`${nf(r.cancelados)} cancelados · ${nf(r.rescindidos)} rescindidos`} />
        <Numero icon={Globe} tom="text-sky-500" onClick={abrir('vigentes_com_portal', 'Vigentes com acesso ao Portal')} titulo="Vigentes com acesso ao Portal" valor={nf(r.vigentes_com_portal)} nota={`${pct(r.vigentes_com_portal, r.vigentes)} dos vigentes`} />
        <Numero icon={AlertTriangle} tom="text-orange-500" onClick={abrir('vigentes_inadimplentes', 'Vigentes inadimplentes')} titulo="Vigentes inadimplentes" valor={nf(r.vigentes_inadimplentes)} nota={`${pct(r.vigentes_inadimplentes, r.vigentes)} dos vigentes`} />
      </div>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
        <button type="button" onClick={abrir('novos_30d', 'Cadastros novos (30 dias)')} className="flex items-center gap-1 hover:text-primary hover:underline"><UserPlus className="h-3 w-3" />{nf(r.novos_30d)} cadastros novos nos últimos 30 dias</button>
        {Number(r.vigentes_sem_email) > 0 && <button type="button" onClick={abrir('vigentes_sem_email', 'Vigentes sem e-mail')} className="hover:text-primary hover:underline">{nf(r.vigentes_sem_email)} vigentes sem e-mail</button>}
        {Number(r.vigentes_sem_cpf) > 0 && <button type="button" onClick={abrir('vigentes_sem_cpf', 'Vigentes sem CPF')} className="hover:text-primary hover:underline">{nf(r.vigentes_sem_cpf)} vigentes sem CPF</button>}
        {r.atualizado_em && <span>Cadastro do Sponte lido em {new Date(String(r.atualizado_em)).toLocaleDateString('pt-BR')}</span>}
      </p>
      {aberto && <ListaSegmento segmento={aberto.segmento} titulo={aberto.titulo} onFechar={() => setAberto(null)} onAbrir={(id) => { setAberto(null); onAbrir(id) }} />}
    </div>
  )
}

export function ProntuarioAluno({ alvo }: { alvo?: AlvoProntuario | null }) {
  const { user: usuario } = useAuth()
  const [revisaoAberta, setRevisaoAberta] = useState(false)
  const [emitidosAberto, setEmitidosAberto] = useState(false)
  const [q, setQ] = useState('')
  const [alunoId, setAlunoId] = useState<number | null>(alvo?.id ?? null)
  const [aba, setAba] = useState<AbaProntuario>(alvo?.aba ?? 'resumo')
  useEffect(() => { if (alvo) { setAlunoId(alvo.id); setAba(alvo.aba) } }, [alvo])
  const qd = useDebounce(q, 350)

  const busca = useQuery({
    queryKey: ['prontuario-busca', qd],
    enabled: qd.trim().length >= 2,
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('aluno_buscar', { p_q: qd }), 15000, 'Busca')
      if (error) throw error
      return (data ?? []) as Achado[]
    },
  })
  const ficha = useQuery({
    queryKey: ['prontuario', alunoId],
    enabled: alunoId != null,
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('aluno_prontuario', { p_aluno_id: alunoId }), 20000, 'Prontuário')
      if (error) throw error
      return data as any
    },
  })
  const qc = useQueryClient()
  const foto = useQuery({
    queryKey: ['aluno-foto', alunoId],
    enabled: alunoId != null,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data } = await withTimeout(supabase.rpc('aluno_foto', { p_aluno_id: alunoId }), 15000, 'Foto')
      return (data ?? null) as { foto: string; origem: 'sponte' | 'moodle' } | null
    },
  })
  const [chamadoAberto, setChamadoAberto] = useState(false)
  const fecharFicha = () => { setAlunoId(null); setAba('resumo'); setChamadoAberto(false) }
  useEffect(() => {
    if (alunoId == null) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') fecharFicha() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [alunoId])
  const d = ficha.data
  const c = d?.cadastro
  const nome = c?.nome ?? d?.matriculas?.[0]?.aluno ?? ''

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold text-[var(--text-main)]">Alunos</h2>
          <p className="text-sm text-[var(--text-muted)]">Os números da base e, ao buscar, tudo do aluno em um lugar: cadastro, matrículas, notas, financeiro e atendimento.</p>
        </div>
        {['admin', 'secretaria', 'coordenador'].includes(String(usuario?.role ?? '')) && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setEmitidosAberto(true)} className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-main)] hover:bg-white/10">Documentos emitidos</button>
            <button type="button" onClick={() => setRevisaoAberta(true)} className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-main)] hover:bg-white/10">Revisar histórico anterior</button>
          </div>
        )}
      </div>
      {emitidosAberto && <DocumentosEmitidos onFechar={() => setEmitidosAberto(false)} onAbrirAluno={(id) => { setAlunoId(id); setAba('resumo') }} />}
      {revisaoAberta && <LegadoRevisao onFechar={() => setRevisaoAberta(false)} onAbrirAluno={(id) => { setAlunoId(id); setAba('resumo') }} />}

      <ResumoAlunos onAbrir={(id) => { setAlunoId(id); setAba('resumo') }} />

      <div className="relative">
        <Search className="absolute left-4 top-3.5 h-5 w-5 text-[var(--text-muted)]" />
        <Inp className="!h-12 pl-12 !text-base" placeholder="Buscar aluno por nome, CPF, RA ou código" autoFocus value={q} onChange={(e) => setQ(e.target.value)} />
        {qd.trim().length >= 2 && (busca.isFetching || busca.data) && (
          <div className="absolute z-20 mt-1 w-full glass-card max-h-80 overflow-auto p-1">
            {busca.isFetching && <p className="p-3 text-sm text-[var(--text-muted)]">Buscando…</p>}
            {!busca.isFetching && busca.error && <p className="p-3 text-sm text-red-500">Não foi possível buscar.</p>}
            {!busca.isFetching && busca.data?.length === 0 && <p className="p-3 text-sm text-[var(--text-muted)]">Nenhum aluno encontrado.</p>}
            {busca.data?.map((a) => (
              <div key={a.aluno_id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-3 py-2.5 hover:bg-[var(--bg-card-hover)]">
                <button type="button" onClick={() => { setAlunoId(a.aluno_id); setAba('resumo'); setQ('') }} className="min-w-0 flex-1 text-left">
                  <p className="truncate text-sm font-semibold text-[var(--text-main)]">{a.nome}</p>
                  <p className="mt-0.5 flex items-center gap-2 text-xs text-[var(--text-muted)]"><SituacaoBadge situacao={a.situacao} /><span className="truncate">{[a.curso, a.ra && `RA ${a.ra}`, a.cpf && mascaraCpf(a.cpf)].filter(Boolean).join(' · ')}</span></p>
                </button>
                <div className="flex gap-1">
                  {ATALHOS.map(({ aba: ab, titulo, Icon }) => (
                    <button key={ab} type="button" title={titulo} aria-label={titulo} onClick={() => { setAlunoId(a.aluno_id); setAba(ab); setQ('') }}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-500/15 text-[var(--text-muted)] transition-colors hover:bg-primary hover:text-white">
                      <Icon className="h-4 w-4" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {alunoId != null && createPortal(
        <div className={`fixed inset-0 z-[150] flex items-start ${chamadoAberto ? 'invisible' : ''} justify-center overflow-y-auto bg-black/50 p-3 sm:p-6`} onMouseDown={(e) => { if (e.target === e.currentTarget) fecharFicha() }}>
          <div className="relative w-full max-w-6xl space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-main,var(--bg-card))] p-4 shadow-2xl sm:p-5">
            <button type="button" onClick={fecharFicha} aria-label="Fechar" title="Fechar (Esc)" className="absolute right-3 top-3 z-10 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/10 hover:text-[var(--text-main)]"><X className="h-5 w-5" /></button>
      {alunoId != null && ficha.isLoading && <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]"><Loader2 className="h-4 w-4 animate-spin" />Carregando…</div>}
      {alunoId != null && ficha.error && <p className="text-sm text-red-500">Não foi possível abrir o prontuário.</p>}

      {d && (
        <>
          <div className="glass-card p-5 pr-14 flex flex-wrap items-center gap-x-6 gap-y-1">
            <p className="text-lg font-semibold text-[var(--text-main)]">{nome}</p>
            <p className="text-sm text-[var(--text-muted)]">{[c?.ra && `RA ${c.ra}`, c?.cpf && mascaraCpf(c.cpf), `Código ${alunoId}`].filter(Boolean).join(' · ')}</p>
            {!c && <p className="text-xs text-amber-500">Cadastro completo ainda não carregado do Sponte.</p>}
            <FotoAluno alunoId={alunoId!} nome={nome} foto={foto.data ?? null} onMudou={() => { qc.invalidateQueries({ queryKey: ['aluno-foto', alunoId] }) }} />
          </div>

          <div className="flex gap-2 border-b border-[var(--border)]">
            {ABAS.map(([k, n]) => (
              <button key={k} type="button" onClick={() => setAba(k)}
                className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${aba === k ? 'border-primary text-primary' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'}`}>{n}</button>
            ))}
          </div>

          {aba === 'resumo' && <Resumo d={d} alunoId={alunoId!} />}
          {aba === 'notas' && <Notas h={d.historico} moodle={d.moodle?.cursos ?? []} matriculas={d.matriculas} cadastro={c} alunoId={alunoId!} />}
          {aba === 'moodle' && <Moodle m={d.moodle} />}
          {aba === 'ava' && <Ava a={d.ava} />}
          {aba === 'financeiro' && <Financeiro p={d.parcelas} alunoId={alunoId!} />}
          {aba === 'atendimento' && <Atendimento d={d} onChamado={setChamadoAberto} />}
        </>
      )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}


/** Curso (sem o termo entre parênteses e sem as variações de grafia) e aba (período, termo, reposição ou ano) de uma matrícula. */
/** Foto redonda no cabeçalho da ficha; sem foto, ícone de pessoa. Admin, secretaria e coordenador trocam ou removem (a carga do Sponte/Moodle não sobrescreve). */
function FotoAluno({ alunoId, nome, foto, onMudou }: { alunoId: number; nome: string; foto: { foto: string; origem: string } | null; onMudou: () => void }) {
  const { user } = useAuth()
  const pode = ['admin', 'secretaria', 'coordenador'].includes(user?.role ?? '')
  const [aberto, setAberto] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const origem = foto?.origem === 'moodle' ? 'Foto do Moodle' : foto?.origem === 'secretaria' ? 'Foto enviada pela secretaria' : 'Foto do Portal do Aluno'
  async function gravar(valor: string | null) {
    setSalvando(true)
    try {
      await supabase.auth.getSession()
      const { error } = await withTimeout(supabase.rpc('aluno_foto_salvar', { p_aluno_id: alunoId, p_foto: valor }), 20000, 'Foto')
      if (error) throw error
      showSuccess(valor ? 'Foto atualizada.' : 'Foto removida.'); onMudou(); setAberto(false)
    } catch (e: any) { showError(e?.message ?? 'Não foi possível salvar a foto.') } finally { setSalvando(false) }
  }
  async function escolher(arq: File | undefined) {
    if (!arq) return
    if (!/^image\/(jpeg|png|webp)$/.test(arq.type)) { showError('Use uma imagem JPG, PNG ou WebP.'); return }
    try {
      const bmp = await createImageBitmap(arq)
      const lado = Math.min(bmp.width, bmp.height), T = 400
      const cv = document.createElement('canvas'); cv.width = T; cv.height = T
      cv.getContext('2d')!.drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, T, T)
      await gravar(cv.toDataURL('image/jpeg', 0.85))
    } catch { showError('Não foi possível ler essa imagem.') }
  }
  const circulo = foto?.foto
    ? <img src={foto.foto} alt={`Foto de ${nome}`} title={origem} className="h-14 w-14 rounded-full object-cover ring-2 ring-[var(--border)]" />
    : <span title={pode ? 'Sem foto: clique para enviar' : 'Sem foto'} className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--border)]/60 text-[var(--text-muted)] ring-2 ring-[var(--border)]"><User className="h-7 w-7" /></span>
  return (
    <div className="relative ml-auto">
      {pode ? <button type="button" onClick={() => setAberto((v) => !v)} className="group relative block rounded-full" aria-label="Alterar foto">{circulo}<span className="absolute -bottom-1 -right-1 rounded-full bg-primary p-1 text-white shadow"><Camera className="h-3 w-3" /></span></button> : circulo}
      {aberto && pode && (
        <div className="absolute right-0 top-16 z-20 w-56 space-y-1 rounded-xl border border-[var(--border)] bg-[var(--bg-main,var(--bg-card))] p-2 text-sm shadow-xl">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[var(--text-main)] hover:bg-white/10">
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}{foto?.foto ? 'Trocar foto' : 'Enviar foto'}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={salvando} onChange={(e) => { escolher(e.target.files?.[0]); e.target.value = '' }} />
          </label>
          {foto?.foto && <button type="button" disabled={salvando} onClick={() => gravar(null)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-red-500 hover:bg-white/10"><Trash2 className="h-4 w-4" />Remover foto</button>}
          <p className="px-2 pt-1 text-[11px] text-[var(--text-muted)]">{foto?.foto ? origem + '. ' : ''}A foto da secretaria não é sobrescrita pela carga do Sponte.</p>
        </div>
      )}
    </div>
  )
}

function grupoMatricula(m: any): { curso: string; aba: string } {
  const bruto = String(m.nome_curso ?? '').replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim()
  const turma = String(m.nome_turma ?? '')
  let curso = bruto.replace(/\s*-?\s*\d{4}\.\d\s*$/, '').replace(/^Bacharelado Em\s+/i, '').replace(/\s*-\s*Ead$/i, ' EAD').replace(/\s*-\s*EAD$/i, ' EAD')
  if (/teologia.*ead/i.test(curso) || /teologia ead/i.test(turma)) curso = 'Teologia EAD'
  const t = parteNome(turma)
  let aba = t.aba !== 'Geral' ? t.aba : 'Geral'
  if (aba === 'Geral') {
    const termo = turma.match(/\/(T\d+)\b/i) ?? turma.match(/\b(T\d+)\b/)
    if (/repos/i.test(turma)) aba = 'Reposição'
    else if (termo) aba = termo[1].toUpperCase()
    else aba = turma.match(/\b(20\d\d)\b/)?.[1] ?? 'Geral'
  }
  return { curso: curso || 'Sem curso', aba }
}

const ROTULO_CAMPO: Record<string, string> = {
  nome: 'Nome', cpf: 'CPF', rg: 'RG', data_nascimento: 'Nascimento', sexo: 'Sexo', email: 'E-mail', telefone: 'Telefone', celular: 'Celular',
  cep: 'CEP', endereco: 'Endereço', numero_endereco: 'Número', bairro: 'Bairro', cidade: 'Cidade', cidade_natal: 'Cidade natal', observacao: 'Observação',
}
const CAMPOS_EDITAVEIS = Object.keys(ROTULO_CAMPO)

function EditorCadastro({ alunoId, c, onFechar }: { alunoId: number; c: any; onFechar: () => void }) {
  const qc = useQueryClient()
  const inicial = () => Object.fromEntries(CAMPOS_EDITAVEIS.map((k) => [k, c?.[k] ?? ''])) as Record<string, string>
  const [f, setF] = useState<Record<string, string>>(inicial)
  const [salvando, setSalvando] = useState(false)
  const set = (k: string, v: string) => setF((a) => ({ ...a, [k]: v }))
  const campo = (k: string, tipo = 'text', cls = '') => (
    <label className={`block ${cls}`}>
      <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">{ROTULO_CAMPO[k]}</span>
      <Inp type={tipo} value={f[k] ?? ''} onChange={(e) => set(k, e.target.value)} />
    </label>
  )
  async function salvar() {
    const orig = inicial()
    const mudou = Object.fromEntries(CAMPOS_EDITAVEIS.filter((k) => (f[k] ?? '').trim() !== String(orig[k] ?? '').trim()).map((k) => [k, f[k]]))
    if (!Object.keys(mudou).length) return onFechar()
    setSalvando(true)
    try {
      await supabase.auth.getSession()
      const { data, error } = await withTimeout(supabase.rpc('aluno_editar', { p_aluno_id: alunoId, p_campos: mudou }), 20000, 'Salvar')
      if (error) throw error
      showSuccess((data as { portal?: boolean } | null)?.portal ? 'Cadastro atualizado, inclusive a conta do Portal.' : 'Cadastro atualizado.')
      await qc.invalidateQueries({ queryKey: ['prontuario', alunoId] })
      qc.invalidateQueries({ queryKey: ['aluno-edicoes', alunoId] })
      onFechar()
    } catch (e) { showError(e instanceof Error ? e.message : (e as { message?: string })?.message ?? 'Não foi possível salvar.') }
    finally { setSalvando(false) }
  }
  return (
    <div className="lg:col-span-2 glass-card space-y-4 border border-amber-500/50 p-5">
      <p className="text-[11px] font-medium uppercase tracking-wider text-amber-500">Editando o cadastro</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {campo('nome', 'text', 'sm:col-span-2 lg:col-span-2')}{campo('data_nascimento', 'date')}
        {campo('cpf')}{campo('rg')}
        <label className="block"><span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Sexo</span>
          <select className={CAMPO} value={f.sexo ?? ''} onChange={(e) => set('sexo', e.target.value)}>
            <option value="">—</option><option>Masculino</option><option>Feminino</option>
          </select></label>
        {campo('celular')}{campo('telefone')}{campo('email', 'email', 'sm:col-span-2 lg:col-span-1')}
        {campo('endereco', 'text', 'sm:col-span-2')}{campo('numero_endereco')}
        {campo('bairro')}{campo('cidade')}{campo('cep')}
        {campo('cidade_natal')}
      </div>
      <label className="block"><span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Observação do cadastro</span>
        <textarea className={CAMPO} rows={4} value={f.observacao ?? ''} onChange={(e) => set('observacao', e.target.value)} /></label>
      <p className="text-xs text-[var(--text-muted)]">A alteração vale no nosso sistema e fica registrada (quem, quando, valor anterior). O e-mail e o celular também atualizam a conta do Portal do aluno (o login continua pelo CPF). O Sponte e o Moodle não são alterados, e o que você corrigir aqui não é desfeito pela atualização automática do Sponte.</p>
      <div className="flex gap-2">
        <button type="button" onClick={salvar} disabled={salvando} className="btn-primary px-5 py-2 text-sm">{salvando ? 'Salvando…' : 'Salvar alterações'}</button>
        <button type="button" onClick={onFechar} disabled={salvando} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-muted)]">Cancelar</button>
      </div>
    </div>
  )
}

function HistoricoEdicoes({ alunoId }: { alunoId: number }) {
  const { data } = useQuery({
    queryKey: ['aluno-edicoes', alunoId],
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('aluno_edicoes', { p_aluno_id: alunoId }), 15000, 'Histórico')
      if (error) throw error
      return (data ?? []) as { campo: string; anterior: string | null; novo: string | null; por: string | null; em: string }[]
    },
  })
  if (!data?.length) return null
  return (
    <details className="lg:col-span-2 glass-card p-4 text-sm">
      <summary className="cursor-pointer text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Alterações feitas pela equipe ({data.length})</summary>
      <ul className="mt-3 space-y-1 text-xs text-[var(--text-main)]">
        {data.map((e, i) => (
          <li key={i}><span className="text-[var(--text-muted)]">{new Date(e.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · {e.por ?? 'sistema'} ·</span> {ROTULO_CAMPO[e.campo] ?? e.campo}: <span className="line-through opacity-60">{e.anterior || '—'}</span> → <b>{e.novo || '—'}</b></li>
        ))}
      </ul>
    </details>
  )
}

function Resumo({ d, alunoId }: { d: any; alunoId: number }) {
  const c = d.cadastro
  const { user } = useAuth()
  const podeEditar = ['admin', 'secretaria', 'coordenador'].includes(String(user?.role ?? ''))
  const [editando, setEditando] = useState(false)
  const [docsAberto, setDocsAberto] = useState(false)
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {docsAberto && <DocumentosAluno c={c} matriculas={d.matriculas ?? []} onFechar={() => setDocsAberto(false)} />}
      {podeEditar && !editando && (
        <div className="lg:col-span-2 flex items-center justify-end gap-3">
          {c?.campos_editados?.length > 0 && <span className="text-xs text-amber-500">Corrigido pela equipe: {c.campos_editados.map((k: string) => ROTULO_CAMPO[k] ?? k).join(', ')}</span>}
          <button type="button" onClick={() => setDocsAberto(true)} className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-1.5 text-sm font-medium text-[var(--text-main)] hover:bg-white/5"><FileText className="h-3.5 w-3.5" />Emitir documento</button>
          <button type="button" onClick={() => setEditando(true)} className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-1.5 text-sm font-medium text-[var(--text-main)] hover:bg-white/5"><Pencil className="h-3.5 w-3.5" />Editar cadastro</button>
        </div>
      )}
      {editando && <EditorCadastro alunoId={alunoId} c={c} onFechar={() => setEditando(false)} />}
      {!editando && <>
      <Bloco titulo="Dados pessoais">
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Nascimento" valor={brData(c?.data_nascimento)} /><Campo rotulo="Sexo" valor={c?.sexo} />
          <Campo rotulo="CPF" valor={c?.cpf ? mascaraCpf(c.cpf) : null} /><Campo rotulo="RG" valor={c?.rg} />
          <Campo rotulo="Cidade natal" valor={c?.cidade_natal} /><Campo rotulo="Cadastro no Sponte" valor={brData(c?.data_cadastro)} />
        </div>
      </Bloco>
      <Bloco titulo="Contato e endereço">
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Celular" valor={c?.celular} /><Campo rotulo="Telefone" valor={c?.telefone} />
          <div className="col-span-2"><Campo rotulo="E-mail" valor={c?.email} /></div>
          <div className="col-span-2"><Campo rotulo="Endereço" valor={[c?.endereco, c?.numero_endereco, c?.bairro, c?.cidade, c?.cep].filter(Boolean).join(', ')} /></div>
        </div>
      </Bloco>
      <Bloco titulo="Portal do Aluno">
        {d.portal ? (
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Último acesso" valor={brData(d.portal.ultimo_acesso)} /><Campo rotulo="App instalado" valor={d.portal.app_instalado_em ? brData(d.portal.app_instalado_em) : 'Não'} />
            <Campo rotulo="E-mail da conta" valor={d.portal.email} /><Campo rotulo="Nível" valor={d.portal.nivel} />
          </div>
        ) : <Vazio>Ainda não tem conta no Portal.</Vazio>}
      </Bloco>
      {c?.observacao && <Bloco titulo="Observação do cadastro"><p className="text-sm whitespace-pre-wrap text-[var(--text-main)]">{c.observacao}</p></Bloco>}
      </>}
      <HistoricoEdicoes alunoId={alunoId} />
      <div className="lg:col-span-2 space-y-2">
        <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Matrículas ({d.matriculas.length})</p>
        {d.matriculas.length === 0 ? <Bloco titulo="Matrículas"><Vazio>Nenhuma matrícula.</Vazio></Bloco> : (
          <CursosEmAbas
            itens={d.matriculas.map((m: any) => { const g = grupoMatricula(m); return { dado: m, curso: g.curso, semestre: null, aba: g.aba } })}
            renderAba={(dados) => (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="py-1 pr-3">Turma</th><th className="pr-3">Situação</th><th className="pr-3">Matrícula</th><th>Contrato</th></tr></thead>
                  <tbody>
                    {dados.map((m: any) => (
                      <tr key={m.id} className="border-t border-[var(--border)] text-[var(--text-main)]">
                        <td className="py-1.5 pr-3">{m.nome_turma}</td><td className="pr-3">{m.situacao}</td><td className="pr-3">{brData(m.data_matricula)}</td><td>{m.numero_contrato ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )} />
        )}
      </div>
    </div>
  )
}

const semAcento = (t: string) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^\s*\d+\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim()
/** Sponte guarda 0–100 em parte dos lançamentos e o Moodle 0–10: tudo aparece de 0 a 10 (mesma regra do Portal: acima de 10 divide por 10). */
const escala10 = (v: any): string | null => {
  if (v == null || String(v).trim() === '') return null
  const n = Number(String(v).replace(/\./g, '').replace(',', '.'))
  if (!Number.isFinite(n)) return String(v)
  return (n > 10 ? n / 10 : n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })
}
type LinhaNota = { calculada?: boolean; chave: string; disciplina: string; notas: string; media: string | null; exame: string | null; faltas: string | null; situacao: string | null; moodle: boolean }
type TurmaNota = { turma: string; semestre: string | null; linhas: LinhaNota[] }

/** Histórico do Sponte completado com o Moodle: período sem boletim no Sponte entra pelos cursos do Moodle, e disciplina sem nota no Sponte ganha a nota final do Moodle. */
const MEDIA_APROVACAO = 7
const numNota = (v: string | null) => { if (v == null) return null; const n = Number(String(v).replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : null }
/** Situação calculada pela média (7,0), só para período encerrado ou curso do Moodle concluído; fora disso fica sem situação. */
const situacaoCalculada = (media: string | null, fechado: boolean) => {
  const n = numNota(media)
  if (!fechado || n == null) return null
  return n >= MEDIA_APROVACAO ? 'Aprovado' : 'Reprovado'
}

function Notas({ h, moodle, matriculas, cadastro, alunoId }: { h: any[]; moodle: any[]; matriculas: any[]; cadastro: any; alunoId: number }) {
  const [modeloAberto, setModeloAberto] = useState<string | null>(null)
  const legado = useHistoricoLegado(alunoId).data
  const legadoModelos = legadoParaModelos(legado ?? [])
  const manualDireito = (useHistoricoManual(alunoId).data ?? []).find((m) => m.curso === 'direito') ?? null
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
      const fechado = encerradaPorTurma.has(x.turma_id) || (usaMoodle && !!c?.concluido)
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
    const fechado = !!c.concluido || encerradaPorPeriodo.has(g)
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
  if (!itens.length && !legadoModelos.length && !manualDireito) return <div className="space-y-4"><Bloco titulo="Histórico"><Vazio>Nenhuma disciplina carregada para este aluno ainda.</Vazio></Bloco><HistoricoAnterior alunoId={alunoId} /></div>
  // um botão por curso: Direito e Teologia têm modelo próprio; os demais usam o layout da Teologia
  const modelos = new Map<string, { modelo: ModeloHistorico; itens: ItemOrigem[] }>()
  for (const i of itens) {
    const tipo = /direito|djireito/i.test(i.curso) ? 'direito' : /teologia/i.test(i.curso) ? 'teologia' : 'generico'
    const chave = tipo === 'generico' ? i.curso.toLowerCase() : tipo
    const curso = tipo === 'direito' ? 'Bacharelado em Direito' : tipo === 'teologia' ? 'Bacharelado em Teologia' : i.curso
    const g = modelos.get(chave) ?? { modelo: { tipo, curso } as ModeloHistorico, itens: [] }
    g.itens.push({ semestre: i.semestre, aba: i.aba, linhas: i.dado.linhas }); modelos.set(chave, g)
  }
  // histórico anterior (Prime e Sponte antigo) entra só no histórico escolar, não na tabela da tela
  for (const lm of legadoModelos) {
    const curso = lm.tipo === 'direito' ? 'Bacharelado em Direito' : 'Bacharelado em Teologia'
    const g = modelos.get(lm.tipo) ?? { modelo: { tipo: lm.tipo, curso } as ModeloHistorico, itens: [] }
    g.itens.push(...lm.itens); modelos.set(lm.tipo, g)
  }
  // histórico de Direito conferido à mão: o botão existe mesmo sem nota no Sponte atual
  if (manualDireito && !modelos.has('direito')) modelos.set('direito', { modelo: { tipo: 'direito', curso: 'Bacharelado em Direito' } as ModeloHistorico, itens: [] })
  const aberto = modeloAberto ? modelos.get(modeloAberto) : null
  return (
    <div className="space-y-4">
      {modelos.size > 0 && (
        <div className="flex flex-wrap justify-end gap-2">
          {[...modelos].map(([k, g]) => (
            <button key={k} type="button" onClick={() => setModeloAberto(k)} className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-white/5 px-3 py-1.5 text-sm font-medium text-[var(--text-main)] hover:bg-white/10"><GraduationCap className="h-4 w-4" />Gerar histórico escolar · {g.modelo.curso}</button>
          ))}
        </div>
      )}
      {aberto && <HistoricoEscolar c={cadastro} matriculas={matriculas} itens={aberto.itens} modelo={aberto.modelo} manual={aberto.modelo.tipo === 'direito' ? manualDireito : null} onFechar={() => setModeloAberto(null)} />}
      <CursosEmAbas itens={itens} renderAba={(dados) => (
        <div className="space-y-4">
          {dados.map((t) => (
            <div key={t.turma} className="overflow-x-auto">
              {dados.length > 1 && <p className="mb-1 text-xs font-medium text-[var(--text-muted)]">{t.turma}</p>}
              <table className="w-full text-sm">
                <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="py-1 pr-3">Disciplina</th><th className="pr-3">Notas</th><th className="pr-3">Média</th><th className="pr-3">Exame</th><th className="pr-3">Faltas</th><th>Situação</th></tr></thead>
                <tbody>
                  {t.linhas.map((x) => (
                    <tr key={x.chave} className="border-t border-[var(--border)] text-[var(--text-main)]">
                      <td className="py-1.5 pr-3">{x.disciplina}</td>
                      <td className="pr-3">{x.notas || '—'}</td>
                      <td className="pr-3">{x.media ?? '—'}</td><td className="pr-3">{x.exame ?? '—'}</td><td className="pr-3">{x.faltas ?? '—'}</td>
                      <td className={x.moodle ? 'text-[var(--text-muted)]' : /^aprovado/i.test(x.situacao ?? '') ? 'text-emerald-600' : /^reprovado/i.test(x.situacao ?? '') ? 'text-red-500' : ''}>
                        {x.situacao ?? '—'}{x.calculada && <span className="ml-1 text-[11px] text-[var(--text-muted)]">· calculado</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )} />
      <HistoricoAnterior alunoId={alunoId} />
      <p className="text-xs text-[var(--text-muted)]">Todas as notas estão na escala de 0 a 10. "Calculado" = média 7,0, só em período encerrado ou curso concluído no Moodle (a situação oficial é a do Sponte). Notas vêm do Sponte; onde o Sponte não tem lançamento aparece a nota final do Moodle (em cinza). Pode haver diferença entre os dois sistemas.</p>
    </div>
  )
}

function Financeiro({ p, alunoId }: { p: any[]; alunoId: number }) {
  const [sel, setSel] = useState<any | null>(null)
  const detalhe = useQuery({
    queryKey: ['aluno-parcelas-detalhe', alunoId], enabled: sel != null, staleTime: 60000,
    queryFn: async () => { const { data, error } = await withTimeout(supabase.rpc('aluno_parcelas_detalhe', { p_aluno_id: alunoId }), 15000, 'Detalhe da parcela'); if (error) throw error; return (data ?? []) as any[] },
  })
  if (!p.length) return <Bloco titulo="Parcelas"><Vazio>Sem parcelas.</Vazio></Bloco>
  const hoje = new Date().toISOString().slice(0, 10)
  const atraso = p.filter((x) => x.situacao === 'Pendente' && x.vencimento < hoje)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="glass-card p-4"><Campo rotulo="Parcelas" valor={p.length} /></div>
        <div className="glass-card p-4"><Campo rotulo="Em atraso" valor={atraso.length} /></div>
        <div className="glass-card p-4"><Campo rotulo="Pago" valor={brMoeda(p.reduce((s, x) => s + (x.pago ?? 0), 0))} /></div>
      </div>
      <Bloco titulo="Parcelas">
        <div className="overflow-x-auto max-h-[28rem]">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="py-1 pr-3">Vencimento</th><th className="pr-3">Categoria</th><th className="pr-3">Valor</th><th className="pr-3">Pago</th><th className="pr-3">Pagamento</th><th>Situação</th></tr></thead>
            <tbody>
              {p.map((x, i) => (
                <tr key={i} onClick={() => setSel(x)} title="Ver detalhes da parcela" className="cursor-pointer border-t border-[var(--border)] text-[var(--text-main)] hover:bg-white/5">
                  <td className="py-1.5 pr-3">{brData(x.vencimento)}</td><td className="pr-3">{x.categoria ?? '—'}</td><td className="pr-3">{brMoeda(x.valor)}</td>
                  <td className="pr-3">{x.pago ? brMoeda(x.pago) : '—'}</td><td className="pr-3">{brData(x.pagamento)}</td>
                  <td className={x.situacao === 'Pendente' && x.vencimento < hoje ? 'text-red-500' : ''}>{x.situacao}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-[var(--text-muted)]">Clique numa parcela para ver os detalhes do pagamento.</p>
      </Bloco>
      {sel && <ParcelaDetalhe x={sel} lista={detalhe.data} carregando={detalhe.isLoading} onFechar={() => setSel(null)} />}
    </div>
  )
}

function ParcelaDetalhe({ x, lista, carregando, onFechar }: { x: any; lista?: any[]; carregando: boolean; onFechar: () => void }) {
  const d = lista?.find((y) => y.vencimento === x.vencimento && y.categoria === x.categoria && String(y.numero ?? '') === String(x.numero ?? '') && y.valor === x.valor) ?? lista?.find((y) => y.vencimento === x.vencimento && y.categoria === x.categoria) ?? null
  const pct = Number((x.bolsa ?? '').match(/(\d+(?:[.,]\d+)?)\s*%/)?.[1]?.replace(',', '.'))
  const comDesc = Number.isFinite(pct) && pct > 0 ? Math.round(x.valor * (1 - pct / 100) * 100) / 100 : null
  const esperado = comDesc ?? x.valor
  const dif = x.pago != null ? Math.round((x.pago - esperado) * 100) / 100 : null
  const dias = x.pagamento && x.vencimento ? Math.round((new Date(`${x.pagamento}T12:00:00`).getTime() - new Date(`${x.vencimento}T12:00:00`).getTime()) / 86400000) : null
  const L = ({ r, v }: { r: string; v: React.ReactNode }) => <div className="flex justify-between gap-4 border-t border-[var(--border)] py-1.5 text-sm first:border-0"><span className="text-[var(--text-muted)]">{r}</span><span className="text-right text-[var(--text-main)]">{v || '—'}</span></div>
  const b = d?.baixa_externa
  return createPortal(
    <div className="fixed inset-0 z-[170] flex items-start justify-center overflow-y-auto bg-black/60 p-3 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <div className="relative w-full max-w-xl space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-main,var(--bg-card))] p-4 shadow-2xl sm:p-5">
        <button type="button" onClick={onFechar} aria-label="Fechar" className="absolute right-3 top-3 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/10"><X className="h-5 w-5" /></button>
        <div><h3 className="text-lg font-semibold text-[var(--text-main)]">{x.categoria ?? 'Parcela'}</h3><p className="text-xs text-[var(--text-muted)]">Vencimento {brData(x.vencimento)} · {x.situacao}</p></div>
        <div className="glass-card p-4">
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Valores</p>
          <L r="Valor de tabela" v={brMoeda(x.valor)} />
          <L r="Bolsa / desconto" v={x.bolsa ? `${x.bolsa}${comDesc != null ? ` (− ${brMoeda(Math.round((x.valor - comDesc) * 100) / 100)})` : ''}` : 'nenhum registrado'} />
          <L r="Valor esperado" v={brMoeda(esperado)} />
          <L r="Valor pago" v={x.pago ? brMoeda(x.pago) : '—'} />
          {dif != null && <L r="Diferença (pago − esperado)" v={<span className={dif < 0 ? 'text-amber-600' : dif > 0 ? 'text-emerald-600' : ''}>{dif === 0 ? 'confere' : brMoeda(dif)}</span>} />}
        </div>
        <div className="glass-card p-4">
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Pagamento</p>
          <L r="Data do pagamento" v={x.pagamento ? brData(x.pagamento) : 'não pago'} />
          {dias != null && <L r="Em relação ao vencimento" v={dias === 0 ? 'no dia' : dias > 0 ? `${dias} dia(s) depois` : `${-dias} dia(s) antes`} />}
          <L r="Forma de cobrança" v={x.forma} />
          <L r="Conta de destino" v={carregando ? 'carregando…' : d?.conta_creditar} />
          <L r="Pago por" v={carregando ? 'carregando…' : d?.sacado} />
          {b && <L r="Baixa externa" v={`${b.origem ?? ''}${b.pedido ? ` · pedido ${b.pedido}` : ''}${b.pago_em ? ` · ${brData(b.pago_em)}` : ''}`} />}
        </div>
        <div className="glass-card p-4">
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Identificação</p>
          <L r="Parcela" v={x.numero} />
          <L r="Código da conta a receber (Sponte)" v={carregando ? 'carregando…' : d?.conta_receber_id} />
          <L r="Atualizado do Sponte em" v={d?.sincronizado ? new Date(d.sincronizado).toLocaleString('pt-BR') : null} />
        </div>
        <p className="text-xs text-[var(--text-muted)]">Comprovante: o Sponte não entrega o arquivo do comprovante nem o extrato do banco. Quando a conciliação com a Stone/Bradesco estiver ligada, o recebimento do banco aparece aqui.</p>
      </div>
    </div>, document.body)
}

function Atendimento({ d, onChamado }: { d: any; onChamado: (aberto: boolean) => void }) {
  const [ticket, setTicketRaw] = useState<Ticket | null>(null)
  const [leadId, setLeadId] = useState<number | null>(null)
  const setTicket = (t: Ticket | null) => { setTicketRaw(t); onChamado(t != null) }
  const abrirLead = (id: number | null) => { setLeadId(id); onChamado(id != null) }
  const [abrindo, setAbrindo] = useState<string | null>(null)
  const abrir = async (id: string) => {
    setAbrindo(id)
    try {
      const { data, error } = await withTimeout(
        supabase.from('tickets').select('*, atendente:profiles!tickets_atendente_id_fkey(full_name), curso:courses(name, type)').eq('id', id).single(),
        12000, 'chamado')
      if (error || !data) throw error ?? new Error('vazio')
      setTicket(data as Ticket)
    } catch { showError('Não foi possível abrir o chamado.') } finally { setAbrindo(null) }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Bloco titulo={`Chamados (${d.chamados.length})`}>
        {d.chamados.length === 0 ? <Vazio>Nenhum chamado.</Vazio> : d.chamados.map((t: any) => (
          <button key={t.id} type="button" onClick={() => abrir(t.id)} disabled={abrindo === t.id}
            className="block w-full rounded-lg border-t border-[var(--border)] px-2 py-2 text-left first:border-0 hover:bg-[var(--bg-card-hover)]">
            <p className="text-sm text-[var(--text-main)]">{t.protocolo} · {t.titulo}{abrindo === t.id && ' …'}</p>
            <p className="text-xs text-[var(--text-muted)]">{t.categoria} · {t.status} · {brData(t.criado)}</p>
          </button>
        ))}
      </Bloco>
      {ticket && <TicketDetail ticket={ticket} onClose={() => setTicket(null)} />}
      <Bloco titulo={`Comercial (${d.leads.length})`}>
        {d.leads.length === 0 ? <Vazio>Sem lead ligado a este aluno.</Vazio> : d.leads.map((l: any) => (
          <button key={l.id} type="button" onClick={() => abrirLead(l.id)} className="block w-full rounded-lg px-2 py-2 text-left hover:bg-[var(--bg-card-hover)]">
            <span className="text-sm text-[var(--text-main)]">{l.nome} · {l.etapa ?? '—'} · {brData(l.criado)}</span>
          </button>
        ))}
      </Bloco>
      {leadId != null && <LeadDialogById leadId={leadId} initialTab="chat" onClose={() => abrirLead(null)} />}
      <Bloco titulo={`Avaliações CPA respondidas (${d.avaliacoes_cpa.length})`}>
        {d.avaliacoes_cpa.length === 0 ? <Vazio>Nenhuma.</Vazio> : d.avaliacoes_cpa.map((a: any, i: number) => (
          <p key={i} className="text-sm text-[var(--text-main)]">{a.contexto || 'Avaliação geral'} · {brData(a.em)}</p>
        ))}
      </Bloco>
    </div>
  )
}

const brDataHora = (s?: string | null) => (s ? new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—')

function Moodle({ m }: { m: any }) {
  if (!m) return <Bloco titulo="Moodle"><Vazio>Ainda não consultado no Moodle.</Vazio></Bloco>
  const u = m.usuario
  if (!u.encontrado) return <Bloco titulo="Moodle"><Vazio>Nenhum usuário do Moodle com o e-mail deste aluno.</Vazio></Bloco>
  const cursos: any[] = m.cursos ?? []
  return (
    <div className="space-y-4">
      <Bloco titulo="Acesso ao Moodle">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Campo rotulo="Primeiro acesso" valor={brDataHora(u.primeiro_acesso)} /><Campo rotulo="Último acesso" valor={brDataHora(u.ultimo_acesso)} />
          <Campo rotulo="Usuário" valor={u.usuario} /><Campo rotulo="Conta" valor={u.suspenso ? 'Suspensa' : 'Ativa'} />
        </div>
      </Bloco>
      {cursos.length === 0 ? <Bloco titulo="Cursos"><Vazio>Sem inscrição em cursos.</Vazio></Bloco> : (
        <CursosEmAbas
          itens={cursos.map((c) => { const t = parteNome(c.nome); const agrupou = t.aba !== 'Geral'; return { dado: { ...c, titulo: agrupou ? t.resto || c.nome : c.nome }, curso: agrupou ? t.curso : 'Outros cursos e atividades', semestre: t.semestre, aba: agrupou ? t.aba : 'Geral' } })}
          renderAba={(dados) => (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="py-1 pr-3">Disciplina</th><th className="pr-3">Início</th><th className="pr-3">Progresso</th><th className="pr-3">Nota</th><th className="pr-3">Último acesso</th><th>Concluído</th></tr></thead>
                <tbody>
                  {dados.map((c: any) => (
                    <tr key={c.curso_id} className="border-t border-[var(--border)] text-[var(--text-main)]">
                      <td className="py-1.5 pr-3">{c.titulo}</td><td className="pr-3">{brData(c.inicio)}</td>
                      <td className="pr-3">{c.progresso == null ? '—' : `${Math.round(c.progresso)}%`}</td><td className="pr-3">{c.nota_final ?? '—'}</td>
                      <td className="pr-3">{brData(c.ultimo_acesso)}</td><td>{c.concluido ? 'Sim' : 'Não'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )} />
      )}
      <p className="text-xs text-[var(--text-muted)]">Progresso e nota final como o Moodle informa. Tentativas de prova e envios de tarefa não estão liberados no acesso atual.</p>
    </div>
  )
}

const hm = (seg: number) => (seg >= 3600 ? `${Math.floor(seg / 3600)}h${String(Math.floor((seg % 3600) / 60)).padStart(2, '0')}` : `${Math.floor(seg / 60)} min`)

function Ava({ a }: { a: any }) {
  if (!a) return <Bloco titulo="AVA"><Vazio>Este aluno ainda não tem conta no Portal, então não há uso do AVA.</Vazio></Bloco>
  const cursos: any[] = a.cursos ?? []
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="glass-card p-4"><Campo rotulo="Acesso ao AVA" valor={a.liberado ? 'Liberado' : 'Pela inscrição no Moodle'} /></div>
        <div className="glass-card p-4"><Campo rotulo="Dúvidas feitas" valor={a.perguntas} /></div>
        <div className="glass-card p-4"><Campo rotulo="Anotações" valor={a.anotacoes} /></div>
        <div className="glass-card p-4"><Campo rotulo="Perguntas ao assistente" valor={a.assistente} /></div>
      </div>
      {cursos.length === 0 ? <Bloco titulo="Disciplinas no AVA"><Vazio>O aluno ainda não abriu nenhuma aula.</Vazio></Bloco> : (
        <CursosEmAbas
          itens={cursos.map((c) => {
            const t = parteNome(c.nome ?? c.titulo)
            const agrupou = t.aba !== 'Geral'
            const solto = /semin[áa]rio vocacional|curso livre/i.test(c.nome ?? '') ? 'Seminários e cursos livres' : 'Outros cursos'
            return { dado: c, curso: agrupou ? t.curso : solto, semestre: t.semestre ?? c.semestre, aba: agrupou ? t.aba : 'Geral' }
          })}
          renderAba={(dados) => (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="py-1 pr-3">Disciplina</th><th className="pr-3">Semestre</th><th className="pr-3">Vídeos concluídos</th><th className="pr-3">Assistido no AVA</th><th>Última atividade</th></tr></thead>
                <tbody>
                  {[...dados].sort((x: any, y: any) => String(y.semestre ?? '').localeCompare(String(x.semestre ?? '')) || String(x.titulo).localeCompare(String(y.titulo))).map((c: any) => (
                    <tr key={c.curso_id} className="border-t border-[var(--border)] text-[var(--text-main)]">
                      <td className="py-1.5 pr-3">{c.titulo}</td><td className="pr-3">{c.semestre ?? '—'}</td>
                      <td className="pr-3">{c.aulas ? `${c.concluidas}/${c.aulas} (${Math.round((c.concluidas / c.aulas) * 100)}%)` : '—'}</td>
                      <td className="pr-3">{c.assistidas_seg ? hm(c.assistidas_seg) : '—'}</td><td>{brData(c.ultimo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )} />
      )}
      <p className="text-xs text-[var(--text-muted)]">Vídeos concluídos incluem os importados do histórico do Moodle; "assistido no AVA" conta só o que o aluno viu aqui.</p>
    </div>
  )
}
