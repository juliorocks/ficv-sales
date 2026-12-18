import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, Copy, Gift, Loader2, MessageCircle, Send, Share2 } from 'lucide-react'
import { showError, showSuccess } from '../../utils/toast'
import { CURSOS_INDIQUE, indiqueCall, linkIndicacao, textoCompartilhar } from './indiqueApi'

type Ind = { id: number; nome: string; curso: string | null; criado_em: string; origem: string; status: 'indicado' | 'matriculado' | 'pago' | 'cancelada'; aplicado: boolean; matriculado_em?: string | null; pago_em?: string | null }
type Painel = {
  elegivel: boolean; aberta: boolean; codigo?: string; curso?: string | null; inicio?: string; fim?: string
  valor?: number; limite?: number; confirmadas?: number; desconto?: number; indicacoes?: Ind[]
}

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dt = (d?: string) => (d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('pt-BR') : '')
const ROTULO: Record<Ind['status'], { t: string; c: string }> = {
  indicado: { t: 'Indicado', c: 'bg-slate-500/15 text-slate-500' },
  matriculado: { t: 'Matriculado · aguardando pagamento', c: 'bg-amber-500/15 text-amber-600' },
  pago: { t: 'Pagou · desconto garantido', c: 'bg-emerald-500/15 text-emerald-600' },
  cancelada: { t: 'Cancelada', c: 'bg-red-500/15 text-red-500' },
}
const mascara = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 11); return d.length <= 10 ? d.replace(/(\d{2})(\d{0,4})(\d{0,4})/, (_, a, b, c) => (b ? `(${a}) ${b}${c ? '-' + c : ''}` : a)) : d.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3') }

export function IndiqueGanhe() {
  const qc = useQueryClient()
  const q = useQuery<Painel>({ queryKey: ['indique-painel'], queryFn: () => indiqueCall<Painel>('painel'), staleTime: 60_000, retry: 0 })
  const [f, setF] = useState({ nome: '', telefone: '', email: '', curso: '', avisou: '' })
  const [busy, setBusy] = useState(false)

  if (q.isLoading) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-[var(--text-muted)]" /></div>
  if (q.error || !q.data) return <div className="glass-card p-6 text-sm text-center text-[var(--text-main)]">{(q.error as Error)?.message ?? 'Não foi possível carregar.'}</div>
  const d = q.data
  if (!d.elegivel) return (
    <div className="glass-card p-6 text-center space-y-2">
      <Gift className="w-8 h-8 mx-auto text-[var(--text-muted)]" />
      <p className="text-sm font-semibold text-[var(--text-main)]">Indique e Ganhe é para alunos de graduação.</p>
      <p className="text-xs text-[var(--text-muted)]">Não encontramos uma matrícula de graduação vigente no seu cadastro. Em caso de dúvida, abra um atendimento com a Secretaria.</p>
    </div>
  )

  const link = linkIndicacao(d.codigo!)
  const texto = textoCompartilhar(null, link)
  const copiar = async () => { try { await navigator.clipboard.writeText(link); showSuccess('Link copiado!') } catch { showError('Não foi possível copiar.') } }
  const compartilhar = async () => {
    if (navigator.share) { try { await navigator.share({ title: 'Indique e Ganhe FICV', text: texto }) } catch { /* cancelou */ } } else window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank')
  }

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!f.avisou) { showError('Diga se você já falou com seu amigo sobre isso.'); return }
    setBusy(true)
    try {
      await indiqueCall('indicar', { nome: f.nome, telefone: f.telefone, email: f.email || undefined, curso: f.curso || undefined, avisou: f.avisou === 'sim' })
      showSuccess('Indicação enviada! Nossa equipe vai entrar em contato com seu amigo.')
      setF({ nome: '', telefone: '', email: '', curso: '', avisou: '' })
      qc.invalidateQueries({ queryKey: ['indique-painel'] })
    } catch (err) { showError((err as Error).message) } finally { setBusy(false) }
  }
  const campo = 'w-full rounded-lg border border-[var(--border)] bg-[var(--bg-input,transparent)] px-3 py-2.5 text-sm text-[var(--text-main)]'
  const lista = d.indicacoes ?? []

  return (
    <div className="space-y-4">
      <div className="rounded-2xl p-5 text-white" style={{ background: 'linear-gradient(135deg,#18224f,#0d1431)' }}>
        <p className="text-lg font-extrabold text-[#E9B64A] flex items-center gap-2"><Gift className="w-5 h-5" /> Indique e Ganhe</p>
        <p className="text-sm mt-1 text-white/85">A cada matrícula confirmada de um indicado, você ganha <b className="text-[#E9B64A]">{brl(d.valor!)}</b> de desconto na sua próxima mensalidade, em até <b>{d.limite} indicações</b> ({brl(d.valor! * d.limite!)}).</p>
        <p className="text-xs mt-2 text-white/60">Campanha de {dt(d.inicio)} a {dt(d.fim)}. Vale para os cursos de graduação, presencial e EAD. O desconto vale quando a matrícula do indicado é concluída com o pagamento confirmado, e entra na parcela seguinte.</p>
        {!d.aberta && <p className="mt-3 rounded-lg bg-amber-400/20 px-3 py-2 text-xs text-amber-100">A campanha não está aberta no momento.</p>}
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        {[['Indicações', lista.length], ['Confirmadas', `${d.confirmadas}/${d.limite}`], ['Seu desconto', brl(d.desconto!)]].map(([t, v]) => (
          <div key={String(t)} className="glass-card p-3"><p className="text-[11px] text-[var(--text-muted)]">{t}</p><p className="text-base sm:text-xl font-bold text-[var(--text-main)] mt-0.5">{v}</p></div>
        ))}
      </div>

      <div className="glass-card p-4 space-y-3">
        <p className="text-sm font-semibold text-[var(--text-main)]">Seu link de indicação</p>
        <p className="text-xs text-[var(--text-muted)]">Envie para quem você quer indicar: a própria pessoa preenche os dados e já fica ligada a você.</p>
        <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2"><span className="flex-1 truncate text-xs text-[var(--text-main)]">{link}</span></div>
        <div className="flex flex-wrap gap-2">
          <button onClick={copiar} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--text-main)]"><Copy className="w-3.5 h-3.5" /> Copiar link</button>
          <a href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white"><MessageCircle className="w-3.5 h-3.5" /> Enviar por WhatsApp</a>
          <button onClick={compartilhar} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--text-main)]"><Share2 className="w-3.5 h-3.5" /> Compartilhar</button>
        </div>
      </div>

      <form onSubmit={enviar} className="glass-card p-4 space-y-3">
        <p className="text-sm font-semibold text-[var(--text-main)]">Indicar agora pelo formulário</p>
        <input required className={campo} placeholder="Nome completo do indicado" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        <input required inputMode="tel" className={campo} placeholder="WhatsApp do indicado, com DDD" value={f.telefone} onChange={(e) => setF({ ...f, telefone: mascara(e.target.value) })} />
        <input type="email" className={campo} placeholder="E-mail do indicado (se souber)" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <select className={campo} value={f.curso} onChange={(e) => setF({ ...f, curso: e.target.value })}>
          <option value="">Curso pretendido pelo indicado (opcional)</option>
          {CURSOS_INDIQUE.map((c) => <option key={c}>{c}</option>)}
        </select>
        <div className="space-y-1.5">
          <p className="text-xs text-[var(--text-muted)]">Você já falou com seu amigo sobre isso?</p>
          {[['sim', 'Sim, ele já está ciente'], ['nao', 'Ainda não, vou avisar']].map(([v, t]) => (
            <label key={v} className="flex items-center gap-2 text-sm text-[var(--text-main)]"><input type="radio" name="avisou" checked={f.avisou === v} onChange={() => setF({ ...f, avisou: v })} /> {t}</label>
          ))}
        </div>
        <button disabled={busy || !d.aberta} className="inline-flex items-center gap-2 rounded-lg bg-[#0d1431] px-4 py-2.5 text-sm font-semibold text-[#E9B64A] disabled:opacity-50">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Enviar indicação
        </button>
      </form>

      <div className="glass-card p-4">
        <p className="text-sm font-semibold text-[var(--text-main)] mb-2">Minhas indicações</p>
        {!lista.length ? <p className="text-xs text-[var(--text-muted)]">Você ainda não indicou ninguém.</p> : (
          <ul className="divide-y divide-[var(--border)]">
            {lista.map((i) => (
              <li key={i.id} className="py-2.5 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[var(--text-main)] truncate">{i.nome}</p>
                  <p className="text-xs text-[var(--text-muted)]">{[i.curso, `indicado em ${dt(i.criado_em)}`, i.origem === 'link' ? 'pelo seu link' : null, i.matriculado_em ? `matrícula em ${dt(i.matriculado_em)}` : null, i.pago_em ? `pagou em ${dt(i.pago_em)}` : null].filter(Boolean).join(' · ')}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${ROTULO[i.status].c}`}>{i.status === 'pago' && i.aplicado ? 'Desconto aplicado' : ROTULO[i.status].t}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 flex items-start gap-2 text-[11px] text-[var(--text-muted)]"><AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" /> O status é atualizado sozinho, a partir da matrícula e do pagamento do seu indicado no sistema da FICV (confere a cada hora).</p>
      </div>
      {d.confirmadas! >= d.limite! && <p className="flex items-center gap-2 text-xs text-emerald-600"><CheckCircle2 className="w-4 h-4" /> Você atingiu o limite de {d.limite} indicações com desconto. Pode indicar mais pessoas, mas o desconto máximo já foi garantido.</p>}
    </div>
  )
}
