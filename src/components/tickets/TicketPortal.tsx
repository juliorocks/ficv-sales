/**
 * TicketPortal — visão do ALUNO
 * Permite abrir novos tickets e acompanhar os seus.
 * Props passadas pelo AlunoPortalPage (auth separado do sistema interno).
 */
import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Ticket, TicketCategoria, TicketPrioridade } from '../../types/database'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Textarea } from '../ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog'
import { TicketDetail } from './TicketDetail'
import { InstallAppBanner } from './InstallAppBanner'
import { AlunoCadastro } from '../portal/AlunoCadastro'
import { PortalShell, type PortalTab } from '../portal/PortalShell'
import { DocsLista, useDocs } from '../documentos/DocsAluno'
import { avaCall } from '../ava/avaApi'
import { useNavigate } from 'react-router-dom'
import { RematriculaPopup, estadoRematricula, useRematriculaConfig } from '../portal/Rematricula'
import { IndiqueGanhe } from '../indique/IndiqueGanhe'
import { AlunoInicio, AlunoFinanceiro, AlunoNotas, AlunoDeclaracao, useOverview, type NotasFoco } from './AlunoPainel'
import { showSuccess, showError } from '../../utils/toast'
import {
  Plus, Ticket as TicketIcon, Clock, CheckCircle2,
  AlertCircle, ChevronRight, Loader2, Search, Star, LogOut, Home, Wallet, BookOpen, RefreshCw, Bell, MessageCircle, FileText
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'

// ── Constants ────────────────────────────────────────────────

const CATEGORIAS: { value: TicketCategoria; label: string; desc: string; icon: string }[] = [
  { value: 'financeiro',      label: 'Financeiro',      desc: 'Boleto, pagamento, desconto',        icon: '💳' },
  { value: 'academico',       label: 'Acadêmico',       desc: 'Notas, conteúdo e atividades — com o tutor do seu curso', icon: '📚' },
  { value: 'secretaria',      label: 'Secretaria',      desc: 'Matrícula, documentos, declarações', icon: '📋' },
  { value: 'suporte_tecnico', label: 'Suporte Técnico', desc: 'Acesso à plataforma, login, erros',  icon: '🔧' },
  { value: 'certificado',     label: 'Certificado',     desc: 'Emissão, prazo, reenvio',            icon: '🎓' },
  { value: 'biblioteca',      label: 'Biblioteca',      desc: 'Acervo, empréstimos, biblioteca virtual', icon: '📖' },
  { value: 'cancelamento',    label: 'Cancelamento',    desc: 'Cancelar matrícula ou curso',        icon: '❌' },
  { value: 'outros',          label: 'Outros',          desc: 'Outros assuntos',                    icon: '💬' },
]

const LIMITE_TICKETS_ABERTOS = 2

const STATUS_LABELS: Record<string, string> = {
  aberto: 'Aberto',
  em_atendimento: 'Em Atendimento',
  aguardando_aluno: 'Aguardando você',
  resolvido: 'Resolvido',
  fechado: 'Fechado',
}

const STATUS_COLORS: Record<string, string> = {
  aberto: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  em_atendimento: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  aguardando_aluno: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
  resolvido: 'bg-green-500/15 text-green-400 border-green-500/30',
  fechado: 'bg-gray-500/15 text-gray-400 border-gray-500/30',
}

// ── Curso do chamado = matrículas do aluno no Sponte ─────────
// O nome do Sponte ("Bacharelado Em Teologia - Ead (Teologia Ead 2026.1)") é ligado ao
// catálogo do CRM (courses) quando todas as palavras do curso aparecem nele; EAD ×
// Presencial pela palavra "ead". O nível (graduação/pós) decide a fila da Tutoria.
const norm = (v: string) => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
// "Bacharelado Em Teologia - Ead (Teologia Ead 2026.1)" → "Bacharelado Em Teologia - Ead" (mesmo curso, outra turma)
const semTurma = (v: string) => v.replace(/\s*\([^)]*\)\s*$/, '').trim()
const cursoBase = (v: string) => norm(semTurma(v))
const PALAVRAS_VAZIAS = new Set(['e', 'de', 'do', 'da', 'dos', 'das', 'em', 'o', 'a', 'presencial'])
const nivelDoCurso = (nome: string): 'pos' | 'graduacao' | null => {
  const n = norm(nome)
  if (/\bpos\b|pos-|especializa|mba/.test(n)) return 'pos'
  if (/bacharel|licencia|tecnolog|gradua/.test(n)) return 'graduacao'
  return null
}
// Palavra INTEIRA (não substring: "Psicoteologia" não é "Teologia") e mesmo nível (pós só casa
// com curso de pós) — o curso decide qual tutor vê o chamado (ticket_queue_members.cursos).
function cursoDoCatalogo(nomeSponte: string, cursos: { id: number; name: string; type?: string }[]): number | null {
  const alvo = norm(nomeSponte)
  const palavras = new Set(alvo.split(/[^a-z0-9]+/).filter(Boolean))
  const ead = palavras.has('ead')
  const nivel = nivelDoCurso(nomeSponte)
  let melhor: { id: number; n: number } | null = null
  for (const c of cursos) {
    const nome = norm(c.name)
    if (/\bead\b/.test(nome) !== ead && /(\bead\b|presencial)/.test(nome)) continue
    if (nivel && c.type) {
      const tipo = /p[oó]s/i.test(c.type) ? 'pos' : /gradua/i.test(c.type) ? 'graduacao' : null
      if (tipo && tipo !== nivel) continue
    }
    const toks = nome.split(/[^a-z0-9]+/).filter(t => t && !PALAVRAS_VAZIAS.has(t) && t !== 'ead')
    if (toks.length && toks.every(t => palavras.has(t)) && (!melhor || toks.length > melhor.n)) melhor = { id: c.id, n: toks.length }
  }
  return melhor?.id ?? null
}

// ── New Ticket Form ──────────────────────────────────────────

interface NewTicketDialogProps {
  alunoId: string
  alunoNome: string
  alunoEmail: string
  onClose: () => void
  onCreated?: (t: Ticket) => void  // abre a conversa do chamado recém-criado
  onDeclaracao?: () => void        // atalho: emitir a declaração direto, sem abrir chamado
}

function NewTicketDialog({ alunoId, alunoNome, alunoEmail, onClose, onCreated, onDeclaracao }: NewTicketDialogProps) {
  const qc = useQueryClient()
  const [step, setStep] = useState<'categoria' | 'detalhes'>('categoria')
  const [categoria, setCategoria] = useState<TicketCategoria | null>(null)
  const [titulo, setTitulo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [prioridade, setPrioridade] = useState<TicketPrioridade>('media')
  const [cursoId, setCursoId] = useState<string>('__nenhum__')
  const [saving, setSaving] = useState(false)
  // pedido do usuário 14/10 ("não é possível travar a quantidade de tickets abertos no
  // mesmo assunto?" — mesmo aluno reabrindo "boleto sem desconto" 3x em vez de esperar o
  // chamado já aberto): antes de criar, avisa se já existe um chamado aberto na MESMA
  // categoria e deixa escolher ver o existente ou abrir mesmo assim (categoria é ampla
  // — "Financeiro" cobre várias coisas distintas — então não trava, só avisa).
  const [duplicateTicket, setDuplicateTicket] = useState<Ticket | null>(null)
  const [abertos, setAbertos] = useState<Ticket[]>([])
  useEffect(() => {
    let vivo = true
    supabase.from('tickets').select('*').eq('aluno_id', alunoId)
      .not('status', 'in', '(resolvido,fechado)').order('created_at', { ascending: false })
      .then(({ data }) => { if (vivo) setAbertos((data ?? []) as Ticket[]) })
    return () => { vivo = false }
  }, [alunoId])
  const limiteAtingido = abertos.length >= LIMITE_TICKETS_ABERTOS

  const { data: cursos = [] } = useQuery({
    queryKey: ['courses'],
    queryFn: async () => {
      const { data } = await supabase.from('courses').select('id, name, type').order('type').order('name')
      return data ?? []
    },
  })
  // matrículas do próprio aluno no Sponte (vigentes primeiro, sem repetir o curso)
  const ov = useOverview()
  const minhas = (() => {
    const vistos = new Set<string>()
    return [...(ov.data?.matriculas ?? [])]
      .sort((a, b) => Number(/vigente|ativ|cursando/i.test(b.situacao ?? '')) - Number(/vigente|ativ|cursando/i.test(a.situacao ?? ''))
        || String(b.data_matricula).localeCompare(String(a.data_matricula)))
      .filter(m => m.curso && !vistos.has(cursoBase(m.curso)) && vistos.add(cursoBase(m.curso)))
  })()
  const usaSponte = minhas.length > 0
  // já vem marcada a matrícula atual (quem tem um curso só não precisa escolher)
  const [autoSel, setAutoSel] = useState(false)
  useEffect(() => {
    if (usaSponte && !autoSel && cursoId === '__nenhum__') { setCursoId('m:0'); setAutoSel(true) }
  }, [usaSponte, autoSel, cursoId])

  // nível do curso marcado (decide a fila da Tutoria: graduação × pós)
  const nivelEscolhido: 'pos' | 'graduacao' | null = (() => {
    if (!cursoId || cursoId === '__nenhum__') return null
    if (cursoId.startsWith('m:')) { const m = minhas[Number(cursoId.slice(2))]; return m?.curso ? nivelDoCurso(m.curso) : null }
    const t = (cursos as any[]).find(c => String(c.id) === cursoId)?.type ?? ''
    return /p[oó]s/i.test(t) ? 'pos' : /gradua/i.test(t) ? 'graduacao' : null
  })()

  const submit = async () => {
    if (!titulo.trim() || !descricao.trim() || !categoria) {
      showError('Preencha todos os campos obrigatórios.')
      return
    }
    if (categoria === 'academico' && (!cursoId || cursoId === '__nenhum__')) {
      showError('Para o assunto Acadêmico, escolha o curso — é ele que define a sua turma de tutores.')
      return
    }
    const { data: emAberto } = await supabase.from('tickets').select('*')
      .eq('aluno_id', alunoId).not('status', 'in', '(resolvido,fechado)')
      .order('created_at', { ascending: false })
    const lista = (emAberto ?? []) as Ticket[]
    setAbertos(lista)
    if (lista.length >= LIMITE_TICKETS_ABERTOS) return
    const aberto = categoria === 'outros' ? null : (lista.find(t => t.categoria === categoria) ?? null)
    setDuplicateTicket(aberto)
    if (aberto) return
    setSaving(true)
    try {
      const { data: ticketData, error: tErr } = await supabase.from('tickets').insert({
        protocolo: '',   // trigger preencherá
        titulo: titulo.trim(),
        categoria,
        prioridade,
        status: 'aberto',
        aluno_id: alunoId,
        aluno_nome: alunoNome,
        aluno_email: alunoEmail,
        ...(() => {
          if (!cursoId || cursoId === '__nenhum__') return { curso_id: null }
          if (usaSponte && cursoId.startsWith('m:')) {
            const m = minhas[Number(cursoId.slice(2))]
            if (!m?.curso) return { curso_id: null }
            return { curso_nome: m.curso, curso_id: cursoDoCatalogo(m.curso, cursos as any), nivel: nivelDoCurso(m.curso) }
          }
          return { curso_id: Number(cursoId) }
        })(),
      }).select().single()
      if (tErr) throw tErr

      const { error: mErr } = await supabase.from('ticket_messages').insert({
        ticket_id: ticketData.id,
        autor_id: alunoId,
        autor_nome: alunoNome,
        autor_role: 'aluno',
        conteudo: descricao.trim(),
        interno: false,
      })
      if (mErr) throw mErr

      qc.invalidateQueries({ queryKey: ['tickets'] })
      showSuccess(`Atendimento ${ticketData.protocolo} aberto!`)
      onClose()
      onCreated?.(ticketData as Ticket)
    } catch (e: any) {
      showError(/ASSUNTO_JA_ABERTO/.test(e?.message ?? '')
        ? 'Você já tem um atendimento aberto nesse assunto. Continue por ele.'
        : /LIMITE_TICKETS_ABERTOS/.test(e?.message ?? '')
        ? `Você já tem ${LIMITE_TICKETS_ABERTOS} atendimentos em aberto. Continue por um deles ou aguarde a resolução.`
        : (e?.message ?? 'Erro ao abrir ticket.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg bg-[var(--bg-card)] border-[var(--border)]">
        <DialogHeader>
          <DialogTitle className="text-[var(--text-main)]">
            {step === 'categoria' ? 'Qual é o assunto?' : 'Descreva sua solicitação'}
          </DialogTitle>
        </DialogHeader>

        {limiteAtingido ? (
          <div className="space-y-3 mt-2">
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">
              Você já tem {LIMITE_TICKETS_ABERTOS} atendimentos em aberto. Para a equipe conseguir acompanhar, só é possível abrir outro depois que um deles for resolvido.
              Se o assunto for o mesmo ou estiver ligado a um deles, continue pelo atendimento existente.
            </div>
            {abertos.map(t => (
              <button key={t.id} onClick={() => { onClose(); onCreated?.(t) }}
                className="w-full flex items-center gap-3 p-3 rounded-lg border border-[var(--border)] hover:border-[var(--primary)] text-left">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-mono text-[var(--text-muted)]">{t.protocolo} · {STATUS_LABELS[t.status] ?? t.status}</p>
                  <p className="text-sm font-medium text-[var(--text-main)] truncate">{t.titulo}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
              </button>
            ))}
          </div>
        ) : step === 'categoria' ? (
          <div className="grid grid-cols-1 gap-2 mt-2">
            {onDeclaracao && (
              <button onClick={() => { onClose(); onDeclaracao() }}
                className="flex items-center gap-3 p-3 rounded-lg border border-[var(--primary)]/40 bg-[var(--primary)]/5 hover:bg-[var(--primary)]/10 transition-all text-left group">
                <span className="text-2xl">📄</span>
                <div className="flex-1">
                  <p className="text-sm font-medium text-[var(--primary)]">Declaração de Matrícula</p>
                  <p className="text-xs text-[var(--text-muted)]">Emita agora, na hora, sem abrir atendimento</p>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--primary)]" />
              </button>
            )}
            {CATEGORIAS.map(cat => (
              <button
                key={cat.value}
                onClick={() => { setCategoria(cat.value); setStep('detalhes'); setDuplicateTicket(null) }}
                className="flex items-center gap-3 p-3 rounded-lg border border-[var(--border)] hover:border-[var(--primary)] hover:bg-[var(--primary)]/5 transition-all text-left group"
              >
                <span className="text-2xl">{cat.icon}</span>
                <div className="flex-1">
                  <p className="text-sm font-medium text-[var(--text-main)] group-hover:text-[var(--primary)]">{cat.label}</p>
                  <p className="text-xs text-[var(--text-muted)]">{cat.desc}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--primary)]" />
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-4 mt-2">
            <div className="flex items-center gap-2 p-2 rounded-lg bg-[var(--primary)]/10 border border-[var(--primary)]/20">
              <span className="text-lg">{CATEGORIAS.find(c => c.value === categoria)?.icon}</span>
              <span className="text-sm text-[var(--primary)] font-medium">
                {CATEGORIAS.find(c => c.value === categoria)?.label}
              </span>
              <button onClick={() => setStep('categoria')} className="ml-auto text-xs text-[var(--text-muted)] hover:text-[var(--text-main)]">
                Alterar
              </button>
            </div>

            <div>
              <label className="text-xs font-medium text-[var(--text-muted)] mb-1 block">Título da solicitação *</label>
              <Input
                value={titulo}
                onChange={e => setTitulo(e.target.value)}
                placeholder="Ex: Boleto com valor incorreto"
                className="bg-[var(--bg-main)] border-[var(--border)] text-[var(--text-main)]"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-[var(--text-muted)] mb-1 block">Descreva o problema *</label>
              <Textarea
                value={descricao}
                onChange={e => setDescricao(e.target.value)}
                placeholder="Explique o que aconteceu, quando ocorreu e o que você já tentou..."
                className="resize-none bg-[var(--bg-main)] border-[var(--border)] text-[var(--text-main)]"
                rows={4}
              />
            </div>

            <div>
              <label className="text-xs font-medium text-[var(--text-muted)] mb-1 block">
                {categoria === 'academico' ? 'Curso *' : usaSponte ? 'Curso (das suas matrículas)' : 'Curso (opcional)'}
              </label>
              <Select value={cursoId} onValueChange={setCursoId}>
                <SelectTrigger className="bg-[var(--bg-main)] border-[var(--border)] text-[var(--text-main)]">
                  <SelectValue placeholder="Selecione o curso relacionado..." />
                </SelectTrigger>
                <SelectContent>
                  {categoria !== 'academico' && <SelectItem value="__nenhum__">— Não se aplica —</SelectItem>}
                  {usaSponte ? (
                    <div>
                      <div className="px-2 py-1.5 text-xs font-bold text-[var(--text-muted)] uppercase tracking-wide">Minhas matrículas</div>
                      {minhas.map((m, i) => (
                        <SelectItem key={m.contrato_id} value={`m:${i}`}>
                          {semTurma(m.curso!)}{m.situacao && !/vigente|ativ|cursando/i.test(m.situacao) ? ` (${m.situacao.toLowerCase()})` : ''}
                        </SelectItem>
                      ))}
                    </div>
                  ) : ['Graduação', 'Pós-Graduação', 'Curso Livre'].map(tipo => {
                    const grupo = cursos.filter((c: any) => c.type === tipo)
                    if (!grupo.length) return null
                    return (
                      <div key={tipo}>
                        <div className="px-2 py-1.5 text-xs font-bold text-[var(--text-muted)] uppercase tracking-wide">{tipo}</div>
                        {grupo.map((c: any) => (
                          <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                        ))}
                      </div>
                    )
                  })}
                </SelectContent>
              </Select>
              {categoria === 'academico' && nivelEscolhido && (
                <p className="text-[11px] text-[var(--text-muted)] mt-1">Vai para a <b className="text-[var(--text-main)]">Tutoria da {nivelEscolhido === 'pos' ? 'Pós-graduação' : 'Graduação'}</b>.</p>
              )}
            </div>

            <div>
              <label className="text-xs font-medium text-[var(--text-muted)] mb-1 block">Urgência</label>
              <Select value={prioridade} onValueChange={v => setPrioridade(v as TicketPrioridade)}>
                <SelectTrigger className="bg-[var(--bg-main)] border-[var(--border)] text-[var(--text-main)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="baixa">🟢 Baixa — Sem urgência</SelectItem>
                  <SelectItem value="media">🟡 Média — Pode aguardar</SelectItem>
                  <SelectItem value="alta">🟠 Alta — Preciso resolver em breve</SelectItem>
                  <SelectItem value="urgente">🔴 Urgente — Bloqueando meu acesso</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {duplicateTicket && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm space-y-2">
                <p className="text-amber-200">
                  Você já tem o atendimento <span className="font-mono">{duplicateTicket.protocolo}</span> aberto nesse mesmo assunto
                  ("{duplicateTicket.titulo}", {STATUS_LABELS[duplicateTicket.status] ?? duplicateTicket.status}). Não é possível abrir outro
                  nesse assunto: continue por esse atendimento, que a equipe já está acompanhando.
                </p>
                <Button size="sm" variant="outline" className="w-full"
                  onClick={() => { onClose(); onCreated?.(duplicateTicket) }}>
                  Continuar pelo atendimento existente
                </Button>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={() => setStep('categoria')} className="flex-1">
                Voltar
              </Button>
              <Button onClick={submit} disabled={saving} className="flex-1 btn-primary">
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
                Abrir Ticket
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ── Main ─────────────────────────────────────────────────────

interface TicketPortalProps {
  alunoId: string
  alunoNome: string
  alunoEmail: string
  appInstalado?: boolean
  onLogout?: () => void
}

// Versão nova publicada? Compara o script principal (nome com hash, muda a cada deploy)
// da página que está rodando com o da página no servidor. Em dev não há hash → nunca "nova".
async function hasNewVersion(): Promise<boolean> {
  try {
    const current = document.querySelector<HTMLScriptElement>('script[type=module][src*="/assets/index-"]')?.src.match(/\/assets\/index-[^/]+\.js/)?.[0]
    if (!current) return false
    const html = await fetch(`/?v=${Date.now()}`, { cache: 'no-store' }).then((r) => r.text())
    const latest = html.match(/\/assets\/index-[^"']+\.js/)?.[0]
    return !!latest && latest !== current
  } catch { return false }
}

export function TicketPortal({ alunoId, alunoNome, alunoEmail, appInstalado, onLogout }: TicketPortalProps) {
  const qc = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  // App instalado (principalmente iPhone) não tem "puxar pra atualizar" → botão no cabeçalho
  // Se já saiu versão nova do portal, recarrega o app inteiro; senão só os dados.
  const refreshAll = async () => {
    setRefreshing(true)
    if (await hasNewVersion()) { window.location.reload(); return }
    await qc.invalidateQueries().catch(() => {})
    setTimeout(() => setRefreshing(false), 400)
  }
  // App instalado fica "vivo" em segundo plano: ao voltar pra ele, pega a versão nova sozinho
  useEffect(() => {
    const onVisible = async () => { if (document.visibilityState === 'visible' && await hasNewVersion()) window.location.reload() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])
  // 'declaracao' não entra na barra de baixo (tabs) — só acessível pelo botão em Início,
  // tela própria em branco (document), sem o header/nav escuro do portal por cima.
  const [tab, setTab] = useState<'inicio' | 'financeiro' | 'notas' | 'chamados' | 'cadastro' | 'documentos' | 'declaracao' | 'indique'>(() => {
    if (/^\/indique\/?$/.test(window.location.pathname)) return 'indique'
    const a = new URLSearchParams(window.location.search).get('aba')
    return a === 'financeiro' || a === 'notas' || a === 'chamados' || a === 'cadastro' || a === 'documentos' ? a : 'inicio'
  })
  // período tocado no Início → Notas abre já nele (some ao trocar de aba pelo menu)
  const [notasFoco, setNotasFoco] = useState<NotasFoco | null>(null)
  const navigate = useNavigate()
  const ava = useQuery({ queryKey: ['ava-acesso-portal', alunoId], queryFn: () => avaCall<{ liberado: boolean }>('acesso'), staleTime: 300_000, retry: 0 })
  const docsPend = useDocs('aluno')
  const rematCfg = useRematriculaConfig()
  const ovw = useOverview()
  const estadoRem = estadoRematricula(rematCfg.data, ovw.data?.matriculas ?? [], ovw.data?.parcelas ?? [], ovw.data?.aluno)
  const irPara = (t: PortalTab) => { if (t === 'estudos') { navigate('/ava'); return } setNotasFoco(null); setTab(t); window.scrollTo({ top: 0 }) }
  const [showNew, setShowNew] = useState(false)
  const [subChamados, setSubChamados] = useState<'chamados' | 'documentos'>('chamados')
  const [selected, setSelected] = useState<Ticket | null>(null)
  const [search, setSearch] = useState('')

  const { data: tickets = [], isLoading } = useQuery<Ticket[]>({
    queryKey: ['tickets', 'aluno', alunoId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tickets')
        .select('*, curso:courses(name, type)')
        .eq('aluno_id', alunoId)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
    refetchInterval: 30000,
  })

  // Link direto de um chamado (?chamado=<id>) — vem do aviso por WhatsApp/e-mail, abre o
  // chamado na hora em vez do aluno ter que procurar na lista.
  const deepLinkHandled = useRef(false)
  useEffect(() => {
    if (deepLinkHandled.current || isLoading) return
    deepLinkHandled.current = true
    const id = Number(new URLSearchParams(window.location.search).get('chamado'))
    if (!id) return
    const t = tickets.find(t => t.id === id)
    if (t) { setTab('chamados'); setSelected(t) }
    const url = new URL(window.location.href)
    url.searchParams.delete('chamado')
    window.history.replaceState(null, '', url.toString())
  }, [isLoading, tickets])

  const filtered = tickets.filter(t =>
    t.titulo.toLowerCase().includes(search.toLowerCase()) ||
    t.protocolo.toLowerCase().includes(search.toLowerCase())
  )

  const open = tickets.filter(t => !['resolvido', 'fechado'].includes(t.status)).length
  const aguardando = tickets.filter(t => t.status === 'aguardando_aluno').length
  const fechados = tickets.filter(t => ['resolvido', 'fechado'].includes(t.status)).length
  const tabs = [
    { id: 'inicio', label: 'Início', icon: Home },
    { id: 'financeiro', label: 'Financeiro', icon: Wallet },
    { id: 'notas', label: 'Notas', icon: BookOpen },
    { id: 'chamados', label: 'Atendimento', icon: TicketIcon, badge: aguardando },
  ] as const

  // tela própria (documento pra imprimir) — sem o header/nav escuro do portal por cima
  if (tab === 'declaracao') return <AlunoDeclaracao onVoltar={() => { setSubChamados('documentos'); setTab('chamados') }} />

  return (
    <PortalShell tab={tab as PortalTab} onTab={irPara} aguardando={aguardando} docsPendentes={docsPend.data?.pendentes.length ?? 0} mostrarEstudos={!!ava.data?.liberado} onRefresh={refreshAll} refreshing={refreshing} onLogout={onLogout}>
      {tab === 'inicio' && !appInstalado && <InstallAppBanner />}
      <RematriculaPopup estado={estadoRem} cfg={rematCfg.data} onFinanceiro={() => irPara('financeiro')} onChamado={() => { setTab('chamados'); setShowNew(true); window.scrollTo({ top: 0 }) }} />

      {tab !== 'chamados' && (
        <div className="p-4 sm:p-6 pb-28 sm:pb-6 max-w-5xl mx-auto">
          {tab === 'inicio' && <AlunoInicio onIndique={() => { setTab('indique'); window.scrollTo({ top: 0 }) }} onGo={(t, foco) => { setNotasFoco(t === 'notas' ? foco ?? null : null); setTab(t); window.scrollTo({ top: 0 }); if (t === 'chamados') setShowNew(true) }} onDeclaracao={() => { setTab('declaracao'); window.scrollTo({ top: 0 }) }} />}
          {tab === 'financeiro' && <AlunoFinanceiro />}
          {tab === 'notas' && <AlunoNotas foco={notasFoco} />}
          {tab === 'cadastro' && <AlunoCadastro />}
          {tab === 'documentos' && <DocsPortal />}
          {tab === 'indique' && <IndiqueGanhe />}
        </div>
      )}

      {tab === 'chamados' && <div className="p-4 sm:p-6 pb-28 sm:pb-6 max-w-5xl mx-auto space-y-5 sm:space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-[var(--text-main)]">{subChamados === 'chamados' ? 'Atendimento' : 'Documentos'}</h1>
            <p className="text-sm text-[var(--text-muted)] mt-0.5">{subChamados === 'chamados' ? 'Abra solicitações e acompanhe o atendimento' : 'Emita na hora, sem abrir atendimento'}</p>
          </div>
          {subChamados === 'chamados' && (
            <Button onClick={() => setShowNew(true)} className="btn-primary gap-2 hidden sm:inline-flex">
              <Plus className="w-4 h-4" /> Novo Atendimento
            </Button>
          )}
        </div>

        {/* Sub-abas */}
        <div className="flex gap-2">
          {([['chamados', 'Atendimentos', TicketIcon], ['documentos', 'Documentos', FileText]] as const).map(([id, label, Icon]) => (
            <button key={id} onClick={() => setSubChamados(id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm transition-colors ${subChamados === id ? 'bg-[var(--primary)]/10 font-bold text-[var(--primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'}`}>
              <Icon className="w-4 h-4" /> {label}
              {id === 'chamados' && aguardando > 0 && <span className="rounded-full bg-purple-500 px-1.5 text-[10px] font-bold text-white">{aguardando}</span>}
            </button>
          ))}
        </div>

        {subChamados === 'documentos' && (
          <div className="space-y-2">
            <button onClick={() => { setTab('declaracao'); window.scrollTo({ top: 0 }) }} className="w-full glass-card p-4 flex items-center gap-3 text-left hover:border-[var(--primary)]/40 transition-all">
              <span className="w-10 h-10 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0"><FileText className="w-5 h-5" /></span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold text-[var(--text-main)]">Declaração de Matrícula</span>
                <span className="block text-xs text-[var(--text-muted)]">Emita na hora, com código de verificação.</span>
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
            </button>
          </div>
        )}

        {subChamados === 'chamados' && <>
        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Em aberto', value: open, icon: Clock, color: 'text-blue-400' },
            { label: 'Aguardando você', value: aguardando, icon: AlertCircle, color: 'text-purple-400' },
            { label: 'Encerrados', value: fechados, icon: CheckCircle2, color: 'text-green-400' },
          ].map(stat => (
            <div key={stat.label} className="glass-card p-3 sm:p-4 flex flex-col sm:flex-row items-center sm:items-center gap-1 sm:gap-3 text-center sm:text-left">
              <stat.icon className={`w-5 h-5 ${stat.color}`} />
              <div>
                <p className="text-xl font-bold text-[var(--text-main)]">{stat.value}</p>
                <p className="text-[11px] sm:text-xs leading-tight text-[var(--text-muted)]">{stat.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por título ou protocolo..."
            className="pl-9 bg-[var(--bg-card)] border-[var(--border)] text-[var(--text-main)]"
          />
        </div>

        {/* Tickets list */}
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--text-muted)]" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 glass-card">
            <TicketIcon className="w-12 h-12 mx-auto mb-3 text-[var(--text-muted)] opacity-40" />
            <p className="text-[var(--text-main)] font-medium">Nenhum ticket encontrado</p>
            <p className="text-sm text-[var(--text-muted)] mt-1">Clique em "Novo Ticket" para abrir uma solicitação</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map(t => (
              <button
                key={t.id}
                onClick={() => setSelected(t)}
                className="w-full glass-card p-4 text-left hover:border-[var(--primary)]/40 transition-all group"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="text-xs font-mono text-[var(--primary)]">{t.protocolo}</span>
                      <span className={`text-xs px-2 py-0.5 rounded border ${STATUS_COLORS[t.status]}`}>
                        {STATUS_LABELS[t.status]}
                      </span>
                      {t.status === 'aguardando_aluno' && (
                        <span className="text-xs bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded animate-pulse">
                          Sua resposta é esperada
                        </span>
                      )}
                      {t.avaliado && (
                        <span className="flex items-center gap-1 text-xs text-amber-400">
                          <Star className="w-3 h-3 fill-current" /> Avaliado
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-[var(--text-main)] truncate group-hover:text-[var(--primary)]">
                      {t.titulo}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      {CATEGORIAS.find(c => c.value === t.categoria)?.label}
                      {(t.curso?.name || (t as any).curso_nome) && <> · <span className="text-[var(--primary)]/70">{t.curso?.name ?? (t as any).curso_nome}</span></>}
                      {' · '}{formatDistanceToNow(new Date(t.updated_at), { addSuffix: true, locale: ptBR })}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--primary)] mt-1 shrink-0" />
                </div>
              </button>
            ))}
          </div>
        )}
        </>}
      </div>}

      {/* Botão de chat (todas as abas): abre a solicitação de chamado */}
      <button onClick={() => { setTab('chamados'); setSubChamados('chamados'); setShowNew(true) }} aria-label="Falar com a secretaria — abrir atendimento" title="Abrir atendimento"
        className="fixed right-4 sm:right-6 z-40 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] sm:bottom-6 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--primary)] text-white shadow-lg shadow-black/30 hover:scale-105 active:scale-95 transition-transform">
        <MessageCircle className="w-6 h-6" />
      </button>
      {showNew && (
        <NewTicketDialog
          alunoId={alunoId}
          alunoNome={alunoNome}
          alunoEmail={alunoEmail}
          onClose={() => setShowNew(false)}
          onCreated={(t) => setSelected(t)}
          onDeclaracao={() => { setTab('declaracao'); window.scrollTo({ top: 0 }) }}
        />
      )}
      {selected && (
        <TicketDetail
          ticket={selected}
          onClose={() => setSelected(null)}
          alunoId={alunoId}
          alunoNome={alunoNome}
        />
      )}
    </PortalShell>
  )
}

function DocsPortal() { return <DocsLista modo="aluno" /> }
