/**
 * AlunoPainel — abas Início / Financeiro / Notas do Portal do Aluno.
 * Dados ao vivo do Sponte via edge function aluno-portal (só o aluno logado).
 *
 * Também é reusado pelo painel lateral de Chamados (atendente vendo o aluno do
 * ticket) — ver AlunoPainelProvider: fora de um Provider com alunoId, os hooks
 * chamam aluno-portal (modo self-service); dentro, chamam staff-tickets
 * (aluno_overview/aluno_boletim) com o aluno_id do ticket. A UI (JSX) é 100%
 * a mesma nos dois casos — só muda de onde o dado vem.
 */
import { AvisoDocumentos } from '../documentos/DocsAluno'
import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { Camera, AlertCircle, BookOpen, CalendarDays, CheckCircle2, ChevronRight, ChevronsUpDown, Copy, CreditCard, ExternalLink, FileText, Gift, GraduationCap, Loader2, Printer, RefreshCw, Wallet, X } from 'lucide-react'
import { showError, showSuccess } from '../../utils/toast'
import { PortalDestaques } from '../portal/PortalDestaques'
import { RematriculaCard, estadoRematricula, useRematriculaConfig } from '../portal/Rematricula'
import { avaCall } from '../ava/avaApi'
import { chavesDoCursoSponte } from '../../utils/cursoNome'
import QRCode from 'qrcode'

interface AlunoPainelCtx { targetAlunoId?: string; readOnly?: boolean }
const Ctx = createContext<AlunoPainelCtx>({})
/** Envolve AlunoInicio/AlunoFinanceiro/AlunoNotas pra mostrarem o painel de OUTRO aluno
 * (visão do atendente) em vez do aluno logado. Sem este Provider, comportamento normal. */
export function AlunoPainelProvider({ alunoId, readOnly, children }: { alunoId?: string; readOnly?: boolean; children: React.ReactNode }) {
  return <Ctx.Provider value={{ targetAlunoId: alunoId, readOnly: !!readOnly }}>{children}</Ctx.Provider>
}
/** Visão por link (admin, só leitura): o alunoId vira "view:<token>" e os dados vêm da aluno-view. */
export const VIEW_PREFIX = 'view:'

export interface Parcela {
  conta_receber_id: number; numero_parcela: number; vencimento: string | null; valor: number; valor_pago: number | null
  data_pagamento: string | null; situacao: string | null; forma: string | null; categoria: string | null; bolsa: string | null
}
export interface Matricula {
  contrato_id: number; curso: string | null; curso_base?: string | null; turma: string | null; turma_id: number | null; situacao: string | null
  data_matricula: string | null; data_inicio: string | null; data_termino: string | null
}
export interface Overview {
  aluno: {
    nome: string; ra: string | null; email: string | null; celular: string | null; situacao: string | null; turma_atual: string | null; inadimplente: boolean
    // Declaração de Matrícula (01/10)
    data_nascimento: string | null; cpf: string | null
    rematricula_pendencias?: number
  }
  matriculas: Matricula[]
  parcelas: Parcela[]
}

// no modo atendente (targetAlunoId presente) as ações viram "aluno_X" em staff-tickets, que só
// expõe overview/boletim (ver _shared/alunoPortalCore.ts) — foto/pagamento continuam só self-service.
function staffActionName(action: string): string {
  if (action === 'overview') return 'aluno_overview'
  if (action === 'boletim') return 'aluno_boletim'
  if (action === 'pagamento') return 'aluno_pagamento'
  throw new Error(`Ação "${action}" não disponível na visão do atendente.`)
}

async function portal<T>(body: Record<string, unknown>, targetAlunoId?: string): Promise<T> {
  const isView = !!targetAlunoId?.startsWith(VIEW_PREFIX)
  const fn = isView ? 'aluno-view' : targetAlunoId ? 'staff-tickets' : 'aluno-portal'
  const payload = isView
    ? { ...body, token: targetAlunoId!.slice(VIEW_PREFIX.length) }
    : targetAlunoId ? { ...body, action: staffActionName(String(body.action)), aluno_id: targetAlunoId } : body
  const { data, error } = await supabase.functions.invoke(fn, { body: payload })
  if (error) {
    const ctx = await (error as any).context?.json?.().catch(() => null)
    throw new Error(ctx?.error ?? 'Não foi possível carregar agora.')
  }
  if (data?.error) throw new Error(data.error)
  return data as T
}

export function useOverview() {
  const { targetAlunoId } = useContext(Ctx)
  return useQuery<Overview>({
    queryKey: ['aluno-overview', targetAlunoId ?? 'self'],
    queryFn: () => portal<Overview>({ action: 'overview' }, targetAlunoId),
    staleTime: 5 * 60_000, retry: 1,
  })
}

// ── Cursos: reúne as matrículas de um mesmo curso (períodos P1, P2… / turmas) — Início e Notas usam igual ──

const VIGENTE = /vigente|ativ|cursando/i
const rankSituacao = (s: string | null) => (VIGENTE.test(s ?? '') ? 0 : /encerr|conclu/i.test(s ?? '') ? 1 : 2)

// "Teologia Ead - 2025.1 - P2" → "P2 · 2025.1" (o nome do curso já aparece em cima)
function periodoLabel(turma: string | null) {
  const m = turma?.match(/(\d{4}\.\d)\s*-\s*(.+)$/)
  return m ? `${m[2]} · ${m[1]}` : turma ?? 'Turma'
}
// cronológico: semestre (2025.1) e depois P1, P2… ; sem semestre no nome vai pro começo
function periodoKey(turma: string | null) {
  const sem = turma?.match(/(\d{4})\.(\d)/), p = turma?.match(/\bP(\d+)\b/i)
  return sem ? Number(sem[1]) * 100 + Number(sem[2]) * 10 + (p ? Number(p[1]) / 10 : 0) : 0
}

/** Período escolhido no Início: a aba Notas abre nesse curso e rola até o período. */
export interface NotasFoco { curso: string; turma_id: number | null }

const DIREITO_NOTAS_DESDE = 202610 // periodoKey("2026.1") — ver filtro em agruparCursos

interface CursoAgrupado { nome: string; turmas: Matricula[]; vigente: boolean; ultima: string }
// curso_base vem do servidor (o Sponte cria um "curso" por ciclo de entrada); cursos vigentes primeiro,
// períodos do mais recente pro mais antigo, e a mesma turma em 2 contratos vira 1 período só (fica a situação melhor)
function agruparCursos(ms: Matricula[]): CursoAgrupado[] {
  const por = new Map<string, CursoAgrupado>()
  for (const m of ms) {
    const nome = m.curso_base ?? m.curso ?? 'Curso'
    const c = por.get(nome) ?? { nome, turmas: [], vigente: false, ultima: '' }
    const i = m.turma_id ? c.turmas.findIndex((t) => t.turma_id === m.turma_id) : -1
    if (i < 0) c.turmas.push(m)
    else if (rankSituacao(m.situacao) < rankSituacao(c.turmas[i].situacao)) c.turmas[i] = m
    c.vigente ||= VIGENTE.test(m.situacao ?? '')
    c.ultima = [c.ultima, m.data_matricula ?? ''].sort().pop()!
    por.set(nome, c)
  }
  return [...por.values()]
    .map((c) => ({
      ...c,
      turmas: c.turmas
        // Direito: períodos antes de 2026.1 vêm de uma base antiga (backup do Prime) que
        // ainda não subiu pro Sponte — as notas de lá saem erradas/incompletas no Portal e
        // os alunos estavam estranhando. Pedido do usuário 14/10: esconder só pra Direito
        // (nenhum outro curso tem esse problema de migração).
        .filter((t) => !/direito/i.test(c.nome) || periodoKey(t.turma) >= DIREITO_NOTAS_DESDE)
        .sort((x, y) => rankSituacao(x.situacao) - rankSituacao(y.situacao) || periodoKey(y.turma) - periodoKey(x.turma) || String(y.data_matricula).localeCompare(String(x.data_matricula))),
    }))
    // curso que ficou sem nenhum período (Direito só com períodos antigos) some da lista;
    // deixar o grupo vazio derrubava a tela inteira (turmas[0] indefinido)
    .filter((c) => c.turmas.length > 0)
    .sort((x, y) => Number(y.vigente) - Number(x.vigente) || y.ultima.localeCompare(x.ultima))
}

/** Foto do aluno no Sponte (só ~7% têm); cache longo — a foto quase não muda e vem pesada (base64).
 * Na visão do atendente (targetAlunoId) nem busca — staff-tickets não expõe essa ação; o Avatar
 * já cai nas iniciais sem foto. */
export function useFoto() {
  const { targetAlunoId } = useContext(Ctx)
  return useQuery<string | null>({
    queryKey: ['aluno-foto', targetAlunoId ?? 'self'],
    queryFn: async () => targetAlunoId ? null : (await portal<{ foto: string | null }>({ action: 'foto' })).foto,
    staleTime: 30 * 60_000, retry: 0,
  })
}

/** Foto redonda; sem foto (ou se ela falhar ao carregar), as iniciais do nome. */
export function AvatarEditavel({ nome, src, size, light }: { nome: string; src?: string | null; size: number; light?: boolean }) {
  const { targetAlunoId, readOnly } = useContext(Ctx)
  const qc = useQueryClient()
  const [salvando, setSalvando] = useState(false)
  if (targetAlunoId || readOnly) return <Avatar nome={nome} src={src} size={size} light={light} />
  async function escolher(arq: File | undefined) {
    if (!arq) return
    if (!/^image\/(jpeg|png|webp)$/.test(arq.type)) { showError('Use uma imagem JPG, PNG ou WebP.'); return }
    setSalvando(true)
    try {
      const bmp = await createImageBitmap(arq)
      const lado = Math.min(bmp.width, bmp.height), T = 400
      const cv = document.createElement('canvas'); cv.width = T; cv.height = T
      cv.getContext('2d')!.drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, T, T)
      await portal({ action: 'foto_salvar', foto: cv.toDataURL('image/jpeg', 0.85) })
      await qc.invalidateQueries({ queryKey: ['aluno-foto'] })
      showSuccess('Foto atualizada.')
    } catch (e: any) { showError(e?.message ?? 'Não foi possível salvar a foto.') } finally { setSalvando(false) }
  }
  return (
    <label className="relative shrink-0 cursor-pointer" title="Trocar minha foto">
      <Avatar nome={nome} src={src} size={size} light={light} />
      <span className="absolute -bottom-1 -right-1 rounded-full bg-[#13161D] p-1.5 text-white shadow">{salvando ? <Loader2 className="w-3 h-3 animate-spin" /> : <Camera className="w-3 h-3" />}</span>
      <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={salvando} onChange={(e) => { escolher(e.target.files?.[0]); e.target.value = '' }} />
    </label>
  )
}

export function Avatar({ nome, src, size = 56, light = false }: { nome: string; src?: string | null; size?: number; light?: boolean }) {
  const [falhou, setFalhou] = useState(false)
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  const iniciais = ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase()
  const box = { width: size, height: size }
  return src && !falhou
    ? <img src={src} alt={nome} style={box} onError={() => setFalhou(true)} className={`rounded-full object-cover object-top shrink-0 border ${light ? 'border-[#13161D]/15' : 'border-[var(--border)]'}`} />
    : <div style={{ ...box, fontSize: size * 0.36 }} aria-label={nome} className={`rounded-full font-bold flex items-center justify-center shrink-0 select-none ${light ? 'bg-white/50 text-[#13161D]' : 'bg-[var(--primary)]/10 text-[var(--primary)]'}`}>{iniciais || '?'}</div>
}

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dt = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR') : '—')
const today = new Date().toISOString().slice(0, 10)
const isPaid = (p: Parcela) => /quit|pag|baix/i.test(p.situacao ?? '') || !!p.data_pagamento
const isLate = (p: Parcela) => !isPaid(p) && !!p.vencimento && p.vencimento < today

function Box({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`glass-card p-4 ${className}`}>{children}</div>
}

function LoadState({ isLoading, error, refetch }: { isLoading: boolean; error: unknown; refetch: () => void }) {
  if (isLoading) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-[var(--text-muted)]" /></div>
  return (
    <Box className="text-center py-10 space-y-3">
      <AlertCircle className="w-8 h-8 mx-auto text-amber-400" />
      <p className="text-sm text-[var(--text-main)]">{(error as Error)?.message}</p>
      <button onClick={refetch} className="inline-flex items-center gap-1.5 text-xs text-[var(--primary)] hover:underline"><RefreshCw className="w-3.5 h-3.5" /> Tentar de novo</button>
    </Box>
  )
}

/** Aviso de mensalidade no Início: vence em até 5 dias, vence hoje ou em atraso. Calculado ao vivo das parcelas (paga some sozinho). */
function AvisoMensalidade({ parcelas, onGo }: { parcelas: Parcela[]; onGo: () => void }) {
  const abertas = parcelas.filter((p) => !isPaid(p) && p.vencimento).sort((a, b) => String(a.vencimento).localeCompare(String(b.vencimento)))
  const p = abertas[0]
  if (!p) return null
  const dias = Math.round((new Date(`${p.vencimento}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86400000)
  if (dias > 5) return null
  const atraso = dias < 0
  const msg = atraso
    ? `Sua mensalidade de ${dt(p.vencimento)} está em atraso há ${-dias} dia${dias === -1 ? '' : 's'}.${abertas.filter(isLate).length > 1 ? ` Você tem ${abertas.filter(isLate).length} parcelas em atraso.` : ''}`
    : dias === 0 ? 'Sua mensalidade vence hoje.' : `Sua mensalidade vence em ${dias} dia${dias === 1 ? '' : 's'} (${dt(p.vencimento)}).`
  return (
    <div className={`rounded-xl border p-4 flex items-center gap-3 ${atraso ? 'border-red-500/40 bg-red-500/10' : 'border-amber-500/40 bg-amber-500/10'}`}>
      <AlertCircle className={`w-5 h-5 shrink-0 ${atraso ? 'text-red-400' : 'text-amber-400'}`} />
      <p className="text-sm text-[var(--text-main)] flex-1">{msg}</p>
      <button onClick={onGo} className="text-xs font-semibold text-[var(--primary)] hover:underline shrink-0">{atraso ? 'Regularizar →' : 'Ver boleto →'}</button>
    </div>
  )
}

// ── Início ───────────────────────────────────────────────────

export function AlunoInicio({ onGo, onIndique }: { onGo: (tab: 'financeiro' | 'notas' | 'chamados' | 'documentos', foco?: NotasFoco) => void; onDeclaracao?: () => void; onIndique?: () => void }) {
  const { readOnly } = useContext(Ctx)
  const q = useOverview()
  const foto = useFoto()
  const rematCfg = useRematriculaConfig()
  const capas = useQuery<Record<string, string>>({ queryKey: ['portal-capas'], enabled: !readOnly, staleTime: 30 * 60_000, retry: 0, queryFn: async () => (await avaCall<{ capas?: Record<string, string> }>('capas')).capas ?? {} })
  if (!q.data) return <LoadState isLoading={q.isLoading} error={q.error} refetch={q.refetch} />
  const { aluno, matriculas, parcelas } = q.data
  const estadoRem = readOnly ? null : estadoRematricula(rematCfg.data, matriculas, parcelas, aluno)
  const proxima = parcelas.find((p) => !isPaid(p))
  const atrasadas = parcelas.filter(isLate)
  const cursos = agruparCursos(matriculas)
  const meuCurso = cursos[0] // vigentes primeiro
  const emAndamento = meuCurso?.turmas.filter((t) => VIGENTE.test(t.situacao ?? '')) ?? []
  const atual = emAndamento[0] ?? meuCurso?.turmas[0] // sem vigente: o período mais recente (turmas já vêm do mais novo pro mais velho)

  return (
    <div className="space-y-4">
      <div className={`relative overflow-hidden text-white ${readOnly ? '-mx-4 sm:-mx-6 -mt-4 sm:-mt-6 rounded-b-2xl' : 'left-1/2 -translate-x-1/2 w-screen -mt-4 sm:-mt-6'}`} style={{ background: 'linear-gradient(135deg,#18224f,#0d1431)' }}>
        <div aria-hidden className={`absolute inset-0 bg-cover bg-center bg-no-repeat`} style={{ backgroundImage: `url(${'/ava-hero-padrao.jpg'})` }} />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg,rgba(13,20,49,.96) 0%,rgba(13,20,49,.82) 45%,rgba(13,20,49,.55) 100%)' }} />
        <div className="absolute inset-0 bg-[#0d1431]/30 sm:hidden" />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16 flex items-center gap-5">
          <AvatarEditavel nome={aluno.nome} src={foto.data} size={84} light />
          <div className="min-w-0 flex-1">
            <p className="ava-mono text-[11px] sm:text-xs text-[#E9B64A]">Olá,</p>
            <p className="text-2xl sm:text-4xl font-extrabold leading-tight tracking-tight">{aluno.nome}</p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 mt-3 text-sm text-white/75">
              {aluno.ra && <span>RA <b className="text-white">{aluno.ra}</b></span>}
              {aluno.situacao && (
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${/^ativ/i.test(aluno.situacao.trim()) ? 'bg-emerald-400/20 text-emerald-200' : 'bg-red-400/20 text-red-200'}`}>
                  {aluno.situacao}
                </span>
              )}
              {aluno.email && <span className="break-all">{aluno.email}</span>}
            </div>
          </div>
        </div>
      </div>

      {/* Destaques no topo: Avaliação da CPA (só com o Portal ligado) e os banners do admin. Fora na visão de staff. */}
      {!readOnly && <PortalDestaques />}

      {estadoRem && rematCfg.data && <RematriculaCard estado={estadoRem} cfg={rematCfg.data} onFinanceiro={() => onGo('financeiro')} onChamado={() => onGo('chamados')} />}
      {!readOnly && onIndique && matriculas.some((m) => VIGENTE.test(m.situacao ?? '') && !/p[óo]s/i.test(`${m.curso ?? ''} ${m.turma ?? ''}`)) && (
        <button onClick={onIndique} className="w-full text-left rounded-xl border border-[#E9B64A]/50 bg-[#E9B64A]/10 p-4 flex items-center gap-3">
          <Gift className="w-5 h-5 shrink-0 text-[#B8860B]" />
          <span className="flex-1 text-sm text-[var(--text-main)]"><b>Indique e Ganhe:</b> cada amigo matriculado rende R$ 100,00 de desconto na sua mensalidade (até 4 indicações).</span>
          <span className="text-xs font-semibold text-[var(--primary)] shrink-0">Indicar →</span>
        </button>
      )}
      {!readOnly && <AvisoDocumentos onGo={() => onGo('documentos')} />}
      {!readOnly && <AvisoMensalidade parcelas={parcelas} onGo={() => onGo('financeiro')} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Box>
          <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5"><Wallet className="w-3.5 h-3.5" /> Próxima parcela</p>
          {proxima ? (
            <>
              <p className="text-2xl font-bold text-[var(--text-main)] mt-1">{brl(proxima.valor)}</p>
              <p className={`text-xs mt-0.5 ${isLate(proxima) ? 'text-red-400 font-semibold' : 'text-[var(--text-muted)]'}`}>
                {isLate(proxima) ? 'Venceu em ' : 'Vence em '}{dt(proxima.vencimento)}
              </p>
            </>
          ) : <p className="text-sm text-green-400 mt-2 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Nada em aberto</p>}
          {atrasadas.length > 0 && <p className="text-xs text-red-400 mt-2">{atrasadas.length} parcela(s) em atraso</p>}
          <button onClick={() => onGo('financeiro')} className="text-xs text-[var(--primary)] hover:underline mt-3">Ver financeiro →</button>
        </Box>
        <Box>
          <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5"><GraduationCap className="w-3.5 h-3.5" /> Meu curso</p>
          {meuCurso ? (
            <>
              <p className="text-sm font-semibold text-[var(--text-main)] mt-1 leading-snug">{meuCurso.nome}</p>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {emAndamento.length > 1 ? `${emAndamento.length} períodos em andamento` : `${periodoLabel(atual!.turma)} · ${atual!.situacao}`}
              </p>
            </>
          ) : <p className="text-sm text-[var(--text-muted)] mt-2">Nenhuma matrícula encontrada.</p>}
          <button onClick={() => onGo('notas')} className="text-xs text-[var(--primary)] hover:underline mt-3">Ver notas →</button>
        </Box>
      </div>

      {cursos.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-[var(--text-main)] flex items-center gap-2 px-1"><BookOpen className="w-4 h-4" /> Matrículas</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
            {cursos.map((c, i) => <CartaoMatricula key={c.nome} c={c} i={i} onGo={onGo} capa={chavesDoCursoSponte(c.nome).map(k => capas.data?.[k]).find(Boolean)} />)}
          </div>
        </div>
      )}
    </div>
  )
}


const PALETAS_MAT = [['#18224f', '#0d1431'], ['#2a3270', '#0d1431'], ['#1d2f5c', '#0d1431'], ['#3b2f5c', '#0d1431']]
/** Cartão vertical do curso (mesmo padrão dos cartões do AVA); tocar abre os períodos. */
function CartaoMatricula({ c, i, onGo, capa }: { c: CursoAgrupado; i: number; onGo: (t: 'notas', foco?: NotasFoco) => void; capa?: string }) {
  const [aberto, setAberto] = useState(false)
  const melhor = [...c.turmas].sort((x, y) => rankSituacao(x.situacao) - rankSituacao(y.situacao))[0].situacao
  const vig = VIGENTE.test(melhor ?? '')
  const ini = c.turmas.map(t => t.data_matricula).filter(Boolean).sort()[0] as string | undefined
  const fim = c.turmas.map(t => t.data_termino).filter(Boolean).sort().slice(-1)[0] as string | undefined
  const [c1, c2] = PALETAS_MAT[i % PALETAS_MAT.length]
  return (
    <>
      <button onClick={() => setAberto(true)} className="group relative block w-full text-left rounded-3xl overflow-hidden border border-white/10 shadow-sm hover:shadow-xl hover:border-[#C9A84C]/60 transition-colors min-h-[360px] text-white" style={{ background: `linear-gradient(135deg,${c1},${c2})` }}>
        <div aria-hidden className={`absolute inset-0 bg-cover bg-center bg-no-repeat ${capa ? '' : 'opacity-25'}`} style={{ backgroundImage: `url(${capa ?? '/ava-hero-padrao.jpg'})` }} />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0d1431] via-[#0d1431]/55 to-transparent" />
        <img src="/ficv-simbolo.png" alt="" className="absolute left-5 top-5 h-8 w-8 object-contain opacity-80" />
        {melhor && <span className={`absolute right-4 top-4 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide ${vig ? 'bg-emerald-400/90 text-[#0d1431]' : 'bg-white/20 text-white backdrop-blur'}`}>{melhor}</span>}
        <div className="absolute inset-0 p-6 flex flex-col justify-end">
          <span className="text-[10px] uppercase tracking-widest text-[#E0BF6A]">{/p[óo]s/i.test(c.nome) ? 'Pós-graduação' : 'Graduação'}</span>
          <h3 className="text-xl font-semibold uppercase leading-snug mt-2 line-clamp-3">{c.nome}</h3>
          <p className="text-sm text-white/75 mt-3">{c.turmas.length} {c.turmas.length === 1 ? 'período' : 'períodos'}</p>
          <p className="text-xs text-white/60 mt-4 pt-3 border-t border-white/15 leading-relaxed min-h-[2.9rem]">{ini ? `Matrícula ${dt(ini)}` : ''}{fim ? `\nTérmino ${dt(fim)}` : ''}</p>
        </div>
        <div className="absolute bottom-0 inset-x-0 h-1" style={{ background: vig ? '#22c55e' : 'rgba(255,255,255,.25)' }} />
      </button>
      {aberto && createPortal(
        <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-black/60 p-3 sm:p-8" onClick={() => setAberto(false)}>
          <div className="ava-tema portal-novo relative w-full max-w-lg rounded-3xl bg-[var(--ava-bg)] text-[var(--ava-text)] shadow-2xl p-6" onClick={e => e.stopPropagation()}>
            <button onClick={() => setAberto(false)} aria-label="Fechar" className="absolute right-4 top-4 rounded-full p-2 hover:bg-[var(--ava-surface)]"><X className="h-5 w-5" /></button>
            <p className="ava-mono text-[11px] text-[var(--ava-gold)]">Períodos</p>
            <p className="text-lg font-extrabold leading-snug pr-8 mb-4">{c.nome}</p>
            <div className="space-y-2">
              {c.turmas.map((m) => {
                const chip = <span className={`text-xs px-2.5 py-0.5 rounded-full border shrink-0 ${VIGENTE.test(m.situacao ?? '') ? 'border-emerald-500/40 text-emerald-600' : 'border-[var(--ava-line)] text-[var(--ava-muted)]'}`}>{m.situacao}</span>
                const info = (
                  <div className="min-w-0 text-left">
                    <p className="text-sm font-semibold leading-snug">{periodoLabel(m.turma)}</p>
                    <p className="text-xs text-[var(--ava-muted)]">matrícula {dt(m.data_matricula)}{m.data_termino ? ` · término ${dt(m.data_termino)}` : ''}</p>
                  </div>
                )
                return m.turma_id ? (
                  <button key={m.contrato_id} onClick={() => { setAberto(false); onGo('notas', { curso: c.nome, turma_id: m.turma_id }) }} aria-label={`Ver notas de ${periodoLabel(m.turma)}`}
                    className="w-full flex items-center justify-between gap-2 rounded-2xl border border-[var(--ava-line)] bg-[var(--ava-panel)] px-4 py-3 hover:shadow-md transition-shadow">
                    {info}<span className="flex items-center gap-1 shrink-0">{chip}<ChevronRight className="w-4 h-4 text-[var(--ava-muted)]" /></span>
                  </button>
                ) : (
                  <div key={m.contrato_id} className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--ava-line)] bg-[var(--ava-panel)] px-4 py-3">{info}{chip}</div>
                )
              })}
            </div>
          </div>
        </div>, document.body)}
    </>
  )
}

// ── Financeiro ───────────────────────────────────────────────

export function AlunoFinanceiro() {
  const { targetAlunoId, readOnly } = useContext(Ctx)
  const q = useOverview()
  const [busy, setBusy] = useState<string | null>(null)
  const [pay, setPay] = useState<Record<string, { link?: string; linha?: string; msg?: string }>>({})
  if (!q.data) return <LoadState isLoading={q.isLoading} error={q.error} refetch={q.refetch} />
  const { parcelas } = q.data
  const abertas = parcelas.filter((p) => !isPaid(p))
  const pagas = parcelas.filter(isPaid).reverse()

  const pagar = async (p: Parcela) => {
    const k = `${p.conta_receber_id}-${p.numero_parcela}`
    setBusy(k)
    try {
      const r = await portal<{ link?: string; linha_digitavel?: string; indisponivel?: boolean; motivo?: string }>({
        action: 'pagamento', conta_receber_id: p.conta_receber_id, numero_parcela: p.numero_parcela,
      }, targetAlunoId)
      if (r.link) { window.open(r.link, '_blank', 'noopener'); setPay((s) => ({ ...s, [k]: { link: r.link } })) }
      else if (r.linha_digitavel) setPay((s) => ({ ...s, [k]: { linha: r.linha_digitavel } }))
      else setPay((s) => ({ ...s, [k]: { msg: r.motivo ?? 'Pagamento online ainda não disponível.' } }))
    } catch (e) { showError((e as Error).message) }
    setBusy(null)
  }

  const Row = ({ p }: { p: Parcela }) => {
    const k = `${p.conta_receber_id}-${p.numero_parcela}`
    const st = pay[k]
    const paid = isPaid(p), late = isLate(p)
    return (
      <div className="py-3 border-b border-[var(--border)] last:border-0">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm uppercase text-[var(--text-main)]">
              {p.categoria ?? 'Parcela'} <span className="text-[var(--text-muted)]">· parcela {p.numero_parcela}</span>
            </p>
            <p className={`text-xs ${late ? 'text-red-400 font-semibold' : 'text-[var(--text-muted)]'}`}>
              {paid ? `Pago em ${dt(p.data_pagamento)}` : `${late ? 'Venceu' : 'Vence'} em ${dt(p.vencimento)}`}
              {p.forma ? ` · ${p.forma}` : ''}{p.bolsa ? ` · bolsa ${p.bolsa}` : ''}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-sm font-semibold text-[var(--text-main)]">{brl(paid && p.valor_pago ? p.valor_pago : p.valor)}</p>
            {paid
              ? <span className="text-[11px] text-green-400">Pago</span>
              : readOnly ? <span className="text-[11px] text-[var(--text-muted)]">Em aberto</span>
              : <button onClick={() => pagar(p)} disabled={busy === k}
                  className="text-[11px] text-[var(--primary)] hover:underline inline-flex items-center gap-1">
                  {busy === k ? <Loader2 className="w-3 h-3 animate-spin" /> : <CreditCard className="w-3 h-3" />} Pagar
                </button>}
          </div>
        </div>
        {st?.link && <a href={st.link} target="_blank" rel="noopener noreferrer" className="text-xs text-[var(--primary)] inline-flex items-center gap-1 mt-1">Abrir página de pagamento <ExternalLink className="w-3 h-3" /></a>}
        {st?.linha && (
          <button onClick={() => navigator.clipboard.writeText(st.linha!).then(() => showSuccess('Linha digitável copiada.'))}
            className="mt-1 text-xs font-mono text-[var(--text-main)] bg-[var(--bg-main)] rounded px-2 py-1 inline-flex items-center gap-1.5 break-all text-left">
            <Copy className="w-3 h-3 shrink-0" /> {st.linha}
          </button>
        )}
        {st?.msg && <p className="text-xs text-amber-400 mt-1">{st.msg} Se precisar, abra um atendimento no Financeiro.</p>}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Box><p className="text-xs uppercase text-[var(--text-muted)]">Em aberto</p><p className="text-xl font-bold text-[var(--text-main)]">{brl(abertas.reduce((s, p) => s + p.valor, 0))}</p><p className="text-xs text-[var(--text-muted)]">{abertas.length} parcela(s)</p></Box>
        <Box><p className="text-xs uppercase text-[var(--text-muted)]">Em atraso</p><p className={`text-xl font-bold ${parcelas.some(isLate) ? 'text-red-400' : 'text-green-400'}`}>{brl(parcelas.filter(isLate).reduce((s, p) => s + p.valor, 0))}</p><p className="text-xs text-[var(--text-muted)]">{parcelas.filter(isLate).length} parcela(s)</p></Box>
      </div>
      <Box>
        <p className="text-sm font-semibold uppercase text-[var(--text-main)] mb-1 flex items-center gap-2"><CalendarDays className="w-4 h-4" /> A pagar</p>
        {abertas.length ? abertas.map((p) => <Row key={`${p.conta_receber_id}-${p.numero_parcela}`} p={p} />) : <p className="text-sm text-green-400 py-3">Nenhuma parcela em aberto. 🎉</p>}
      </Box>
      {pagas.length > 0 && (
        <Box>
          <p className="text-sm font-semibold uppercase text-[var(--text-main)] mb-1">Pagas</p>
          {pagas.map((p) => <Row key={`${p.conta_receber_id}-${p.numero_parcela}`} p={p} />)}
        </Box>
      )}
      <p className="text-xs text-[var(--text-muted)] text-center">Parcelas com vencimento a partir de 01/02/2026, do sistema acadêmico (Sponte). Pagou há pouco? Pode levar até 3 dias úteis para aparecer.</p>
    </div>
  )
}

// ── Notas ────────────────────────────────────────────────────

type Avaliacao = { nome: string; nota: string }
type Disciplina = {
  disciplina: string; modulo: number | null; notas: string[]; media: string | null; faltas: string | null; situacao: string | null
  // 01/10: AV1/AV2 nomeados (só turma presencial lança assim no Sponte; achado ao vivo
  // comparando print do Sponte com o do Moodle) e Exame Final (só quando a disciplina tem
  // exame e a nota já foi lançada) — ver alunoSponte.ts
  avaliacoes: Avaliacao[] | null; exame_final: string | null
}

// 01/10: tinha Aprovado/Reprovado (oficial do Sponte quando tinha, calculado pela nota quando
// não) — usuário pediu pra tirar ("não há questionamentos"): só a média, sempre neutra (ver o
// bloco "text-right" mais abaixo). O chip Vigente/Encerrado do período é outra coisa (status
// da MATRÍCULA, não da nota da disciplina) e não mudou.

export function AlunoNotas({ foco }: { foco?: NotasFoco | null }) {
  const { targetAlunoId } = useContext(Ctx)
  const q = useOverview()
  // um curso (ex.: Bacharelado em Teologia - EAD) reúne todos os períodos/turmas em que o aluno esteve
  const cursos = useMemo(() => agruparCursos((q.data?.matriculas ?? []).filter((m) => m.turma_id)), [q.data])
  const [escolhido, setEscolhido] = useState<string | null>(foco?.curso ?? null)
  const curso = cursos.find((c) => c.nome === escolhido) ?? cursos[0] ?? null
  // manda o NOME do período junto (não só o id) — turma_id negativo = período que só existe
  // no Moodle (retake sem matrícula própria no Sponte, ver periodosExtrasDoMoodle); sem o
  // nome, o backend não tem como saber qual período buscar lá (achado ao vivo 01/10, caso
  // real: aluno refez "Hebraico Bíblico I" num período que o Sponte nunca registrou).
  const pedidos = curso?.turmas.map((t) => ({ turma_id: t.turma_id!, turma: t.turma })) ?? []
  const ids = pedidos.map((p) => p.turma_id)
  const b = useQuery<{ turmas: { turma_id: number; disciplinas: Disciplina[] }[] }>({
    queryKey: ['aluno-boletim', targetAlunoId ?? 'self', ids.join(',')],
    queryFn: () => portal({ action: 'boletim', turmas: pedidos }, targetAlunoId),
    enabled: ids.length > 0, staleTime: 5 * 60_000, retry: 1,
  })
  // veio do Início tocando num período: rola até ele quando o boletim carregar (uma vez)
  const [rolou, setRolou] = useState(false)
  useEffect(() => {
    if (!foco?.turma_id || rolou || !b.data) return
    setRolou(true)
    requestAnimationFrame(() => document.getElementById(`periodo-${foco.turma_id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }, [foco, rolou, b.data])
  if (!q.data) return <LoadState isLoading={q.isLoading} error={q.error} refetch={q.refetch} />
  if (!curso) return <Box className="text-center py-10 text-sm text-[var(--text-muted)]">Nenhuma turma encontrada.</Box>

  // só períodos com disciplina lançada viram seção; os vazios (cancelados etc.) entram na contagem no rodapé
  const secoes = curso.turmas
    .map((t) => ({ t, disciplinas: b.data?.turmas.find((x) => x.turma_id === t.turma_id)?.disciplinas ?? [] }))
    .filter((x) => x.disciplinas.length > 0 || x.t.turma_id === foco?.turma_id) // o período tocado no Início aparece mesmo vazio
  return (
    <div className="space-y-4">
      {/* Curso: cartão com o nome inteiro (quebra linha, não corta); com mais de 1 curso o cartão
          inteiro vira o seletor (select nativo invisível por cima → picker do celular) */}
      <div className="relative glass-card px-4 py-3 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
          <GraduationCap className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{cursos.length > 1 ? 'Curso · toque para trocar' : 'Curso'}</p>
          <p className="text-sm font-semibold text-[var(--text-main)] leading-snug">{curso.nome}</p>
          <p className="text-xs text-[var(--text-muted)]">{curso.turmas.length} {curso.turmas.length === 1 ? 'período' : 'períodos'}{curso.vigente ? ' · Cursando' : ''}</p>
        </div>
        {cursos.length > 1 && (
          <>
            <ChevronsUpDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
            <select value={curso.nome} onChange={(e) => setEscolhido(e.target.value)} aria-label="Trocar curso"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base">
              {cursos.map((c) => <option key={c.nome} value={c.nome}>{c.nome}</option>)}
            </select>
          </>
        )}
      </div>
      {!b.data ? <LoadState isLoading={b.isLoading} error={b.error} refetch={b.refetch} /> : secoes.length === 0 ? (
        <Box><p className="text-sm text-[var(--text-muted)]">Nenhuma disciplina lançada ainda.</p></Box>
      ) : (
        <>
          {secoes.map(({ t, disciplinas }) => (
            <details key={t.turma_id} id={`periodo-${t.turma_id}`} open={VIGENTE.test(t.situacao ?? '') || t.turma_id === foco?.turma_id} className={`glass-card group scroll-mt-20 ${foco?.turma_id === t.turma_id ? 'ring-2 ring-[var(--primary)]/40' : ''}`}>
              <summary className="list-none cursor-pointer px-4 py-3 flex items-center gap-2 [&::-webkit-details-marker]:hidden">
                <p className="text-sm font-semibold text-[var(--text-main)] flex-1 min-w-0 truncate">{periodoLabel(t.turma)}</p>
                {t.situacao && (
                  <span className={`text-[11px] px-2 py-0.5 rounded-full shrink-0 ${VIGENTE.test(t.situacao) ? 'bg-emerald-500/15 text-emerald-500' : 'bg-[var(--border)] text-[var(--text-muted)]'}`}>{t.situacao}</span>
                )}
                <ChevronsUpDown className="w-4 h-4 text-[var(--text-muted)] shrink-0 group-open:rotate-90 transition-transform" />
              </summary>
              <div className="px-4 pb-1 divide-y divide-[var(--border)] border-t border-[var(--border)]">
                {disciplinas.length === 0 && <p className="py-3 text-sm text-[var(--text-muted)]">Nenhuma disciplina lançada neste período.</p>}
                {disciplinas.map((d, i) => {
                  // Módulo/Exame Final/faltas seguem numa linha só (são informação avulsa);
                  // AV1/AV2/Fase 1... (só presencial e EAD lançam assim — ver avaliacoes em
                  // alunoSponte.ts/alunoMoodle.ts) ganham cada um a PRÓPRIA linha (pedido do
                  // usuário 01/10: "deixar melhor diagramado" — antes vinha tudo espremido
                  // numa linha só, separado por "·", difícil de ler com mais de 2 itens)
                  const meta = [
                    d.modulo ? `Módulo ${d.modulo}` : null,
                    !d.avaliacoes?.length && d.notas.length > 1 ? `notas ${d.notas.join(' · ')}` : null,
                    d.exame_final ? `Exame Final ${d.exame_final}` : null,
                    d.faltas ? `${d.faltas} falta(s)` : null,
                  ].filter(Boolean).join(' · ')
                  return (
                  <div key={i} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm uppercase text-[var(--text-main)] leading-snug">{d.disciplina}</p>
                      {meta && <p className="text-xs text-[var(--text-muted)] mt-0.5">{meta}</p>}
                      {!!d.avaliacoes?.length && (
                        <div className="mt-1 space-y-0.5 max-w-[240px]">
                          {d.avaliacoes.map((a, j) => (
                            <p key={j} className="text-xs text-[var(--text-muted)] flex items-baseline justify-between gap-3">
                              <span className="truncate">{a.nome}</span>
                              <span className="shrink-0 font-medium text-[var(--text-main)]">{a.nota}</span>
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                    {/* pedido do usuário 01/10: sem Aprovado/Reprovado (gera dúvida quando um
                        vem do Sponte oficial e outro é calculado) — só a média, sempre neutra */}
                    <div className="text-right shrink-0">
                      <p className="text-lg font-bold text-[var(--text-main)]">{d.media ?? '—'}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">{d.media ? 'média' : 'sem nota'}</p>
                    </div>
                  </div>
                  )
                })}
              </div>
            </details>
          ))}
          {curso.turmas.length > secoes.length && (
            <p className="text-xs text-[var(--text-muted)] text-center">
              {curso.turmas.length - secoes.length} {curso.turmas.length - secoes.length === 1 ? 'período sem disciplinas lançadas' : 'períodos sem disciplinas lançadas'} no sistema acadêmico.
            </p>
          )}
        </>
      )}
    </div>
  )
}

// ── Declaração de Matrícula ─────────────────────────────────
// Pedido do usuário 01/10: "dá pra fazer isso direto pelo Sponte?" — não: a API do Sponte
// (WSAPIEdu, as 138 funções do WSDL) não tem um "gerar declaração", só GetContratoPDFBase64
// (o contrato, documento diferente) e GetCertificadoValido (só VALIDA um certificado que já
// existe). O documento aqui é montado por nós, com os dados reais do aluno (Sponte) — mesmo
// texto/layout que a secretaria já emite hoje pelo sistema deles (modelo que o usuário mandou).

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const dataPorExtenso = (d: Date) => `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`
// aluno.data_nascimento vem "AAAA-MM-DD" (brDate do Sponte) → "DD/MM/AAAA" pro texto da declaração
const dataBr = (iso: string | null) => {
  const [y, m, d] = (iso ?? '').split('-')
  return d && m && y ? `${d}/${m}/${y}` : null
}
// "Teologia Ead - 2026.2 - P4" / "Modular - 2026.2" → "2026.2" (mesmo padrão de periodoKey acima)
const semestreDaTurma = (turma: string | null) => turma?.match(/\b(20\d{2}\.\d)\b/)?.[1] ?? null

export function AlunoDeclaracao({ onVoltar }: { onVoltar: () => void }) {
  const q = useOverview()
  const { targetAlunoId } = useContext(Ctx)
  const [auth, setAuth] = useState<{ codigo: string; hash: string; emitido_em: string; qr: string } | null>(null)
  const [emitindo, setEmitindo] = useState(false)
  // imprimir = registrar a emissão no servidor (código, hash, IP) e só então abrir a impressão, com o QR de verificação no rodapé
  const imprimir = async () => {
    if (targetAlunoId || auth) { window.print(); return }
    setEmitindo(true)
    try {
      const d = await portal<{ codigo: string; hash: string; emitido_em: string }>({ action: 'declaracao_emitir' })
      const qr = await QRCode.toDataURL(`${window.location.origin}/verificar/${d.codigo}`, { margin: 0, width: 220 })
      setAuth({ ...d, qr })
      setTimeout(() => window.print(), 400)
    } catch (e: any) { showError(e?.message ?? 'Não foi possível gerar a declaração agora.') } finally { setEmitindo(false) }
  }
  if (!q.data) return <div className="p-4 sm:p-6 max-w-2xl mx-auto"><LoadState isLoading={q.isLoading} error={q.error} refetch={q.refetch} /></div>
  const { aluno, matriculas } = q.data
  const vig = matriculas.find((m) => VIGENTE.test(m.situacao ?? '')) ?? matriculas[0] ?? null
  const semestre = semestreDaTurma(vig?.turma ?? null)
  const nascimento = dataBr(aluno.data_nascimento)

  return (
    <div className="min-h-screen bg-[var(--bg-main)]">
      {/* barra de ação — some ao imprimir (@media print), só o documento sai na folha */}
      <div className="print:hidden sticky top-0 z-10 bg-[var(--bg-main)]/95 backdrop-blur border-b border-[var(--border)] px-4 py-3 flex items-center justify-between">
        <button onClick={onVoltar} className="flex items-center gap-1 text-sm text-[var(--text-muted)] hover:text-[var(--text-main)]">
          <ChevronRight className="w-4 h-4 rotate-180" /> Voltar
        </button>
        <button onClick={imprimir} disabled={emitindo} className="btn-primary text-sm px-4 py-2 rounded-lg flex items-center gap-2 disabled:opacity-60">
          {emitindo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />} Imprimir / Salvar PDF
        </button>
      </div>

      {!vig && (
        <p className="print:hidden max-w-2xl mx-auto mt-4 px-4 text-sm text-red-500">
          Nenhuma matrícula encontrada no sistema acadêmico — a declaração pode sair incompleta. Procure a secretaria se precisar dela com urgência.
        </p>
      )}

      {/* o documento: fundo branco/texto preto FIXO (é uma folha pra imprimir, não segue o tema escuro do portal) */}
      <div className="max-w-2xl mx-auto bg-white text-black p-8 sm:p-12 my-4 sm:my-8 rounded-xl shadow-sm print:shadow-none print:rounded-none print:max-w-none print:m-0 print:p-10">
        <div className="flex justify-center mb-6">
          <img src="https://siteficv.vercel.app/images/test-logo.png" alt="FICV" className="h-20 w-auto object-contain" />
        </div>
        <div className="text-center space-y-0.5 mb-8">
          <p className="font-bold text-sm">FACULDADE INTERNACIONAL CIDADE VIVA</p>
          <p className="font-bold text-sm">Credenciada pelo MEC - Portaria nº 35 de 19/01/2018</p>
          <p className="font-bold text-sm">CNPJ: 09.491.298/0003-16</p>
        </div>
        <p className="text-center font-bold text-base mb-10">DECLARAÇÃO DE MATRÍCULA</p>
        <p className="text-center font-bold text-sm leading-relaxed mb-10 px-2">
          Declaramos para os devidos fins que, o(a) aluno(a) {aluno.nome}, matrícula nº {aluno.ra ?? '—'}
          {nascimento ? `, nascido(a) em ${nascimento}` : ''}
          {aluno.cpf ? `, portador(a) do documento de número ${aluno.cpf}` : ''}
          , encontra-se regularmente matriculado(a) no curso:{' '}
          {vig?.curso ?? '—'}, nesta Instituição de Ensino Superior{semestre ? `, no semestre letivo de ${semestre}` : ''}.
        </p>
        <p className="text-center font-bold text-sm mb-20">João Pessoa/PB, {dataPorExtenso(new Date())}.</p>

        {/* assinatura + carimbo da Secretaria Acadêmica — mesma imagem usada no Sponte (pedido do
            usuário 01/10: "pode manter essa assinatura aí") */}
        <div className="flex flex-col items-center">
          <img src="/documentos/assinatura-secretaria-academica.png" alt="Assinatura — Secretaria Acadêmica" className="w-[28rem] h-auto object-contain" />
        </div>

        <div className="text-center text-xs mt-8 space-y-0.5">
          <p>Rua Luzia Simões Bertoline, nº 50, Aeroclube</p>
          <p>João Pessoa/PB - CEP: 58.036.630</p>
          <p className="underline">83 3041-7471</p>
          <p className="underline">ficv.edu.br</p>
          <p className="underline">faculdade@cidadeviva.org</p>
        </div>
        {auth && (
          <div className="mt-6 flex items-center gap-3 border border-black p-2 text-[10px] leading-snug" style={{ breakInside: 'avoid' }}>
            <img src={auth.qr} alt="QR code de verificação" className="h-[88px] w-[88px] shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold">DOCUMENTO COM AUTENTICIDADE VERIFICÁVEL</p>
              <p>Código: <b>{auth.codigo}</b> · Emitido em {new Date(auth.emitido_em).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' })}</p>
              <p>Confira em <b>{window.location.origin}/verificar/{auth.codigo}</b> (ou leia o QR code).</p>
              <p className="break-all">Hash SHA-256: {auth.hash}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
