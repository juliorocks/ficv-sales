import { useEffect, useRef, useState } from 'react'
import { Barcode, CreditCard, Copy, ExternalLink, Loader2, QrCode } from 'lucide-react'
import { PagamentoSimulado, type Concluido } from './PagamentoSimulado'

const BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const SOP_SCRIPT = 'https://www.pagador.com.br/post/scripts/silentorderpost-1.0.min.js'

async function chamar(body: Record<string, unknown>): Promise<any> {
  const r = await fetch(`${BASE}/matricula-cielo`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: `Bearer ${ANON}` }, body: JSON.stringify(body) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error ?? 'Não foi possível concluir agora. Tente de novo.')
  return d
}

let scriptSop: Promise<void> | null = null
const carregarSop = () => scriptSop ??= new Promise<void>((ok, falha) => {
  const s = document.createElement('script'); s.src = SOP_SCRIPT; s.onload = () => ok(); s.onerror = () => { scriptSop = null; falha(new Error('Não foi possível carregar o pagamento com cartão.')) }
  document.head.appendChild(s)
})

const CAMPO = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500'
type Forma = 'pix' | 'boleto' | 'cartao'
const maskNum = (v: string) => v.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ')
const maskVal = (v: string) => v.replace(/\D/g, '').slice(0, 6).replace(/(\d{2})(\d)/, '$1/$2')

/** Pagamento REAL pela Cielo (cartão por Silent Order Post: o número vai direto do navegador à Cielo, nunca pelos nossos servidores).
 *  Com a Cielo desligada (mat_config.cielo_ativo = false) mostra o simulador de antes. */
export function PagamentoCielo({ matriculaId, onPago, onIndisponivel }: { matriculaId: string; onPago: (r: Concluido) => void; onIndisponivel: () => void }) {
  const [op, setOp] = useState<any>(null)
  const [simulador, setSimulador] = useState(false)
  const [modo, setModo] = useState<'matricula' | 'total'>('matricula')
  const [forma, setForma] = useState<Forma>('pix')
  const [parcelas, setParcelas] = useState(1)
  const [cobranca, setCobranca] = useState<any>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [copiado, setCopiado] = useState(false)
  const [campos, setCampos] = useState({ numero: '', nome: '', validade: '', cvv: '' })
  const vivo = useRef(true)
  useEffect(() => () => { vivo.current = false }, [])

  useEffect(() => {
    chamar({ action: 'opcoes', matricula_id: matriculaId })
      .then(d => d.cielo === false ? setSimulador(true) : d.estado === 'ativa' ? onIndisponivel() : setOp(d))
      .catch(e => { if (e.message.startsWith('Pagamento online ainda')) onIndisponivel(); else setErro(e.message) })
  }, [matriculaId])

  // Pix e boleto: pergunta à Cielo a cada 5 s se já caiu (o aviso automático da Cielo também dá a baixa)
  useEffect(() => {
    if (!cobranca) return
    const t = setInterval(async () => {
      try {
        const d = await chamar({ action: 'status', pagamento_id: cobranca.pagamento_id })
        if (d.situacao === 'pago' && vivo.current) { clearInterval(t); onPago({ forma: cobranca.forma, acesso: d.acesso }) }
        else if ((d.situacao === 'cancelado' || d.situacao === 'recusado') && vivo.current) { clearInterval(t); setCobranca(null); setErro('Esta cobrança foi cancelada ou expirou. Gere outra.') }
      } catch { /* tenta de novo no próximo ciclo */ }
    }, 5000)
    return () => clearInterval(t)
  }, [cobranca])

  if (simulador) return <PagamentoSimulado matriculaId={matriculaId} onPago={onPago} onIndisponivel={onIndisponivel} />
  if (!op) return erro ? <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{erro}</p> : <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>

  const cheio = modo === 'total' ? op.valor_total : op.valor_matricula
  const valor = forma === 'pix' ? Math.round(cheio * (1 - op.desconto_pix_pct / 100) * 100) / 100 : cheio
  const nParc = modo === 'total' ? op.max_parcelas : 1

  const pagar = async () => {
    setErro(''); setOcupado(true)
    try {
      if (forma !== 'cartao') { setCobranca(await chamar({ action: 'pagar', matricula_id: matriculaId, forma, modo })); return }
      const { access_token, ambiente } = await chamar({ action: 'sop_token', matricula_id: matriculaId })
      await carregarSop()
      const sop = (window as any).bpSop_silentOrderPost
      if (!sop) throw new Error('Não foi possível iniciar o pagamento com cartão.')
      sop({
        accessToken: access_token, environment: ambiente === 'producao' ? 'production' : 'sandbox', language: 'pt', enableBinQuery: true, enableVerifyCard: true, enableTokenize: false, cvvRequired: true,
        onSuccess: async (r: any) => {
          try {
            const d = await chamar({ action: 'pagar', matricula_id: matriculaId, forma: 'cartao', modo, parcelas: modo === 'total' ? parcelas : 1, payment_token: r.PaymentToken, bandeira: r.Brand })
            onPago({ forma: 'cartao', parcelas: d.parcelas, valor_parcela: d.valor_parcela, acesso: d.acesso })
          } catch (e) { if (vivo.current) { setErro((e as Error).message); setOcupado(false) } }
        },
        onError: () => { setErro('Não foi possível validar o cartão. Confira os dados e tente de novo.'); setOcupado(false) },
        onInvalid: () => { setErro('Confira os dados do cartão (número, validade, nome e CVV).'); setOcupado(false) },
      })
      return
    } catch (e) { setErro((e as Error).message) }
    setOcupado(false)
  }

  const FORMAS: { k: Forma; t: string; i: React.ReactNode; s: string }[] = [
    { k: 'pix', t: 'PIX', i: <QrCode className="w-5 h-5" />, s: `${op.desconto_pix_pct}% de desconto · aprovação na hora` },
    { k: 'cartao', t: 'Cartão de crédito', i: <CreditCard className="w-5 h-5" />, s: modo === 'total' ? `Em até ${op.max_parcelas}x sem juros` : 'À vista' },
    { k: 'boleto', t: 'Boleto', i: <Barcode className="w-5 h-5" />, s: 'Compensa em até 2 dias úteis' },
  ]
  const copia = cobranca?.dados?.copia_cola as string | undefined

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
      {op.ambiente !== 'producao' && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">Ambiente de testes da Cielo: nenhuma cobrança real é feita.</p>}
      <div className="flex items-end justify-between border-b border-slate-200 pb-4">
        <div><p className="text-xs text-slate-500">Pagamento da matrícula</p><p className="font-semibold text-slate-900">{op.curso}</p></div>
        <div className="text-right">{forma === 'pix' && <p className="text-xs text-slate-500 line-through">{brl(cheio)}</p>}<p className="text-2xl font-bold text-slate-900">{brl(valor)}</p>{forma === 'pix' && <p className="text-xs font-semibold text-emerald-700">{op.desconto_pix_pct}% off no PIX</p>}</div>
      </div>

      {!cobranca && (
        <>
          <div className="grid sm:grid-cols-2 gap-2">
            {([
              { k: 'matricula', t: 'Pagar só a matrícula', v: op.valor_matricula, s: 'À vista. As próximas mensalidades chegam pelo financeiro.' },
              { k: 'total', t: `Pagar o ${op.rotulo_total} todo`, v: op.valor_total, s: `Cartão em até ${op.max_parcelas}x sem juros, PIX ou boleto.` },
            ] as const).map(o => (
              <button key={o.k} onClick={() => { setModo(o.k); setParcelas(1); setErro('') }} className={`text-left rounded-xl border p-3 transition ${modo === o.k ? 'border-slate-900 bg-slate-50 ring-2 ring-slate-900/15' : 'border-slate-300 hover:border-slate-400'}`}>
                <span className="flex items-start justify-between gap-3 font-semibold text-slate-900"><span>{o.t}</span><span className="shrink-0 whitespace-nowrap">{brl(o.v)}</span></span><span className="block text-xs text-slate-600 mt-1">{o.s}</span>
              </button>
            ))}
          </div>
          <div className="grid sm:grid-cols-3 gap-2">
            {FORMAS.map(f => (
              <button key={f.k} onClick={() => { setForma(f.k); setErro('') }} className={`text-left rounded-xl border p-3 transition ${forma === f.k ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-500/30' : 'border-slate-300 hover:border-slate-400'}`}>
                <span className="flex items-center gap-2 font-semibold text-slate-900">{f.i}{f.t}</span><span className="block text-xs text-slate-600 mt-1">{f.s}</span>
              </button>
            ))}
          </div>

          {forma === 'cartao' && (
            <div className="space-y-3">
              {/* classes bp-sop-*: o script do SOP lê estes campos e os envia direto à Cielo; sem name para não irem ao nosso servidor */}
              <label className="block"><span className="block text-xs font-medium text-slate-600 mb-1">Número do cartão</span><input className={`${CAMPO} bp-sop-cardnumber`} inputMode="numeric" autoComplete="cc-number" placeholder="0000 0000 0000 0000" value={campos.numero} onChange={e => setCampos({ ...campos, numero: maskNum(e.target.value) })} /></label>
              <label className="block"><span className="block text-xs font-medium text-slate-600 mb-1">Nome impresso no cartão</span><input className={`${CAMPO} bp-sop-cardholdername`} autoComplete="cc-name" placeholder="Como está no cartão" value={campos.nome} onChange={e => setCampos({ ...campos, nome: e.target.value.toUpperCase() })} /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className="block text-xs font-medium text-slate-600 mb-1">Validade</span><input className={`${CAMPO} bp-sop-cardexpirationdate`} inputMode="numeric" autoComplete="cc-exp" placeholder="MM/AAAA" value={campos.validade} onChange={e => setCampos({ ...campos, validade: maskVal(e.target.value) })} /></label>
                <label className="block"><span className="block text-xs font-medium text-slate-600 mb-1">CVV</span><input className={`${CAMPO} bp-sop-cardcvvc`} inputMode="numeric" autoComplete="cc-csc" maxLength={4} placeholder="CVV" value={campos.cvv} onChange={e => setCampos({ ...campos, cvv: e.target.value.replace(/\D/g, '') })} /></label>
              </div>
              {modo === 'total' ? (
                <label className="block"><span className="block text-xs font-medium text-slate-600 mb-1">Parcelas</span>
                  <select className={CAMPO} value={parcelas} onChange={e => setParcelas(Number(e.target.value))}>
                    {Array.from({ length: nParc }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}x de {brl(valor / n)} sem juros</option>)}
                  </select>
                </label>
              ) : <p className="text-xs text-slate-600">A matrícula é paga à vista. Para parcelar no cartão, escolha pagar o {op.rotulo_total} todo.</p>}
              <p className="text-[11px] text-slate-500">Os dados do cartão são enviados direto à Cielo, com segurança. A FICV não os recebe nem guarda.</p>
            </div>
          )}
          {forma === 'pix' && <p className="text-sm text-slate-600">Vamos gerar um código PIX para você pagar no app do seu banco. A matrícula é confirmada assim que o pagamento cair.</p>}
          {forma === 'boleto' && <p className="text-sm text-slate-600">Vamos gerar o boleto, com vencimento em 3 dias. A matrícula é confirmada quando o banco avisar a compensação.</p>}

          {erro && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{erro}</p>}
          <button onClick={pagar} disabled={ocupado} className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 text-white font-semibold px-6 py-3 disabled:opacity-60">
            {ocupado && <Loader2 className="w-4 h-4 animate-spin" />}
            {forma === 'cartao' ? `Pagar ${brl(valor)}${modo === 'total' && parcelas > 1 ? ` em ${parcelas}x` : ''}` : forma === 'pix' ? 'Gerar código PIX' : 'Gerar boleto'}
          </button>
        </>
      )}

      {cobranca && forma === 'pix' && (
        <div className="space-y-4 text-center">
          {cobranca.dados.qr_base64 && <img alt="QR Code PIX" className="mx-auto w-48 h-48 rounded-xl border border-slate-200" src={`data:image/png;base64,${cobranca.dados.qr_base64}`} />}
          <p className="text-sm text-slate-600">Escaneie o QR Code ou use o PIX copia e cola. Vale por 30 minutos. Esta tela confirma sozinha quando o pagamento cair.</p>
          {copia && <div className="text-left"><p className="text-[11px] font-mono break-all rounded-lg bg-slate-100 border border-slate-200 p-3 text-slate-700">{copia}</p></div>}
          {copia && <button onClick={() => { navigator.clipboard?.writeText(copia); setCopiado(true); setTimeout(() => setCopiado(false), 2000) }} className="inline-flex items-center gap-2 text-sm text-slate-700 border border-slate-300 rounded-lg px-4 py-2"><Copy className="w-4 h-4" />{copiado ? 'Copiado!' : 'Copiar código'}</button>}
        </div>
      )}
      {cobranca && forma === 'boleto' && (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">Boleto gerado{cobranca.dados.vencimento ? <>. Vencimento em <strong>{String(cobranca.dados.vencimento).slice(0, 10).split('-').reverse().join('/')}</strong></> : ''}.</p>
          {cobranca.dados.linha && <p className="text-sm font-mono break-all rounded-lg bg-slate-100 border border-slate-200 p-3 text-slate-800">{cobranca.dados.linha}</p>}
          {cobranca.dados.url && <a href={cobranca.dados.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 border border-slate-300 rounded-lg px-4 py-2"><ExternalLink className="w-4 h-4" />Abrir o boleto</a>}
          <p className="text-xs text-slate-500">Quando o banco avisar a compensação, a matrícula é confirmada e você recebe o acesso por e-mail.</p>
        </div>
      )}
      {cobranca && (
        <div className="border-t border-slate-200 pt-4 space-y-2">
          {erro && <p className="text-sm text-red-600">{erro}</p>}
          <button onClick={() => setCobranca(null)} className="w-full text-sm text-slate-600 underline">Escolher outra forma de pagamento</button>
        </div>
      )}
    </div>
  )
}
