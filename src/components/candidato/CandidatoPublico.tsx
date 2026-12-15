import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Clock, FileText, Loader2, Maximize2, PenLine, XCircle } from 'lucide-react'

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/candidato-api`
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string
const SESSAO = (globalThis.crypto?.randomUUID?.() ?? String(Math.random()).slice(2) + Date.now()) // nova a cada carga da página: recarregar anula a prova

const HEADERS = { 'Content-Type': 'application/json', apikey: ANON, Authorization: `Bearer ${ANON}` }
async function chamar(body: Record<string, unknown>): Promise<any> {
  const r = await fetch(FN_URL, { method: 'POST', headers: HEADERS, body: JSON.stringify(body) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error ?? 'Não foi possível concluir agora. Tente de novo.')
  return d
}

const CAMPO = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500'
const BTN = 'inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold disabled:opacity-50 transition-colors'
const BTN_OURO = `${BTN} text-[#0d1431]`
const maskCpf = (v: string) => v.replace(/\D/g, '').slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2')
const maskTel = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 11); return d.length > 10 ? d.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3') : d.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3').replace(/-$/, '') }
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

function Moldura({ children, titulo }: { children: React.ReactNode; titulo?: string }) {
  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 [color-scheme:light]">
      <header style={{ background: '#0d1431' }}>
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center justify-between">
          <img src="/ficv-logo-dourado.png" alt="Faculdade Internacional Cidade Viva" width={126} height={54} className="h-11 w-auto" />
          <span className="text-xs sm:text-sm" style={{ color: '#e9b64a' }}>Processo seletivo</span>
        </div>
        {titulo && <div className="max-w-2xl mx-auto px-4 pb-5"><h1 className="text-xl sm:text-2xl font-bold text-white">{titulo}</h1></div>}
        <div style={{ height: 3, background: '#e9b64a' }} />
      </header>
      <div className="max-w-2xl mx-auto px-4 py-6 sm:py-10 space-y-5">{children}</div>
      <footer className="max-w-2xl mx-auto px-4 pb-10 text-center text-xs text-slate-500">Faculdade Internacional Cidade Viva · Ambiente seguro</footer>
    </div>
  )
}
const Cartao = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => <div className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}>{children}</div>
const Campo = ({ rotulo, children }: { rotulo: string; children: React.ReactNode }) => <label className="block"><span className="block text-xs font-medium text-slate-600 mb-1">{rotulo}</span>{children}</label>

// ───────── inscrição ─────────
function Inscricao() {
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const [f, setF] = useState({ nome: '', cpf: '', nascimento: '', email: '', telefone: '' })
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [existente, setExistente] = useState<string | null>(null)
  const up = (k: keyof typeof f, v: string) => setF(x => ({ ...x, [k]: v }))
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); setErro(''); setEnviando(true)
    try {
      const d = await chamar({ action: 'cadastrar', ...f, oferta_slug: sp.get('oferta') ?? '', polo: sp.get('polo') ?? '', base: window.location.origin })
      if (d.existente) setExistente(d.email_mascarado)
      else nav(`/candidato/${d.token}`, { replace: true })
    } catch (x: any) { setErro(x.message) } finally { setEnviando(false) }
  }
  if (existente) return (
    <Moldura titulo="Você já tem inscrição">
      <Cartao><p className="text-sm text-slate-700">Encontramos uma inscrição com este CPF. Enviamos o link de acesso à sua área do candidato para <b>{existente}</b>. Abra o e-mail e continue por lá.</p></Cartao>
    </Moldura>
  )
  return (
    <Moldura titulo="Pré-matrícula e processo seletivo">
      <Cartao>
        <p className="text-sm text-slate-600 mb-4">Preencha seus dados para começar. Em seguida você escolhe como ingressar: com a <b>nota do ENEM</b> ou fazendo a <b>redação do vestibular</b>.</p>
        <form onSubmit={enviar} className="space-y-3">
          <Campo rotulo="Nome completo"><input className={CAMPO} value={f.nome} onChange={e => up('nome', e.target.value)} autoComplete="name" required placeholder="Digite seu nome completo" /></Campo>
          <div className="grid sm:grid-cols-2 gap-3">
            <Campo rotulo="CPF"><input className={CAMPO} inputMode="numeric" value={f.cpf} onChange={e => up('cpf', maskCpf(e.target.value))} placeholder="000.000.000-00" required /></Campo>
            <Campo rotulo="Data de nascimento"><input className={CAMPO} type="date" value={f.nascimento} max={new Date().toISOString().slice(0, 10)} onChange={e => up('nascimento', e.target.value)} autoComplete="bday" /></Campo>
          </div>
          <Campo rotulo="E-mail"><input className={CAMPO} type="email" value={f.email} onChange={e => up('email', e.target.value)} autoComplete="email" required placeholder="voce@email.com" /></Campo>
          <Campo rotulo="Telefone / WhatsApp"><input className={CAMPO} inputMode="tel" value={f.telefone} onChange={e => up('telefone', maskTel(e.target.value))} placeholder="(83) 99999-9999" autoComplete="tel" required /></Campo>
          {erro && <p className="text-sm text-red-600">{erro}</p>}
          <button disabled={enviando} className={`${BTN_OURO} w-full`} style={{ background: '#e9b64a' }}>{enviando && <Loader2 className="h-4 w-4 animate-spin" />}Continuar</button>
        </form>
      </Cartao>
    </Moldura>
  )
}

// ───────── prova de redação ─────────
type Prova = { id: string; tema: string; proposta: string | null; limite_em: string }
function Redacao({ token, prova, offset, cfg, onFim }: { token: string; prova: Prova; offset: number; cfg: { minutos: number; min_caracteres: number }; onFim: (anulada?: string) => void }) {
  const limite = new Date(prova.limite_em).getTime()
  const restanteAgora = () => Math.max(0, Math.round((limite - (Date.now() + offset)) / 1000))
  const [restante, setRestante] = useState(restanteAgora)
  const [texto, setTexto] = useState('')
  const [aviso, setAviso] = useState('Boa prova! Concentre-se, escreva com calma e confie em você. 🍀')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const textoRef = useRef(''); textoRef.current = texto
  const encerrada = useRef(false)
  const avisados = useRef<Set<number>>(new Set())

  const anular = useCallback((motivo: string) => {
    if (encerrada.current) return
    encerrada.current = true
    fetch(FN_URL, { method: 'POST', headers: HEADERS, keepalive: true, body: JSON.stringify({ action: 'abandonar', token, sessao: SESSAO, redacao_id: prova.id, motivo }) }).catch(() => {})
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    onFim(motivo)
  }, [token, prova.id, onFim])

  const enviar = useCallback(async (fimDoTempo: boolean) => {
    if (encerrada.current) return
    setEnviando(true); setErro('')
    try {
      const d = await chamar({ action: 'enviar_redacao', token, sessao: SESSAO, redacao_id: prova.id, texto: textoRef.current, fim_do_tempo: fimDoTempo })
      if (d.anulada) { encerrada.current = true; onFim(d.motivo ?? 'Tentativa anulada.'); return }
      encerrada.current = true
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
      onFim()
    } catch (x: any) { setErro(x.message); setEnviando(false) }
  }, [token, prova.id, onFim])

  // cronômetro (prazo vem do servidor) e avisos
  useEffect(() => { const t = setTimeout(() => setAviso(a => (a.startsWith('Boa prova') ? '' : a)), 8000); return () => clearTimeout(t) }, [])
  useEffect(() => {
    const marcos: [number, string][] = [[Math.round(cfg.minutos * 30), `Metade do tempo: faltam ${Math.round(cfg.minutos / 2)} minutos.`], [600, 'Faltam 10 minutos.'], [300, 'Faltam 5 minutos.'], [60, 'Falta 1 minuto! Finalize seu texto.']]
    const id = setInterval(() => {
      const r = restanteAgora(); setRestante(r)
      for (const [s, m] of marcos) if (r <= s && r > 0 && !avisados.current.has(s)) { avisados.current.add(s); setAviso(m); setTimeout(() => setAviso(a => (a === m ? '' : a)), 9000) }
      if (r <= 0) { clearInterval(id); enviar(true) }
    }, 500)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enviar])

  // sinal de vida
  useEffect(() => {
    const id = setInterval(async () => {
      try { const d = await chamar({ action: 'pulso', token, sessao: SESSAO, redacao_id: prova.id }); if (d.anulada && !encerrada.current) { encerrada.current = true; onFim(d.motivo ?? 'Tentativa anulada.') } } catch { /* a queda é tratada pelo servidor (sem sinal por 45 s) */ }
    }, 10000)
    return () => clearInterval(id)
  }, [token, prova.id, onFim])

  // não pode sair da tela
  useEffect(() => {
    const oculta = () => { if (document.hidden) anular('Você saiu da tela da prova') }
    const perdeu = () => anular('A janela da prova perdeu o foco')
    const offline = () => anular('A conexão com a internet caiu')
    const fecha = () => anular('A página foi fechada')
    const antes = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    const tela = () => { if (!document.fullscreenElement && fsAtivo.current) anular('Você saiu do modo tela cheia') }
    const fsAtivo = { current: false }
    document.documentElement.requestFullscreen?.().then(() => { fsAtivo.current = true }).catch(() => {})
    document.addEventListener('visibilitychange', oculta)
    window.addEventListener('blur', perdeu)
    window.addEventListener('offline', offline)
    window.addEventListener('pagehide', fecha)
    window.addEventListener('beforeunload', antes)
    document.addEventListener('fullscreenchange', tela)
    return () => {
      document.removeEventListener('visibilitychange', oculta); window.removeEventListener('blur', perdeu); window.removeEventListener('offline', offline)
      window.removeEventListener('pagehide', fecha); window.removeEventListener('beforeunload', antes); document.removeEventListener('fullscreenchange', tela)
    }
  }, [anular])

  const bloqueia = (e: React.SyntheticEvent) => { e.preventDefault(); setAviso('Colar, copiar e arrastar texto não é permitido: escreva você mesmo(a).'); setTimeout(() => setAviso(''), 4000) }
  const teclas = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && ['v', 'c', 'x', 'insert'].includes(e.key.toLowerCase())) bloqueia(e)
    if (e.shiftKey && e.key === 'Insert') bloqueia(e)
  }
  const antesInserir = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const t = (e.nativeEvent as InputEvent).inputType
    if (t === 'insertFromPaste' || t === 'insertFromDrop' || t === 'insertFromYank' || t === 'insertFromPasteAsQuotation') bloqueia(e)
  }

  const critico = restante <= 300
  return (
    <div className="fixed inset-0 z-50 bg-slate-50 text-slate-900 [color-scheme:light] flex flex-col select-none">
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-white" style={{ background: critico ? '#991b1b' : '#0d1431' }}>
        <div className="min-w-0"><p className="text-[11px] uppercase tracking-wide" style={{ color: '#e9b64a' }}>Redação · não saia desta tela</p><p className="text-sm font-semibold truncate">{prova.tema}</p></div>
        <div className="flex items-center gap-2 text-2xl font-bold tabular-nums"><Clock className="h-5 w-5" />{mmss(restante)}</div>
      </div>
      {aviso && <div className="px-4 py-2 text-sm font-semibold bg-amber-100 text-amber-900 flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0" />{aviso}</div>}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-4 py-4 space-y-3">
          {prova.proposta && <div className="rounded-xl bg-white border border-slate-200 p-3 text-sm text-slate-700 select-text"><b>Proposta:</b> {prova.proposta}<p className="mt-1 text-xs text-slate-500">Escreva um texto dissertativo-argumentativo, com introdução, desenvolvimento e conclusão com proposta de intervenção.</p></div>}
          <textarea
            value={texto} onChange={e => setTexto(e.target.value)} autoFocus spellCheck={false} autoCorrect="off" autoCapitalize="sentences"
            onPaste={bloqueia} onCopy={bloqueia} onCut={bloqueia} onDrop={bloqueia} onDragStart={bloqueia} onContextMenu={bloqueia} onKeyDown={teclas} onBeforeInput={antesInserir}
            placeholder="Escreva sua redação aqui…" className="w-full min-h-[50dvh] rounded-xl border border-slate-300 bg-white p-4 text-[16px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-amber-500/50 select-text" />
          <div className="flex items-center justify-between gap-3 flex-wrap pb-6">
            <span className={`text-xs ${texto.length >= cfg.min_caracteres ? 'text-emerald-700' : 'text-slate-500'}`}>{texto.length} caracteres · mínimo {cfg.min_caracteres}</span>
            <div className="flex items-center gap-3">
              {erro && <span className="text-sm text-red-600">{erro}</span>}
              <button onClick={() => { if (confirm('Enviar a redação agora? Depois do envio não é possível alterar.')) enviar(false) }} disabled={enviando || texto.length < cfg.min_caracteres} className={BTN_OURO} style={{ background: '#e9b64a' }}>{enviando && <Loader2 className="h-4 w-4 animate-spin" />}Enviar redação</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ───────── área do candidato ─────────
function Area({ token }: { token: string }) {
  const [sp] = useSearchParams()
  const [st, setSt] = useState<any>(null)
  const [erro, setErro] = useState('')
  const [prova, setProva] = useState<{ p: Prova; offset: number } | null>(null)
  const [anulada, setAnulada] = useState('')
  const [aceito, setAceito] = useState(false)
  const [iniciando, setIniciando] = useState(false)
  const [enviadaAgora, setEnviadaAgora] = useState(false)
  const [escolha, setEscolha] = useState<'enem' | 'vestibular' | null>(null)
  const [enem, setEnem] = useState({ media: '', ano: String(new Date().getFullYear() - 1), arquivo: null as File | null })
  const [salvando, setSalvando] = useState(false)
  const [vista, setVista] = useState<'inscricao' | null>(null)

  const carregar = useCallback(async () => {
    try { setSt(await chamar({ action: 'estado', token, sessao: SESSAO })) } catch (x: any) { setErro(x.message) }
  }, [token])
  useEffect(() => { carregar() }, [carregar])
  useEffect(() => { if (prova || !st?.em_analise) return; const id = setInterval(carregar, 30000); return () => clearInterval(id) }, [prova, st?.em_analise, carregar])

  if (erro) return <Moldura titulo="Área do candidato"><Cartao><p className="text-sm text-red-600">{erro}</p></Cartao></Moldura>
  if (!st) return <Moldura><div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div></Moldura>

  const cfg = st.config
  if (prova) return <Redacao token={token} prova={prova.p} offset={prova.offset} cfg={cfg} onFim={(motivo) => { setProva(null); if (motivo) setAnulada(motivo); else setEnviadaAgora(true); carregar() }} />

  const iniciar = async () => {
    setIniciando(true); setAnulada('')
    try {
      const d = await chamar({ action: 'iniciar_redacao', token, sessao: SESSAO })
      setProva({ p: d.redacao, offset: new Date(d.agora).getTime() - Date.now() })
    } catch (x: any) { setAnulada(x.message) } finally { setIniciando(false) }
  }
  const enviarEnem = async (e: React.FormEvent) => {
    e.preventDefault(); setAnulada('')
    const a = enem.arquivo
    if (!a) return setAnulada('Anexe o comprovante das notas do ENEM.')
    if (a.size > 5 * 1048576) return setAnulada('O arquivo deve ter até 5 MB.')
    setSalvando(true)
    try {
      const b64: string = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(new Error('Falha ao ler o arquivo.')); r.readAsDataURL(a) })
      await chamar({ action: 'enem', token, media: enem.media, ano: Number(enem.ano), mime: a.type, arquivo_base64: b64 })
      setEscolha(null); await carregar()
    } catch (x: any) { setAnulada(x.message) } finally { setSalvando(false) }
  }

  const c = st.candidato
  const reds: any[] = st.redacoes
  const emAnalise = st.em_analise
  const ultima = reds.find(r => r.resultado)
  const slug = st.oferta?.slug || sp.get('oferta')
  const enemEmAnalise = st.enem.enviado && st.enem.status === 'em_analise'
  const enemReprovado = st.enem.status === 'reprovado'
  const mostrarEscolha = !st.pode_matricular && !emAnalise && !enemEmAnalise

  const atual = st.pode_matricular ? 4 : (emAnalise || ultima || enemEmAnalise || enviadaAgora) ? 3 : 2
  const podeIngresso = mostrarEscolha
  const passos = ['Inscrição', 'Ingresso', 'Resultado', 'Matrícula']
  const stepper = (
    <ol className="grid grid-cols-4 gap-2 text-center text-[11px] sm:text-xs">
      {passos.map((n, i) => {
        const num = i + 1, feito = num < atual, ativo = vista === 'inscricao' ? num === 1 : num === atual
        const corpo = (<><div className={`mx-auto h-7 w-7 rounded-full grid place-items-center font-semibold ${feito ? 'bg-emerald-600 text-white' : ativo ? 'text-[#0d1431]' : 'bg-slate-200 text-slate-500'}`} style={ativo && !feito ? { background: '#e9b64a' } : undefined}>{feito ? '✓' : num}</div><span className={ativo ? 'font-semibold text-slate-900' : 'text-slate-500'}>{n}</span></>)
        const volta = num === 2 && podeIngresso && !!escolha
        return <li key={n}>{num === 1 || volta ? <button type="button" onClick={() => { if (num === 1) setVista('inscricao'); else { setVista(null); setEscolha(null) } }} className="w-full space-y-1 hover:opacity-80" title={`Voltar para ${n}`}>{corpo}</button> : <div className="space-y-1">{corpo}</div>}</li>
      })}
    </ol>
  )
  if (vista === 'inscricao') return (
    <Moldura titulo="Área do candidato">
      {stepper}
      <Cartao className="space-y-2">
        <p className="font-semibold">Seus dados de inscrição</p>
        <dl className="text-sm grid grid-cols-[110px_1fr] gap-y-1.5">
          <dt className="text-slate-500">Nome</dt><dd>{c.nome}</dd>
          <dt className="text-slate-500">CPF</dt><dd>{maskCpf(c.cpf)}</dd>
          <dt className="text-slate-500">E-mail</dt><dd>{c.email}</dd>
          <dt className="text-slate-500">Telefone</dt><dd>{maskTel(c.telefone)}</dd>
        </dl>
        <p className="text-xs text-slate-500">Algum dado errado? Fale com a nossa equipe para corrigir.</p>
        <button onClick={() => setVista(null)} className={`${BTN} border border-slate-300 bg-white`}>← Voltar</button>
      </Cartao>
    </Moldura>
  )

  return (
    <Moldura titulo={mostrarEscolha && !escolha ? 'Área do candidato' : `Olá, ${c.nome.split(' ')[0]}!`}>
      {stepper}
      {st.pode_matricular && (
        <Cartao className="border-emerald-300 bg-emerald-50">
          <div className="flex items-start gap-3"><CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" /><div className="space-y-3">
            <p className="font-semibold text-emerald-900">Você foi aprovado(a) no processo seletivo!</p>
            <p className="text-sm text-emerald-900/80">{slug ? 'Agora é só continuar a sua matrícula.' : 'Nossa equipe entrará em contato para a próxima etapa da matrícula.'}</p>
            {slug && <a href={`/matricula/${slug}?cand=${token}`} className={BTN_OURO} style={{ background: '#e9b64a' }}>Continuar matrícula</a>}
          </div></div>
        </Cartao>
      )}

      {enviadaAgora && !st.pode_matricular && <Cartao className="border-sky-300 bg-sky-50"><p className="text-sm text-sky-900"><b>Redação recebida!</b> Ela já está sendo analisada. O resultado (aprovado ou não) sai em poucos minutos e você recebe por <b>WhatsApp e e-mail</b> — em qualquer caso, em até 24 horas úteis.</p></Cartao>}
      {emAnalise && !enviadaAgora && <Cartao className="border-sky-300 bg-sky-50"><div className="flex gap-3"><Loader2 className="h-5 w-5 animate-spin text-sky-600 shrink-0" /><p className="text-sm text-sky-900"><b>Sua redação está em análise.</b> Você receberá o resultado por WhatsApp e e-mail em poucos minutos (prazo máximo de 24 horas úteis). Esta página atualiza sozinha.</p></div></Cartao>}
      {enemEmAnalise && <Cartao className="border-sky-300 bg-sky-50"><p className="text-sm text-sky-900"><b>Nota do ENEM enviada</b> (média {st.enem.media}, {st.enem.ano}). Nossa equipe está conferindo o comprovante; avisaremos por e-mail e WhatsApp.</p></Cartao>}
      {enemReprovado && !st.pode_matricular && <Cartao className="border-red-200 bg-red-50"><div className="flex gap-3"><XCircle className="h-5 w-5 text-red-600 shrink-0" /><p className="text-sm text-red-900">Não foi possível aprovar a sua nota do ENEM{st.enem.obs ? `: ${st.enem.obs}` : '.'} Você pode enviar outro comprovante ou fazer a redação do vestibular.</p></div></Cartao>}

      {ultima && !st.pode_matricular && ultima.resultado === 'reprovado' && (
        <Cartao className="border-amber-300 bg-amber-50 space-y-2">
          <p className="font-semibold text-amber-900">Resultado da sua redação: nota {Number(ultima.nota).toFixed(1)} (mínimo {cfg.nota_minima})</p>
          {ultima.parecer && <p className="text-sm text-amber-900/90">{ultima.parecer}</p>}
          {ultima.pontos_melhorar?.length > 0 && <ul className="text-sm list-disc pl-5 text-amber-900/90">{ultima.pontos_melhorar.map((p: string, i: number) => <li key={i}>{p}</li>)}</ul>}
          <p className="text-sm text-amber-900">Você pode refazer a redação, com um novo tema, quando quiser.</p>
        </Cartao>
      )}
      {ultima && st.pode_matricular && ultima.resultado === 'aprovado' && (
        <Cartao className="space-y-2"><p className="font-semibold">Sua redação: nota {Number(ultima.nota).toFixed(1)}</p>{ultima.parecer && <p className="text-sm text-slate-700">{ultima.parecer}</p>}</Cartao>
      )}

      {anulada && <Cartao className="border-red-200 bg-red-50"><div className="flex gap-3"><AlertTriangle className="h-5 w-5 text-red-600 shrink-0" /><p className="text-sm text-red-900">{anulada}{/prova|tela|janela|conex|página|tempo|Sem sinal/i.test(anulada) ? ' A tentativa foi anulada: ao começar de novo, o tempo e o tema reiniciam.' : ''}</p></div></Cartao>}

      {mostrarEscolha && !escolha && (
        <>
          <div className="rounded-2xl p-6 sm:p-8 text-white" style={{ background: 'linear-gradient(135deg,#0d1431 0%,#1b2a63 100%)' }}>
            <p className="text-xs uppercase tracking-widest font-semibold" style={{ color: '#e9b64a' }}>Bem-vindo(a) à FICV</p>
            <h2 className="text-2xl font-bold mt-1">Que bom ter você aqui, {c.nome.split(' ')[0]}! 🎓</h2>
            <p className="text-sm mt-3 leading-relaxed" style={{ color: '#d6dbf0' }}>Sua inscrição foi recebida e você já está a poucos passos de começar a sua jornada. Escolha abaixo como prefere ingressar: é simples, rápido e 100% online.</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <button onClick={() => setEscolha('enem')} className="group text-left rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:shadow-md hover:border-amber-400 transition">
              <span className="grid h-11 w-11 place-items-center rounded-xl mb-3" style={{ background: '#fbf1d6' }}><FileText className="h-6 w-6" style={{ color: '#b8872a' }} /></span>
              <p className="font-semibold text-lg">Nota do ENEM</p>
              <p className="text-sm text-slate-600 mt-1">Já fez o ENEM? Envie o comprovante das suas notas (PDF ou foto) e nossa equipe confere.</p>
              <p className="text-xs font-semibold mt-3 group-hover:underline" style={{ color: '#b8872a' }}>Enviar minha nota →</p>
            </button>
            <button onClick={() => setEscolha('vestibular')} className="group text-left rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:shadow-md hover:border-amber-400 transition">
              <span className="grid h-11 w-11 place-items-center rounded-xl mb-3" style={{ background: '#fbf1d6' }}><PenLine className="h-6 w-6" style={{ color: '#b8872a' }} /></span>
              <p className="font-semibold text-lg">Vestibular online</p>
              <p className="text-sm text-slate-600 mt-1">Uma redação de {cfg.minutos} minutos sobre um tema sorteado, com correção automática e resultado em poucos minutos.</p>
              <p className="text-xs font-semibold mt-3 group-hover:underline" style={{ color: '#b8872a' }}>Fazer a redação →</p>
            </button>
          </div>
          <p className="text-center text-xs text-slate-500">Dúvidas? Responda ao e-mail que enviamos a você ou fale com a nossa equipe.</p>
        </>
      )}

      {mostrarEscolha && escolha === 'enem' && (
        <Cartao>
          <form onSubmit={enviarEnem} className="space-y-3">
            <p className="font-semibold">Ingresso pela nota do ENEM</p>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Média das notas (0 a 1000)"><input className={CAMPO} inputMode="decimal" value={enem.media} onChange={e => setEnem(x => ({ ...x, media: e.target.value }))} placeholder="Ex.: 620" required /></Campo>
              <Campo rotulo="Ano do ENEM"><input className={CAMPO} inputMode="numeric" value={enem.ano} onChange={e => setEnem(x => ({ ...x, ano: e.target.value.replace(/\D/g, '').slice(0, 4) }))} required /></Campo>
            </div>
            <Campo rotulo="Comprovante das notas (PDF, JPG ou PNG, até 5 MB)"><input type="file" accept="application/pdf,image/jpeg,image/png" className={CAMPO} onChange={e => setEnem(x => ({ ...x, arquivo: e.target.files?.[0] ?? null }))} required /></Campo>
            <div className="flex gap-2"><button disabled={salvando} className={BTN_OURO} style={{ background: '#e9b64a' }}>{salvando && <Loader2 className="h-4 w-4 animate-spin" />}Enviar nota</button><button type="button" onClick={() => setEscolha(null)} className={`${BTN} border border-slate-300 bg-white`}>Voltar</button></div>
          </form>
        </Cartao>
      )}

      {mostrarEscolha && escolha === 'vestibular' && (
        <Cartao className="space-y-3">
          <div className="rounded-xl p-4 text-sm" style={{ background: '#fbf1d6', color: '#5b4310' }}>
            <p className="font-semibold">Respire fundo: você está preparado(a)! ✍️</p>
            <p className="mt-1">Escolha um lugar tranquilo, deixe o celular no silencioso e escreva com calma. Não existe resposta certa: queremos conhecer as suas ideias e a sua forma de argumentar. <b>Boa prova!</b></p>
          </div>
          <p className="font-semibold">Antes de começar, leia as regras</p>
          <ul className="text-sm text-slate-700 list-disc pl-5 space-y-1">
            <li>Você terá <b>{cfg.minutos} minutos</b>, com cronômetro. <b>Não é possível pausar.</b></li>
            <li>O tema é sorteado quando você começa. Escreva um texto dissertativo-argumentativo (mínimo de {cfg.min_caracteres} caracteres).</li>
            <li><b>Não saia da tela</b>: trocar de aba ou janela, recarregar, fechar a página ou perder a conexão <b>anula a tentativa</b> e o tempo recomeça do zero.</li>
            <li>Não é permitido colar, copiar ou arrastar texto: só digitando.</li>
            <li>A prova abre em tela cheia. Use um computador ou celular com bateria e internet estáveis, e avise a quem estiver com você para não interromper.</li>
            <li>Nota mínima para aprovação: {cfg.nota_minima}. Se não passar, você pode refazer com outro tema.</li>
          </ul>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={aceito} onChange={e => setAceito(e.target.checked)} className="mt-1" />Li e entendi as regras. Estou pronto(a) para começar agora.</label>
          <div className="flex gap-2"><button onClick={iniciar} disabled={!aceito || iniciando} className={BTN_OURO} style={{ background: '#e9b64a' }}>{iniciando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Maximize2 className="h-4 w-4" />}Iniciar redação — boa prova!</button><button onClick={() => setEscolha(null)} className={`${BTN} border border-slate-300 bg-white`}>Voltar</button></div>
        </Cartao>
      )}
    </Moldura>
  )
}

export function CandidatoPublico() {
  const { token } = useParams()
  return token === 'novo' || !token ? <Inscricao /> : <Area token={token} />
}
