import { useState, useEffect, useRef, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/use-auth'
import type { Ticket, TicketMessage, TicketEvaluation, TicketStatus } from '../../types/database'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog'
import { Button } from '../ui/button'
import { Textarea } from '../ui/textarea'
import { KbAskPanel } from '../KbAskPanel'
import { QuickRepliesMenu, QuickReplySlash } from '../QuickReplies'
import { Badge } from '../ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'
import { Combobox } from '../ui/combobox'
import { showSuccess, showError } from '../../utils/toast'
import { withTimeout } from '../../utils/withTimeout'
import {
  X, Send, Lock, Clock, CheckCircle2, Star, ChevronRight,
  MessageSquare, Shield, Loader2, UserCircle2, AlertCircle,
  Paperclip, FileText, ImageIcon, Download, XCircle, Mic, MicOff, Play, BookOpen, Trash2, GraduationCap, Bot
} from 'lucide-react'
import { AlunoPainelDrawer } from './AlunoPainelDrawer'
import { formatDistanceToNow, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

// ── Helpers ─────────────────────────────────────────────────

const STATUS_LABELS: Record<TicketStatus, string> = {
  aberto: 'Aberto',
  em_atendimento: 'Em Atendimento',
  aguardando_aluno: 'Aguardando Aluno',
  resolvido: 'Resolvido',
  fechado: 'Fechado',
}

const STATUS_COLORS: Record<TicketStatus, string> = {
  aberto: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  em_atendimento: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  aguardando_aluno: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
  resolvido: 'bg-green-500/15 text-green-400 border-green-500/30',
  fechado: 'bg-gray-500/15 text-gray-400 border-gray-500/30',
}

// ── Evaluation Form ──────────────────────────────────────────

function EvaluationForm({ ticket, onDone, alunoId }: { ticket: Ticket; onDone: () => void; alunoId?: string }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const evaluatorId = alunoId ?? user?.id
  const [csat, setCsat] = useState(0)
  const [ces, setCes] = useState(0)
  const [fcr, setFcr] = useState<boolean | null>(null)
  const [nps, setNps] = useState<number | null>(null)
  const [comentario, setComentario] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!csat || !ces || fcr === null || nps === null) {
      showError('Preencha todas as avaliações antes de enviar.')
      return
    }
    setSaving(true)
    try {
      const { error: evErr } = await supabase.from('ticket_evaluations').insert({
        ticket_id: ticket.id,
        aluno_id: evaluatorId,
        csat_nota: csat,
        ces_nota: ces,
        fcr_resolvido: fcr,
        nps_nota: nps,
        comentario: comentario || null,
      })
      if (evErr) throw evErr

      const { error: tErr } = await supabase
        .from('tickets')
        .update({ avaliado: true, status: 'fechado' })
        .eq('id', ticket.id)
      if (tErr) throw tErr

      qc.invalidateQueries({ queryKey: ['ticket', ticket.id] })
      qc.invalidateQueries({ queryKey: ['tickets'] })
      showSuccess('Avaliação enviada! Obrigado pelo feedback.')
      onDone()
    } catch {
      showError('Erro ao enviar avaliação.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* CSAT */}
      <div>
        <p className="text-sm font-medium text-[var(--text-main)] mb-2">
          Qual sua satisfação com o atendimento? <span className="text-[var(--danger)]">*</span>
        </p>
        <p className="text-xs text-[var(--text-muted)] mb-3">CSAT — Customer Satisfaction Score</p>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map(n => (
            <button
              key={n}
              onClick={() => setCsat(n)}
              className={`flex-1 py-3 rounded-lg border text-sm font-medium transition-all ${
                csat === n
                  ? 'bg-[var(--primary)] border-[var(--primary)] text-white'
                  : 'border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--primary)]'
              }`}
            >
              <Star className={`w-4 h-4 mx-auto mb-1 ${csat >= n ? 'fill-current' : ''}`} />
              {['Péssimo', 'Ruim', 'Regular', 'Bom', 'Excelente'][n - 1]}
            </button>
          ))}
        </div>
      </div>

      {/* CES */}
      <div>
        <p className="text-sm font-medium text-[var(--text-main)] mb-2">
          Qual foi o esforço para resolver seu problema? <span className="text-[var(--danger)]">*</span>
        </p>
        <p className="text-xs text-[var(--text-muted)] mb-3">CES — Customer Effort Score (1 = Muito fácil · 7 = Muito difícil)</p>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5, 6, 7].map(n => (
            <button
              key={n}
              onClick={() => setCes(n)}
              className={`flex-1 py-2 rounded-lg border text-sm font-bold transition-all ${
                ces === n
                  ? 'bg-[var(--primary)] border-[var(--primary)] text-white'
                  : 'border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--primary)]'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="flex justify-between mt-1">
          <span className="text-xs text-green-400">Muito fácil</span>
          <span className="text-xs text-red-400">Muito difícil</span>
        </div>
      </div>

      {/* FCR */}
      <div>
        <p className="text-sm font-medium text-[var(--text-main)] mb-2">
          Seu problema foi resolvido neste atendimento? <span className="text-[var(--danger)]">*</span>
        </p>
        <p className="text-xs text-[var(--text-muted)] mb-3">FCR — First Contact Resolution</p>
        <div className="flex gap-3">
          {[true, false].map(val => (
            <button
              key={String(val)}
              onClick={() => setFcr(val)}
              className={`flex-1 py-3 rounded-lg border text-sm font-medium transition-all ${
                fcr === val
                  ? val
                    ? 'bg-green-500/20 border-green-500 text-green-400'
                    : 'bg-red-500/20 border-red-500 text-red-400'
                  : 'border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--primary)]'
              }`}
            >
              {val ? '✓ Sim, foi resolvido' : '✗ Não foi resolvido'}
            </button>
          ))}
        </div>
      </div>

      {/* NPS */}
      <div>
        <p className="text-sm font-medium text-[var(--text-main)] mb-2">
          De 0 a 10, qual a chance de recomendar nosso suporte? <span className="text-[var(--danger)]">*</span>
        </p>
        <p className="text-xs text-[var(--text-muted)] mb-3">NPS — Net Promoter Score</p>
        <div className="flex gap-1">
          {[0,1,2,3,4,5,6,7,8,9,10].map(n => (
            <button
              key={n}
              onClick={() => setNps(n)}
              className={`flex-1 py-2 rounded-lg border text-xs font-bold transition-all ${
                nps === n
                  ? n >= 9 ? 'bg-green-500 border-green-500 text-white'
                  : n >= 7 ? 'bg-amber-500 border-amber-500 text-white'
                  : 'bg-red-500 border-red-500 text-white'
                  : 'border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--primary)]'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="flex justify-between mt-1">
          <span className="text-xs text-red-400">Detrator</span>
          <span className="text-xs text-green-400">Promotor</span>
        </div>
      </div>

      {/* Comentário */}
      <div>
        <p className="text-sm font-medium text-[var(--text-main)] mb-2">Comentário adicional (opcional)</p>
        <Textarea
          value={comentario}
          onChange={e => setComentario(e.target.value)}
          placeholder="Conte-nos mais sobre sua experiência..."
          className="resize-none bg-[var(--bg-card)] border-[var(--border)] text-[var(--text-main)]"
          rows={3}
        />
      </div>

      <Button onClick={submit} disabled={saving} className="w-full btn-primary">
        {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
        Enviar Avaliação e Fechar Ticket
      </Button>
    </div>
  )
}

// ── Main ─────────────────────────────────────────────────────

interface Props {
  ticket: Ticket
  onClose: () => void
  /** Passado pelo AlunoPortalPage — quando presente, trata como sessão de aluno */
  alunoId?: string
  alunoNome?: string
}

// Nota interna do `ticket-transfer`: cabeçalho + "Últimas N mensagens:" + uma linha "[dd/mm hh:mm] Quem: texto" por mensagem.
function ConversaTransferida({ texto }: { texto: string }) {
  const [cabecalho, ...resto] = texto.split(/\n\s*\n/)
  const msgs: { hora: string; autor: string; texto: string }[] = []
  for (const linha of resto.join('\n\n').replace(/^Últimas \d+ mensagens:\n?/, '').split('\n')) {
    const r = linha.match(/^\[(\d{2}\/\d{2},? \d{2}:\d{2})\] ([^:]{1,60}): ([\s\S]*)$/)
    if (r) msgs.push({ hora: r[1], autor: r[2], texto: r[3] })
    else if (msgs.length) msgs[msgs.length - 1].texto += '\n' + linha
  }
  if (!msgs.length) return <>{texto}</>
  const cliente = (msgs.find((x) => x.autor !== 'Bot/IA') ?? msgs[0]).autor
  return (
    <div className="space-y-2">
      <p className="font-semibold">{cabecalho}</p>
      <div className="space-y-1.5 max-h-96 overflow-y-auto pr-1">
        {msgs.map((x, i) => (
          <div key={i} className={`flex ${x.autor === cliente ? 'justify-start' : 'justify-end'}`}>
            <div className={`max-w-[88%] rounded-2xl px-3 py-1.5 border ${x.autor === cliente ? 'bg-[var(--bg-main)] border-[var(--border)] text-[var(--text-main)]' : 'bg-amber-500/20 border-amber-500/30'}`}>
              <div className="text-[11px] opacity-70"><strong>{x.autor}</strong> · {x.hora}</div>
              <div className="whitespace-pre-wrap break-words">{x.texto}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function TicketDetail({ ticket, onClose, alunoId, alunoNome }: Props) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const bottomRef = useRef<HTMLDivElement>(null)

  // Se alunoId foi passado (portal do aluno), nunca é staff
  const isStaff = alunoId ? false : ['admin', 'agent', 'secretaria', 'tutor', 'coordenador', 'atendente', 'biblioteca'].includes(String(user?.role ?? ''))
  const currentUserId = alunoId ?? user?.id
  const currentUserName = alunoNome ?? user?.full_name ?? ''
  // Painel do Aluno (Início/Financeiro/Notas) no chamado — pedido 02/10. Financeiro é dado mais
  // sensível: só quem já lida com cobrança (admin/agent/secretaria/coordenador).
  const [showAlunoPainel, setShowAlunoPainel] = useState(false)
  const canSeeFinanceiro = ['admin', 'agent', 'secretaria', 'coordenador'].includes(String(user?.role ?? ''))
  // Aba "Histórico do Aluno" — pedido do usuário 09/10: viu o mesmo assunto (cancelamento)
  // se repetir e perguntou "como vejo o histórico de atendimento dessa aluna?" sem ter como.
  // Só pra equipe (o aluno já sabe quando ele mesmo escreveu, e "quem atendeu" não faz
  // sentido pro lado dele).
  const [activeTab, setActiveTab] = useState<'conversa' | 'historico'>('conversa')
  const [nestedTicket, setNestedTicket] = useState<Ticket | null>(null)

  const [msg, setMsg] = useState('')
  const [kbOpen, setKbOpen] = useState(false)
  const [interno, setInterno] = useState(false)
  const [sending, setSending] = useState(false)
  const [showEval, setShowEval] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([]) // object URLs para preview local
  const fileInputRef = useRef<HTMLInputElement>(null)
  const msgTextareaRef = useRef<HTMLTextAreaElement>(null)
  const [uploadProgress, setUploadProgress] = useState<string | null>(null)

  // Gravação de áudio
  const [recording, setRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? [])
    const valid = selected.filter(f => {
      if (f.size > MAX_FILE_SIZE) {
        showError(`"${f.name}" excede o limite de 10MB.`)
        return false
      }
      return true
    })
    setFiles(prev => {
      const all = [...prev, ...valid]
      return all.slice(0, 5)
    })
    // Gera preview local para imagens
    valid.forEach(f => {
      if (f.type.startsWith('image/')) {
        const url = URL.createObjectURL(f)
        setPreviews(prev => [...prev, url])
      } else {
        setPreviews(prev => [...prev, ''])
      }
    })
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function removeFile(idx: number) {
    if (previews[idx]) URL.revokeObjectURL(previews[idx])
    setFiles(prev => prev.filter((_, i) => i !== idx))
    setPreviews(prev => prev.filter((_, i) => i !== idx))
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm'
      const mr = new MediaRecorder(stream, { mimeType })
      audioChunksRef.current = []
      mr.ondataavailable = e => { if (e.data.size > 0) audioChunksRef.current.push(e.data) }
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop())
        const blob = new Blob(audioChunksRef.current, { type: mimeType })
        await sendAudio(blob, mimeType)
      }
      mr.start(200)
      mediaRecorderRef.current = mr
      setRecording(true)
      setRecordingSeconds(0)
      recordingTimerRef.current = setInterval(() => setRecordingSeconds(s => s + 1), 1000)
    } catch {
      showError('Não foi possível acessar o microfone. Verifique as permissões do navegador.')
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop()
      setRecording(false)
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current)
      setRecordingSeconds(0)
    }
  }

  function cancelRecording() {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.ondataavailable = null
      mediaRecorderRef.current.onstop = null
      mediaRecorderRef.current.stop()
      mediaRecorderRef.current.stream?.getTracks().forEach(t => t.stop())
      setRecording(false)
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current)
      setRecordingSeconds(0)
    }
  }

  async function sendAudio(blob: Blob, mimeType: string) {
    setSending(true)
    try {
      await withTimeout(supabase.auth.getSession(), 8000, 'A sessão').catch(() => {})
      const ext = mimeType.includes('ogg') ? 'ogg' : 'webm'
      const ts = Date.now()
      const path = `${ticket.id}/audio-${ts}.${ext}`
      setUploadProgress('Enviando áudio...')
      const { error: upErr } = await supabase.storage
        .from('ticket-attachments')
        .upload(path, blob, { contentType: mimeType, cacheControl: '3600' })
      setUploadProgress(null)
      if (upErr) { showError('Erro ao enviar áudio.'); return }
      const { data: { publicUrl } } = supabase.storage.from('ticket-attachments').getPublicUrl(path)

      const role = isStaff ? (user?.role === 'admin' ? 'admin' : 'atendente') : 'aluno'
      const { error } = await supabase.from('ticket_messages').insert({
        ticket_id: ticket.id,
        autor_id: currentUserId,
        autor_nome: currentUserName,
        autor_role: role,
        conteudo: '🎵 Mensagem de voz',
        interno: isStaff ? interno : false,
        attachments: [{ name: `audio-${ts}.${ext}`, url: publicUrl, type: mimeType, size: blob.size }],
      })
      if (error) throw error

      if (isStaff && !t.first_response_at) {
        await supabase.from('tickets').update({
          first_response_at: new Date().toISOString(),
          status: 'em_atendimento',
          atendente_id: currentUserId,
        }).eq('id', ticket.id)
      }
      if (!isStaff && t.status === 'aguardando_aluno') {
        await supabase.from('tickets').update({ status: 'em_atendimento' }).eq('id', ticket.id)
      }
      qc.invalidateQueries({ queryKey: ['ticket-messages', ticket.id] })
      qc.invalidateQueries({ queryKey: ['ticket', ticket.id] })
      qc.invalidateQueries({ queryKey: ['tickets'] })
    } catch {
      showError('Erro ao enviar mensagem de voz.')
    } finally {
      setSending(false)
    }
  }

  async function uploadFiles(ticketId: number): Promise<{ name: string; url: string; type: string; size: number }[]> {
    const ts = Date.now()
    const uploads = files.map(async (file, idx) => {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const path = `${ticketId}/${ts}-${idx}-${safeName}`
      setUploadProgress(`Enviando ${idx + 1}/${files.length}: ${file.name}`)
      const { error } = await supabase.storage.from('ticket-attachments').upload(path, file, {
        cacheControl: '3600',
        upsert: false,
      })
      if (error) { showError(`Erro ao enviar "${file.name}": ${error.message}`); return null }
      const { data: { publicUrl } } = supabase.storage.from('ticket-attachments').getPublicUrl(path)
      return { name: file.name, url: publicUrl, type: file.type, size: file.size }
    })
    const results = await Promise.all(uploads)
    setUploadProgress(null)
    return results.filter(Boolean) as { name: string; url: string; type: string; size: number }[]
  }

  // Fetch messages
  const { data: messages = [], isLoading } = useQuery<TicketMessage[]>({
    queryKey: ['ticket-messages', ticket.id],
    queryFn: async () => {
      let q = supabase
        .from('ticket_messages')
        .select('*')
        .eq('ticket_id', ticket.id)
        .order('created_at', { ascending: true })
      if (!isStaff) q = q.eq('interno', false)
      const { data, error } = await q
      if (error) throw error
      return data
    },
    refetchInterval: 5000,
  })

  // Apagar mensagem (soft delete — fica "Mensagem apagada" no lugar, não some da conversa):
  // só quem mandou pode apagar a própria, admin apaga qualquer uma. Pedido do usuário 02/10.
  const canDeleteMessage = (m: TicketMessage) => isStaff && (m.autor_id === currentUserId || user?.role === 'admin')
  async function deleteMessage(id: number) {
    if (!window.confirm('Apagar esta mensagem? Ela vai aparecer como "Mensagem apagada" pra quem já viu a conversa.')) return
    await withTimeout(supabase.auth.getSession(), 8000, 'A sessão').catch(() => {})
    const { data, error } = await withTimeout(
      supabase.from('ticket_messages').update({ deleted_at: new Date().toISOString(), deleted_by: currentUserId }).eq('id', id).select('id'),
      15000, 'Apagar a mensagem',
    ).catch((e) => ({ data: null, error: e }))
    if (error || !data?.length) { showError(error?.message ?? 'Não foi possível apagar (sua sessão pode ter expirado). Recarregue a página e tente de novo.'); return }
    qc.invalidateQueries({ queryKey: ['ticket-messages', ticket.id] })
  }

  // Fetch ticket (para status atualizado)
  const { data: currentTicket } = useQuery<Ticket>({
    queryKey: ['ticket', ticket.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tickets')
        .select('*, atendente:profiles!tickets_atendente_id_fkey(full_name), curso:courses(name, type)')
        .eq('id', ticket.id)
        .single()
      if (error) throw error
      return data
    },
    refetchInterval: 8000,
    initialData: ticket,
  })

  const t = currentTicket ?? ticket

  // Buscar atendentes (staff)
  const { data: atendentes = [] } = useQuery({
    queryKey: ['staff-profiles'],
    queryFn: async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, full_name')
        .in('role', ['admin', 'agent', 'secretaria', 'tutor', 'coordenador', 'atendente', 'biblioteca'])
      return data ?? []
    },
    enabled: isStaff,
  })
  const atendentesOrdenados = useMemo(
    () => [...atendentes].sort((x: any, y: any) => (x.full_name ?? '').localeCompare(y.full_name ?? '', 'pt-BR')),
    [atendentes],
  )

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const sendMessage = async () => {
    if (!msg.trim() && files.length === 0) return
    setSending(true)
    try {
      // mesmo padrão de token-refresh das outras ações desta tela (changeStatus etc.) — essa
      // aqui nunca tinha ganhado a proteção, apesar de ser a ação mais usada da tela. Achado
      // ao vivo 19/10: Izabelly levou "Erro ao enviar mensagem" sem conseguir responder um
      // chamado — RLS de ticket_messages exige autor_id = auth.uid() exato; token expirado
      // no meio quebra isso sem aviso nenhum até cair aqui.
      await withTimeout(supabase.auth.getSession(), 8000, 'A sessão').catch(() => {})
      const role = isStaff ? (user?.role === 'admin' ? 'admin' : 'atendente') : 'aluno'

      // Faz upload dos arquivos ANTES de inserir a mensagem (paralelo)
      let uploaded: { name: string; url: string; type: string; size: number }[] = []
      if (files.length > 0) {
        uploaded = await uploadFiles(ticket.id)
        if (uploaded.length === 0 && files.length > 0) {
          showError('Falha ao enviar os arquivos. Verifique sua conexão e tente novamente.')
          setSending(false)
          return
        }
      }

      // Insere a mensagem já com os anexos
      const { error } = await supabase.from('ticket_messages').insert({
        ticket_id: ticket.id,
        autor_id: currentUserId,
        autor_nome: currentUserName,
        autor_role: role,
        conteudo: msg.trim() || (uploaded.length > 0 ? '📎 Arquivo(s) anexado(s)' : ''),
        interno: isStaff ? interno : false,
        attachments: uploaded,
      })
      if (error) throw error

      // Se staff respondeu pela 1ª vez → registrar first_response_at e mudar status
      if (isStaff && !t.first_response_at) {
        await supabase.from('tickets').update({
          first_response_at: new Date().toISOString(),
          status: 'em_atendimento',
          atendente_id: currentUserId,
        }).eq('id', ticket.id)
      }
      // Se aluno respondeu → aguardando_aluno vira em_atendimento novamente
      if (!isStaff && t.status === 'aguardando_aluno') {
        await supabase.from('tickets').update({ status: 'em_atendimento' }).eq('id', ticket.id)
      }

      setMsg('')
      previews.forEach(p => { if (p) URL.revokeObjectURL(p) })
      setFiles([])
      setPreviews([])
      setInterno(false)
      qc.invalidateQueries({ queryKey: ['ticket-messages', ticket.id] })
      qc.invalidateQueries({ queryKey: ['ticket', ticket.id] })
      qc.invalidateQueries({ queryKey: ['tickets'] })
    } catch (e: any) {
      showError(e?.message ? `Erro ao enviar mensagem: ${e.message}` : 'Erro ao enviar mensagem. Sua sessão pode ter expirado — recarregue a página e tente de novo.')
    } finally {
      setSending(false)
    }
  }

  // Anexo de mensagem rápida — já está hospedado (bucket próprio, salvo com o atalho), então
  // pula uploadFiles() inteiro e só referencia a URL, igual sendMessage faria pra um arquivo
  // de verdade. Pedido do usuário 14/10 ("cadastrar documentos, como PDF, Imagens").
  async function sendQuickReplyAttachment(reply: { content: string; attachment_url: string; attachment_name: string | null; attachment_mime: string | null }) {
    setSending(true)
    try {
      await withTimeout(supabase.auth.getSession(), 8000, 'A sessão').catch(() => {})
      const role = isStaff ? (user?.role === 'admin' ? 'admin' : 'atendente') : 'aluno'
      const { error } = await supabase.from('ticket_messages').insert({
        ticket_id: ticket.id,
        autor_id: currentUserId,
        autor_nome: currentUserName,
        autor_role: role,
        conteudo: reply.content,
        interno: isStaff ? interno : false,
        attachments: [{ name: reply.attachment_name || 'arquivo', url: reply.attachment_url, type: reply.attachment_mime || 'application/octet-stream', size: 0 }],
      })
      if (error) throw error
      if (isStaff && !t.first_response_at) {
        await supabase.from('tickets').update({
          first_response_at: new Date().toISOString(), status: 'em_atendimento', atendente_id: currentUserId,
        }).eq('id', ticket.id)
      }
      if (!isStaff && t.status === 'aguardando_aluno') {
        await supabase.from('tickets').update({ status: 'em_atendimento' }).eq('id', ticket.id)
      }
      qc.invalidateQueries({ queryKey: ['ticket-messages', ticket.id] })
      qc.invalidateQueries({ queryKey: ['ticket', ticket.id] })
      qc.invalidateQueries({ queryKey: ['tickets'] })
    } catch {
      showError('Erro ao enviar anexo.')
    } finally {
      setSending(false)
    }
  }

  // Padrão de todas as escritas desta tela (changeStatus/changeQueue/assignTo/assumirConversa):
  // achado ao vivo 05/10 — mesmo bug recorrente de [[project_token_refresh_silent_fail]] (token
  // expirado em refresh → UPDATE filtra 0 linhas sem erro nenhum, ou trava "Salvando..." pra
  // sempre). getSession() ANTES renova o token se precisar; withTimeout nunca deixa travar;
  // .select('id') + checar 0 linhas pega o que passaria como falso sucesso.
  const changeStatus = async (status: TicketStatus) => {
    await withTimeout(supabase.auth.getSession(), 8000, 'A sessão').catch(() => {})
    const { data, error } = await withTimeout(
      supabase.from('tickets').update({
        status,
        ...(status === 'resolvido' ? { resolved_at: new Date().toISOString() } : {}),
      }).eq('id', ticket.id).select('id'),
      15000, 'Atualizar o status',
    ).catch((e) => ({ data: null, error: e }))
    if (error || !data?.length) { showError(error?.message ?? 'Não foi possível atualizar (sua sessão pode ter expirado). Recarregue a página e tente de novo.'); return }
    qc.invalidateQueries({ queryKey: ['ticket', ticket.id] })
    qc.invalidateQueries({ queryKey: ['tickets'] })
    showSuccess('Status atualizado.')
  }

  // fila (Secretaria / Tutoria Graduação / Tutoria Pós…) — transferir de fila
  const { data: queues = [] } = useQuery<{ id: number; nome: string }[]>({
    queryKey: ['ticket-queues'],
    queryFn: async () => (await supabase.from('ticket_queues').select('id, nome').eq('ativo', true).order('ordem')).data ?? [],
    enabled: isStaff, staleTime: 5 * 60_000,
  })
  const changeQueue = async (queue_id: string) => {
    await withTimeout(supabase.auth.getSession(), 8000, 'A sessão').catch(() => {})
    // Achado ao vivo 05/10 (print da Izabelly): transferir pra OUTRA fila funcionava, mas o
    // chamado continuava preso na caixa de quem transferiu — porque atendente_id não era
    // limpo, e ticket_visible() libera visão pra quem é o atendente, nem sempre importando a
    // fila. "Transferir pra fila" é entregar pra OUTRA equipe pegar — solta o atendente atual
    // e volta o status pra Aberto. Isso precisa passar pela function staff-tickets (service
    // role): um UPDATE direto que zera atendente_id + muda queue_id NA MESMA chamada faz o
    // RLS normal (tickets_update) rejeitar a PRÓPRIA transferência — a policy reavalia
    // visibilidade em cima da linha NOVA (sem atendente, fila que quem transferiu não é
    // membro) e barra o próprio UPDATE antes dele completar. Continua diferente de
    // "Transferir para o agente" (esse mantém o atendente, de propósito — é entrega direta).
    let res: { data: { queue_nome?: string | null; error?: string } | null; error: any }
    try {
      const { data, error } = await withTimeout(
        supabase.functions.invoke('staff-tickets', { body: { action: 'transfer_queue', ticket_id: ticket.id, queue_id: Number(queue_id) } }),
        15000, 'Mudar a fila',
      )
      res = { data, error }
    } catch (e: any) {
      res = { data: null, error: e }
    }
    const erroMsg = res.error ? await (res.error as any).context?.json?.().then((j: any) => j?.error).catch(() => null) : null
    if (res.error || res.data?.error) { showError(erroMsg ?? res.data?.error ?? res.error?.message ?? 'Não foi possível mudar a fila (sua sessão pode ter expirado). Recarregue a página e tente de novo.'); return }
    qc.invalidateQueries({ queryKey: ['tickets'] })
    if ((res.data as any)?.comercial) showSuccess(`Enviado ao Comercial: lead #${(res.data as any).lead_id} ${(res.data as any).acao ?? 'na Entrada'}. Chamado encerrado.`)
    else showSuccess(`Chamado enviado para a fila ${res.data?.queue_nome ?? queues.find(q => String(q.id) === queue_id)?.nome ?? ''}.`)
    // soltou o atendente (acima) → quem transferiu pode perder a visibilidade deste chamado
    // na mesma hora (RLS), então fecha o painel em vez de deixar uma tela quebrada/travada
    // tentando recarregar um chamado que não é mais dela.
    onClose()
  }

  // Tutor Virtual: aluno pede humano / equipe devolve o chamado pro tutor
  const falarComEquipe = async () => {
    const { error } = await supabase.functions.invoke('tutor-virtual', { body: { action: 'handoff', ticket_id: ticket.id } })
    if (error) { showError('Não foi possível agora. Tente de novo.'); return }
    qc.invalidateQueries({ queryKey: ['ticket', ticket.id] })
    qc.invalidateQueries({ queryKey: ['ticket-messages', ticket.id] })
  }
  // equipe entra na conversa: Tutor sai deste chamado e ele vai pra "Em atendimento" com você
  const assumirConversa = async () => {
    await withTimeout(supabase.auth.getSession(), 8000, 'A sessão').catch(() => {})
    const { data, error } = await withTimeout(
      supabase.from('tickets').update({
        ai_status: 'handed_off', status: 'em_atendimento', ...(t.atendente_id ? {} : { atendente_id: currentUserId }),
      }).eq('id', ticket.id).select('id'),
      15000, 'Assumir a conversa',
    ).catch((e) => ({ data: null, error: e }))
    if (error || !data?.length) { showError(error?.message ?? 'Não foi possível assumir agora (sua sessão pode ter expirado). Recarregue a página e tente de novo.'); return }
    qc.invalidateQueries({ queryKey: ['ticket', ticket.id] })
    qc.invalidateQueries({ queryKey: ['tickets'] })
    showSuccess('Você assumiu a conversa — o Tutor Virtual não responde mais este chamado.')
  }
  const devolverAoTutor = async () => {
    const { error } = await supabase.functions.invoke('tutor-virtual', { body: { action: 'reactivate', ticket_id: ticket.id } })
    if (error) { showError('Não foi possível reativar o Tutor Virtual.'); return }
    qc.invalidateQueries({ queryKey: ['ticket', ticket.id] })
    showSuccess('Tutor Virtual volta a responder a próxima mensagem do aluno.')
  }

  const assignTo = async (atendente_id: string) => {
    await withTimeout(supabase.auth.getSession(), 8000, 'A sessão').catch(() => {})
    const { data, error } = await withTimeout(
      supabase.from('tickets').update({ atendente_id }).eq('id', ticket.id).select('id'),
      15000, 'Atribuir o chamado',
    ).catch((e) => ({ data: null, error: e }))
    if (error || !data?.length) { showError(error?.message ?? 'Não foi possível atribuir (sua sessão pode ter expirado). Recarregue a página e tente de novo.'); return }
    qc.invalidateQueries({ queryKey: ['ticket', ticket.id] })
    qc.invalidateQueries({ queryKey: ['tickets'] })
    showSuccess(`Chamado atribuído a ${atendentes.find((a: any) => a.id === atendente_id)?.full_name ?? 'atendente'}.`)
  }
  // seletor único de transferência: 'q:<fila>' muda a fila, 'a:<perfil>' entrega pra um agente
  // (o agente enxerga o chamado mesmo fora da fila dele — ticket_visible libera por atendente_id)
  const transferTo = (v: string) => { if (v.startsWith('a:')) assignTo(v.slice(2)); else changeQueue(v.slice(2)) }

  const canEvaluate = !isStaff && (t.status === 'resolvido') && !t.avaliado
  // resolvido/fechado: o aluno não escreve mais nesse chamado (2026-11-09, equipe); a equipe segue respondendo
  const chamadoFechado = !isStaff && ['resolvido', 'fechado'].includes(t.status)
  // aluno encerra o próprio chamado: Tutor sai ANTES da mensagem (senão ele responderia a ela),
  // sem e-mail de "resolvido", e a avaliação já abre
  const canClose = !isStaff && !['resolvido', 'fechado'].includes(t.status)
  const encerrarChamado = async () => {
    if (!window.confirm('Encerrar este chamado? Use quando o seu problema já foi resolvido.')) return
    // a mensagem vem ANTES do status: depois de resolvido o aluno não consegue mais escrever
    const { error: mErr } = await supabase.from('ticket_messages').insert({
      ticket_id: ticket.id, autor_id: currentUserId, autor_nome: currentUserName, autor_role: 'aluno', interno: false,
      conteudo: '✅ Encerrei este chamado — meu problema foi resolvido.',
    })
    if (mErr) { showError('Não foi possível encerrar agora. Tente de novo.'); return }
    const { data, error } = await supabase.from('tickets').update({
      status: 'resolvido', resolved_at: new Date().toISOString(), ai_status: 'off', encerrado_pelo_aluno: true,
    }).eq('id', ticket.id).select('id')
    if (error || !data?.length) { showError('Não foi possível encerrar agora. Tente de novo.'); return }
    qc.invalidateQueries({ queryKey: ['ticket', ticket.id] })
    qc.invalidateQueries({ queryKey: ['ticket-messages', ticket.id] })
    qc.invalidateQueries({ queryKey: ['tickets'] })
    showSuccess('Chamado encerrado. Conta pra gente como foi o atendimento?')
    setShowEval(true)
  }

  return (
    <>
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-none w-screen h-[100dvh] rounded-none sm:max-w-[70vw] sm:w-[70vw] sm:h-[95vh] sm:rounded-lg flex flex-col p-0 bg-[var(--bg-card)] border-[var(--border)]">
        {/* Header */}
        <DialogHeader className="px-6 pt-5 pb-4 border-b border-[var(--border)] shrink-0">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="text-xs font-mono text-[var(--primary)] bg-[var(--primary)]/10 px-2 py-0.5 rounded">
                  {t.protocolo}
                </span>
                <span className={`text-xs px-2 py-0.5 rounded border ${STATUS_COLORS[t.status]}`}>
                  {STATUS_LABELS[t.status]}
                </span>
              </div>
              <DialogTitle className="text-base font-semibold text-[var(--text-main)] leading-tight">
                {t.titulo}
              </DialogTitle>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Aberto por <strong>{t.aluno_nome}</strong> · {format(new Date(t.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                {(t.curso || (t as any).curso_nome) && <> · <span className="text-[var(--primary)]/80">{(t as any).curso_nome ?? t.curso?.name}</span></>}
                {(t as any).nivel && <> · {(t as any).nivel === 'pos' ? 'Pós-graduação' : 'Graduação'}</>}
                {isStaff && (t as any).encerrado_pelo_aluno && <> · <span className="text-green-500">✅ encerrado pelo próprio aluno</span></>}
                {isStaff && (t as any).ai_status === 'active' && (
                  <> · <span className="text-purple-400">🤖 Tutor Virtual atendendo</span>
                  {' '}<button onClick={assumirConversa} className="ml-1 px-2 py-0.5 rounded-md bg-primary text-white text-[11px] font-semibold hover:opacity-90">Assumir conversa</button></>
                )}
                {isStaff && ['handed_off', 'off'].includes((t as any).ai_status) && (
                  <> · <button onClick={devolverAoTutor} className="text-purple-400 hover:underline">devolver ao Tutor Virtual</button></>
                )}
              </p>
            </div>

            {/* Staff controls */}
            {isStaff && (
              <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                <Button type="button" variant="default" size="sm" className="h-8 text-xs gap-1.5 font-semibold shadow-sm"
                  onClick={() => setShowAlunoPainel(true)} title="Ver Financeiro/Notas do aluno">
                  <GraduationCap className="w-3.5 h-3.5" /> Painel do Aluno
                </Button>
                <Combobox
                  value={(t as any).queue_id ? `q:${(t as any).queue_id}` : ''}
                  onValueChange={transferTo}
                  placeholder="Fila"
                  searchPlaceholder="Buscar fila ou agente…"
                  className="w-44"
                  title="Fila do chamado — abra pra transferir pra outra fila ou pra um agente"
                  groups={[
                    { heading: 'Transferir para a fila', options: queues.map((q) => ({ value: `q:${q.id}`, label: q.nome })) },
                    { heading: 'Transferir para o agente', options: atendentesOrdenados.map((a: any) => ({ value: `a:${a.id}`, label: a.full_name })) },
                  ]}
                />
                <Select value={t.status} onValueChange={(v) => changeStatus(v as TicketStatus)}>
                  <SelectTrigger className="h-8 text-xs w-40 bg-[var(--bg-main)] border-[var(--border)]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.entries(STATUS_LABELS) as [TicketStatus, string][])
                      // 'fechado' só nasce da avaliação do aluno — a equipe não escolhe (só aparece se já estiver assim)
                      .filter(([k]) => k !== 'fechado' || t.status === 'fechado')
                      .map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v}</SelectItem>
                      ))}
                  </SelectContent>
                </Select>

                <Combobox
                  value={t.atendente_id ?? ''}
                  onValueChange={assignTo}
                  placeholder="Atribuir"
                  searchPlaceholder="Buscar agente…"
                  className="w-36"
                  title="Agente responsável"
                  groups={[{ options: atendentesOrdenados.map((a: any) => ({ value: a.id, label: a.full_name })) }]}
                />
              </div>
            )}
          </div>
        </DialogHeader>

        {/* Abas (só equipe) — "Conversa" é o chamado atual, "Histórico do Aluno" lista todos
            os chamados dele (qualquer um, não só este), pra ver se um assunto já se repetiu
            antes de responder de novo. */}
        {isStaff && t.aluno_id && (
          <div className="flex items-center gap-1 px-6 pt-3 shrink-0 border-b border-[var(--border)]">
            {([['conversa', 'Conversa'], ['historico', 'Histórico do Aluno']] as const).map(([k, label]) => (
              <button key={k} onClick={() => setActiveTab(k)}
                className={`px-3 py-2 text-xs font-semibold border-b-2 -mb-px transition-colors ${activeTab === k
                  ? 'border-[var(--primary)] text-[var(--primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'}`}>
                {label}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'historico' && isStaff && t.aluno_id ? (
          <div className="flex-1 overflow-y-auto p-6">
            <TicketAlunoHistory alunoId={t.aluno_id} currentTicketId={t.id} onOpenTicket={setNestedTicket} />
          </div>
        ) : (
        <>
        {/* Corpo: coluna do chamado + painel do aluno lado a lado (não é overlay — pedido do
            usuário 03/10, antes um drawer por cima fechava o chamado ao clicar nas abas, porque
            o Dialog do Radix tratava o portal separado como clique "fora" do modal). */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Aluno: encerrar o próprio chamado */}
        {canClose && (
          <div className="mx-6 mt-3 shrink-0 flex justify-end">
            <button onClick={encerrarChamado}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-green-500 hover:border-green-500/50 transition-colors">
              <CheckCircle2 className="w-3.5 h-3.5" /> Meu problema foi resolvido — encerrar chamado
            </button>
          </div>
        )}

        {/* Avaliação pendente */}
        {canEvaluate && !showEval && (
          <div className="mx-6 mt-4 shrink-0 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-400" />
              <p className="text-sm text-amber-300">Seu atendimento foi marcado como resolvido. Avalie para fechar o ticket.</p>
            </div>
            <Button size="sm" className="shrink-0 bg-amber-500 hover:bg-amber-600 text-white" onClick={() => setShowEval(true)}>
              Avaliar <ChevronRight className="w-3 h-3 ml-1" />
            </Button>
          </div>
        )}

        {/* Formulário de avaliação */}
        {showEval && (
          <div className="mx-6 mt-4 shrink-0 bg-[var(--bg-main)] border border-[var(--border)] rounded-lg p-4 overflow-y-auto max-h-[55vh]">
            <h3 className="font-semibold text-[var(--text-main)] mb-4 flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-400" /> Avaliação do Atendimento
            </h3>
            <EvaluationForm ticket={t} onDone={() => { setShowEval(false); onClose() }} alunoId={alunoId} />
          </div>
        )}

        {/* Messages */}
        {!showEval && (
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
            {isStaff && (t as any).lead_id && <WhatsappHistory leadId={(t as any).lead_id} />}
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-[var(--text-muted)]" />
              </div>
            ) : messages.length === 0 ? (
              <div className="text-center py-8 text-[var(--text-muted)]">
                <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="text-sm">Nenhuma mensagem ainda.</p>
              </div>
            ) : (
              messages.map(m => {
                // Lado da bolha = QUEM FALA (aluno sempre à esquerda, qualquer agente — humano
                // ou Tutor Virtual — sempre à direita), não "sou eu que estou logado agora".
                // Achado ao vivo 05/10: quem reabria um chamado que outro colega já tinha
                // respondido via essa tela via TODAS as mensagens à esquerda, sem alternar,
                // porque antes só a PRÓPRIA mensagem de quem estava logado ia pra direita.
                const isMine = m.autor_role !== 'aluno'
                const isInterno = m.interno
                const isDeleted = !!m.deleted_at

                return (
                  <div key={m.id} className={`flex gap-3 group ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold
                      ${m.autor_role === 'aluno'
                        ? 'bg-[var(--primary)]/20 text-[var(--primary)]'
                        : m.autor_role === 'tutor_virtual' ? 'bg-purple-500/20 text-purple-400' : 'bg-green-500/20 text-green-400'
                      }`}>
                      {m.autor_role === 'tutor_virtual' ? '🤖' : m.autor_nome.charAt(0).toUpperCase()}
                    </div>
                    <div className={`max-w-[70%] ${isMine ? 'items-end' : 'items-start'} flex flex-col gap-1`}>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[var(--text-muted)] font-medium">{m.autor_nome}</span>
                        {isInterno && !isDeleted && (
                          <span className="flex items-center gap-1 text-xs text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded">
                            <Lock className="w-2.5 h-2.5" /> Interno
                          </span>
                        )}
                        <span className="text-xs text-[var(--text-muted)]">
                          {formatDistanceToNow(new Date(m.created_at), { addSuffix: true, locale: ptBR })}
                        </span>
                        {!isDeleted && canDeleteMessage(m) && (
                          <button
                            onClick={() => deleteMessage(m.id)}
                            title="Apagar mensagem"
                            className="opacity-0 group-hover:opacity-100 transition-opacity text-[var(--text-muted)] hover:text-red-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      {isDeleted ? (
                        <div className="px-4 py-2.5 rounded-2xl text-sm italic text-[var(--text-muted)] bg-[var(--bg-main)] border border-dashed border-[var(--border)]">
                          Mensagem apagada
                        </div>
                      ) : (
                      <div className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words
                        ${isInterno
                          ? 'bg-amber-500/10 border border-amber-500/20 text-amber-200'
                          : m.autor_role === 'tutor_virtual'
                            ? 'bg-purple-500/10 border border-purple-500/25 text-[var(--text-main)] rounded-tr-sm'
                            : isMine
                              ? 'bg-[var(--primary)] text-white rounded-tr-sm'
                              : 'bg-[var(--bg-main)] border border-[var(--border)] text-[var(--text-main)] rounded-tl-sm'
                        }`}>
                        {isInterno && /^\s*📱 Transferido do WhatsApp/.test(m.conteudo) ? <ConversaTransferida texto={m.conteudo} /> : linkify(m.conteudo)}
                        {/* Anexos */}
                        {Array.isArray((m as any).attachments) && (m as any).attachments.length > 0 && (
                          <div className="mt-2 space-y-1.5">
                            {(m as any).attachments.map((a: any, i: number) => {
                              const isImage = a.type?.startsWith('image/')
                              const isAudio = a.type?.startsWith('audio/')
                              if (isAudio) return (
                                <div key={i} className="mt-1">
                                  <audio
                                    controls
                                    src={a.url}
                                    className="w-full max-w-xs h-10"
                                    style={{ filter: 'invert(0)', accentColor: '#C9A84C' }}
                                  />
                                </div>
                              )
                              if (isImage) return (
                                <a key={i} href={a.url} target="_blank" rel="noopener noreferrer" className="block">
                                  <img src={a.url} alt={a.name} className="max-w-xs rounded-lg border border-white/20 mt-1" />
                                  <span className="text-xs opacity-70 mt-0.5 block">{a.name}</span>
                                </a>
                              )
                              return (
                                <a key={i} href={a.url} target="_blank" rel="noopener noreferrer"
                                  className="flex items-center gap-2 px-3 py-2 rounded-lg bg-black/20 hover:bg-black/30 transition-colors">
                                  <FileText className="w-4 h-4 shrink-0" />
                                  <span className="text-xs truncate flex-1">{a.name}</span>
                                  <Download className="w-3 h-3 shrink-0 opacity-60" />
                                </a>
                              )
                            })}
                          </div>
                        )}
                      </div>
                      )}
                    </div>
                  </div>
                )
              })
            )}
            {/* Tutor Virtual: respondendo / falar com a equipe */}
            {(t as any).ai_status === 'active' && messages.length > 0 && (() => {
              const last = messages[messages.length - 1]
              const pensando = last.autor_role === 'aluno' && Date.now() - new Date(last.created_at).getTime() < 90_000
              const tutorFalou = messages.some(m => m.autor_role === 'tutor_virtual')
              return (
                <div className="flex flex-col items-start gap-2 pl-11">
                  {pensando && (
                    <span className="text-xs text-purple-400 flex items-center gap-1.5">
                      <Loader2 className="w-3 h-3 animate-spin" /> Tutor Virtual está respondendo…
                    </span>
                  )}
                  {!isStaff && tutorFalou && !pensando && (
                    <button onClick={falarComEquipe} className="text-xs px-3 py-1.5 rounded-full border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--primary)]">
                      🙋 Prefiro falar com a equipe
                    </button>
                  )}
                </div>
              )
            })()}
            <div ref={bottomRef} />
          </div>
        )}

        {/* Input */}
        {!showEval && t.status !== 'fechado' && (
          <div className="px-6 pb-5 pt-3 border-t border-[var(--border)] shrink-0">
            {isStaff && (
              <div className="flex items-center gap-2 mb-2">
                <button
                  onClick={() => setInterno(false)}
                  className={`flex items-center gap-1 text-xs px-2 py-1 rounded transition-all ${
                    !interno ? 'bg-[var(--primary)] text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  <MessageSquare className="w-3 h-3" /> Resposta
                </button>
                <button
                  onClick={() => setInterno(true)}
                  className={`flex items-center gap-1 text-xs px-2 py-1 rounded transition-all ${
                    interno ? 'bg-amber-500 text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  <Lock className="w-3 h-3" /> Nota Interna
                </button>
              </div>
            )}
            {/* Preview de arquivos selecionados */}
            {files.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2">
                {files.map((f, i) => (
                  <div key={i} className="relative group">
                    {previews[i] ? (
                      // Preview de imagem
                      <div className="relative w-16 h-16 rounded-lg overflow-hidden border border-[var(--border)]">
                        <img src={previews[i]} alt={f.name} className="w-full h-full object-cover" />
                        <button
                          onClick={() => removeFile(i)}
                          className="absolute top-0.5 right-0.5 w-4 h-4 bg-black/70 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <XCircle className="w-3 h-3 text-white" />
                        </button>
                      </div>
                    ) : (
                      // Preview de arquivo não-imagem
                      <div className="flex items-center gap-1.5 bg-[var(--bg-main)] border border-[var(--border)] rounded-lg px-2 py-1 text-xs text-[var(--text-main)]">
                        <FileText className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                        <span className="max-w-28 truncate">{f.name}</span>
                        <span className="text-[var(--text-muted)] shrink-0">({(f.size / 1024).toFixed(0)}KB)</span>
                        <button onClick={() => removeFile(i)} className="text-[var(--text-muted)] hover:text-red-400 transition-colors ml-0.5 shrink-0">
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {/* Progresso de upload */}
            {uploadProgress && (
              <div className="flex items-center gap-2 mb-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>{uploadProgress}</span>
              </div>
            )}

            {/* Gravando áudio */}
            {recording && (
              <div className="flex items-center gap-3 mb-2 px-3 py-2 bg-red-500/10 border border-red-500/30 rounded-lg">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />
                <span className="text-sm text-red-400 font-medium flex-1">
                  Gravando... {Math.floor(recordingSeconds / 60).toString().padStart(2, '0')}:{(recordingSeconds % 60).toString().padStart(2, '0')}
                </span>
                <button
                  onClick={cancelRecording}
                  className="text-xs text-[var(--text-muted)] hover:text-red-400 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={stopRecording}
                  className="flex items-center gap-1.5 text-xs bg-red-500 hover:bg-red-600 text-white px-3 py-1.5 rounded-lg transition-colors font-medium"
                >
                  <MicOff className="w-3 h-3" /> Enviar
                </button>
              </div>
            )}

            {/* Consultar a Base (só equipe): resposta pronta pra inserir no chamado */}
            {isStaff && kbOpen && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-3 mb-2 max-h-80 overflow-y-auto">
                <KbAskPanel
                  publico="alunos"
                  contexto={{ nome: t.aluno_nome, curso: t.curso?.name ?? null }}
                  conversa={messages.filter(m => !m.interno && m.conteudo).slice(-12)
                    .map(m => ({ de: m.autor_role === 'aluno' ? 'cliente' as const : 'atendente' as const, texto: m.conteudo }))}
                  onInsert={(txt) => { setMsg(prev => prev.trim() ? `${prev.trimEnd()}\n${txt}` : txt); setKbOpen(false) }}
                />
              </div>
            )}
            {chamadoFechado && (
              <p className="text-sm text-[var(--text-muted)] text-center py-2">
                Este chamado já foi resolvido e não aceita novas mensagens. Para continuar, abra um novo chamado pelo Portal.
              </p>
            )}
            {!recording && !chamadoFechado && (
              <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
                <div className="relative flex-1 min-w-0">
                <QuickReplySlash value={msg} onChange={setMsg} textareaRef={msgTextareaRef}
                  onAttachment={(reply) => sendQuickReplyAttachment({ content: reply.content, attachment_url: reply.attachment_url!, attachment_name: reply.attachment_name ?? null, attachment_mime: reply.attachment_mime ?? null })} />
                <Textarea
                  ref={msgTextareaRef}
                  value={msg}
                  onChange={e => setMsg(e.target.value)}
                  placeholder={interno ? 'Nota interna (não visível ao aluno)...' : 'Digite sua mensagem... (/ mensagens rápidas)'}
                  className={`resize-none w-full min-h-[56px] text-base sm:text-sm bg-[var(--bg-main)] border-[var(--border)] text-[var(--text-main)] ${
                    interno ? 'border-amber-500/50' : ''
                  }`}
                  rows={2}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() }
                  }}
                />
                </div>
                {/* botões na horizontal em vez de empilhados — em coluna (5 ícones) eram bem
                    mais altos que a caixa de texto e sobrava um vão vazio do lado (13/10) */}
                <div className="flex gap-1.5 items-center justify-end sm:items-end">
                  {isStaff && (
                    <QuickRepliesMenu triggerClassName="h-10 w-10 flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-main)] text-[var(--text-muted)] hover:text-[var(--primary)] hover:border-[var(--primary)] transition-colors"
                      onPick={(reply) => reply.attachment_url
                        ? sendQuickReplyAttachment({ content: reply.content, attachment_url: reply.attachment_url, attachment_name: reply.attachment_name ?? null, attachment_mime: reply.attachment_mime ?? null })
                        : setMsg(prev => (prev && !prev.endsWith(' ') ? prev + ' ' : prev) + reply.content)} />
                  )}
                  {isStaff && (
                    <button type="button" onClick={() => setKbOpen(o => !o)} title="Consultar a Base de Conhecimento"
                      className={`h-10 w-10 flex items-center justify-center rounded-lg border transition-colors ${kbOpen ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-[var(--border)] bg-[var(--bg-main)] text-[var(--text-muted)] hover:text-[var(--primary)] hover:border-[var(--primary)]'}`}>
                      <BookOpen className="w-4 h-4" />
                    </button>
                  )}
                  {/* Botão de anexo */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-10 w-10 flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-main)] text-[var(--text-muted)] hover:text-[var(--primary)] hover:border-[var(--primary)] transition-colors"
                    title="Anexar arquivo (máx. 10MB)"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={startRecording}
                    disabled={sending}
                    className="h-10 w-10 flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-main)] text-[var(--text-muted)] hover:text-red-400 hover:border-red-400 transition-colors disabled:opacity-40"
                    title="Gravar mensagem de voz"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                  <Button
                    onClick={sendMessage}
                    disabled={sending || (!msg.trim() && files.length === 0)}
                    className="btn-primary h-10 w-10 p-0"
                  >
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </Button>
                </div>
              </div>
            )}
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {recording ? 'Clique em "Enviar" para finalizar a gravação' : 'Enter para enviar · Shift+Enter para nova linha · máx. 10MB por arquivo'}
            </p>
          </div>
        )}

        {t.status === 'fechado' && !showEval && (
          <div className="px-6 pb-5 pt-3 border-t border-[var(--border)] shrink-0">
            <div className="flex items-center gap-2 text-sm text-[var(--text-muted)] bg-[var(--bg-main)] rounded-lg p-3">
              <CheckCircle2 className="w-4 h-4 text-green-400" />
              Ticket fechado {t.avaliado ? '· Avaliação recebida' : ''}
            </div>
          </div>
        )}
        </div>
        {showAlunoPainel && (
          <AlunoPainelDrawer alunoId={t.aluno_id} alunoNome={t.aluno_nome} canSeeFinanceiro={canSeeFinanceiro}
            onClose={() => setShowAlunoPainel(false)} />
        )}
        </div>
        </>
        )}
      </DialogContent>
    </Dialog>
    {nestedTicket && (
      <TicketDetail ticket={nestedTicket} onClose={() => setNestedTicket(null)} alunoId={alunoId} alunoNome={alunoNome} />
    )}
    </>
  )
}

// ── Conversa do WhatsApp que originou o chamado (transferência Comercial → Secretaria) ──
// Só pra equipe. Lê widechat_messages do lead (WideChat e VivaConnect), recolhida por padrão.
// ── Histórico do aluno: todos os chamados dele, qualquer assunto/status ─────────────────
// Pedido do usuário 09/10 ("como vejo o histórico de atendimento dessa aluna?") — viu o
// mesmo assunto se repetir (cancelamento "resolvido" que na prática não foi) e não tinha
// como checar rápido se já tinha chamado anterior sobre aquilo, quem atendeu, quanto levou.
function TicketAlunoHistory({ alunoId, currentTicketId, onOpenTicket }: { alunoId: string; currentTicketId: number; onOpenTicket: (t: Ticket) => void }) {
  const { data: tickets = [], isLoading } = useQuery<Ticket[]>({
    queryKey: ['ticket-aluno-historico', alunoId],
    queryFn: async () => {
      const { data, error } = await supabase.from('tickets')
        .select('*, atendente:profiles!tickets_atendente_id_fkey(full_name), curso:courses(name)')
        .eq('aluno_id', alunoId)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data ?? []
    },
  })

  const fmtDur = (start: string, end: string | null) => {
    if (!end) return '—'
    const min = Math.max(0, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000))
    if (min < 60) return `${min}min`
    const h = Math.floor(min / 60)
    if (h < 24) return `${h}h${min % 60 ? ` ${min % 60}min` : ''}`
    const d = Math.floor(h / 24)
    return `${d}d ${h % 24}h`
  }

  if (isLoading) return <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-[var(--text-muted)]" /></div>
  if (!tickets.length) return <p className="text-sm text-[var(--text-muted)] text-center py-8">Nenhum chamado anterior deste aluno.</p>

  return (
    <div className="space-y-2 max-w-3xl">
      <p className="text-xs text-[var(--text-muted)] mb-3">{tickets.length} chamado(s) no total — clique pra abrir outro.</p>
      {tickets.map(tk => {
        const isCurrent = tk.id === currentTicketId
        const quemAtendeu = (tk as any).atendente?.full_name ?? (tk.ai_resolved ? 'Tutor Virtual (IA)' : '—')
        return (
          <button key={tk.id} type="button" disabled={isCurrent} onClick={() => onOpenTicket(tk)}
            className={`w-full text-left rounded-lg border p-3 transition-colors ${isCurrent
              ? 'border-[var(--primary)] bg-[var(--primary)]/5 cursor-default'
              : 'border-[var(--border)] bg-[var(--bg-main)] hover:border-[var(--primary)]/50 cursor-pointer'}`}>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="text-[11px] font-mono text-[var(--primary)]">{tk.protocolo}</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded border ${STATUS_COLORS[tk.status]}`}>{STATUS_LABELS[tk.status]}</span>
              {isCurrent && <span className="text-[10px] font-semibold text-[var(--primary)]">chamado atual</span>}
              {tk.ai_resolved && (
                <span className="ml-auto flex items-center gap-1 text-[10px] font-semibold text-violet-500">
                  <Bot className="w-3 h-3" /> resolvido pela IA
                </span>
              )}
            </div>
            <p className="text-sm font-medium text-[var(--text-main)]">{tk.titulo}</p>
            <div className="flex items-center gap-3 mt-1.5 text-[11px] text-[var(--text-muted)] flex-wrap">
              <span className="flex items-center gap-1"><UserCircle2 className="w-3 h-3" /> {quemAtendeu}</span>
              <span>{format(new Date(tk.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}</span>
              <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {fmtDur(tk.created_at, tk.resolved_at)}</span>
            </div>
          </button>
        )
      })}
    </div>
  )
}

function WhatsappHistory({ leadId }: { leadId: number }) {
  const [open, setOpen] = useState(false)
  const { data: msgs = [] } = useQuery<any[]>({
    queryKey: ['ticket-whatsapp-history', leadId],
    queryFn: async () => {
      const { data } = await supabase.from('widechat_messages')
        .select('id, origin, sender_name, message, type, media_url, created_at')
        .eq('lead_id', leadId).order('created_at', { ascending: true }).limit(300)
      return data ?? []
    },
  })
  if (!msgs.length) return null
  const fmt = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  return (
    <div className="rounded-xl border border-green-500/30 bg-green-500/5">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-semibold text-green-600 dark:text-green-400">
        <span>📱 Conversa do WhatsApp antes da transferência ({msgs.length} mensagens)</span>
        <span>{open ? 'recolher ▲' : 'ver ▼'}</span>
      </button>
      {open && (
        <div className="px-4 pb-3 space-y-2 max-h-80 overflow-y-auto">
          {msgs.map(m => {
            const cliente = m.origin === 'channel'
            return (
              <div key={m.id} className={`flex flex-col ${cliente ? 'items-start' : 'items-end'}`}>
                <div className={`max-w-[85%] rounded-lg px-3 py-1.5 text-xs whitespace-pre-wrap ${cliente ? 'bg-[var(--bg-main)] text-[var(--text-main)]' : m.origin === 'auto' ? 'bg-slate-500/15 text-[var(--text-muted)]' : 'bg-green-600/20 text-[var(--text-main)]'}`}>
                  {m.message || (m.media_url ? <a href={m.media_url} target="_blank" rel="noopener noreferrer" className="underline">[{m.type}] abrir anexo</a> : `[${m.type}]`)}
                </div>
                <span className="text-[10px] text-[var(--text-muted)] mt-0.5">{cliente ? 'Aluno' : m.origin === 'auto' ? 'Bot/IA' : (m.sender_name || 'Atendente')} · {fmt(m.created_at)}</span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// URLs clicáveis no texto (ex.: link de pagamento que o Tutor Virtual manda)
function linkify(text: string) {
  const parts = String(text ?? '').split(/(https?:\/\/[^\s)]+)/g)
  return parts.map((p, i) => /^https?:\/\//.test(p)
    ? <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="underline break-all">{p}</a>
    : <span key={i}>{p}</span>)
}
