import { useEffect, useState } from 'react'
import { Barcode, CheckCircle2, CreditCard, Download, GraduationCap, Loader2, LogIn, QrCode, Copy } from 'lucide-react'

const BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

async function chamar(fn: string, body: Record<string, unknown>): Promise<any> {
  const r = await fetch(`${BASE}/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: `Bearer ${ANON}` }, body: JSON.stringify(body) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error ?? 'Não foi possível concluir agora. Tente de novo.')
  return d
}

const CAMPO = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500'
type Forma = 'pix' | 'boleto' | 'cartao'
const maskNum = (v: string) => v.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ')
const maskVal = (v: string) => v.replace(/\D/g, '').slice(0, 4).replace(/(\d{2})(\d)/, '$1/$2')

export type Concluido = { forma: Forma; parcelas?: number; valor_parcela?: number; acesso: { usuario: string; cpf: string } }

/** Etapa de pagamento SIMULADA (demonstração): nenhuma cobrança real é feita. */
export function PagamentoSimulado({ matriculaId, onPago, onIndisponivel }: { matriculaId: string; onPago: (r: Concluido) => void; onIndisponivel: () => void }) {
  const [op, setOp] = useState<{ valor_matricula: number; valor_total: number; rotulo_total: string; max_parcelas: number; desconto_pix_pct: number; curso: string } | null>(null)
  const [modo, setModo] = useState<'matricula' | 'total'>('matricula')
  const [forma, setForma] = useState<Forma>('pix')
  const [parcelas, setParcelas] = useState(1)
  const [cartao, setCartao] = useState({ numero: '', nome: '', validade: '', cvv: '' })
  const [cobranca, setCobranca] = useState<any>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [copiado, setCopiado] = useState(false)

  useEffect(() => { chamar('matricula-pagamento', { action: 'opcoes', matricula_id: matriculaId }).then(setOp).catch(e => { if (e.message.startsWith('Pagamento online ainda')) onIndisponivel(); else setErro(e.message) }) }, [matriculaId])

  const pagar = async () => {
    setErro(''); setOcupado(true)
    try {
      const d = await chamar('matricula-pagamento', { action: 'pagar', matricula_id: matriculaId, forma, modo, parcelas: modo === 'total' ? parcelas : 1, cartao: forma === 'cartao' ? cartao : undefined })
      if (forma === 'cartao') onPago({ forma, parcelas: d.parcelas, valor_parcela: d.valor_parcela, acesso: d.acesso })
      else setCobranca(d)
    } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }
  const jaPaguei = async () => {
    setErro(''); setOcupado(true)
    try { const d = await chamar('matricula-pagamento', { action: 'confirmar_simulado', pagamento_id: cobranca.pagamento_id }); onPago({ forma, acesso: d.acesso }) }
    catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }

  if (!op) return erro ? <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{erro}</p> : <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>

  const cheio = modo === 'total' ? op.valor_total : op.valor_matricula
  const valor = forma === 'pix' ? Math.round(cheio * (1 - op.desconto_pix_pct / 100) * 100) / 100 : cheio
  const nParc = modo === 'total' ? op.max_parcelas : 1
  const FORMAS: { k: Forma; t: string; i: React.ReactNode; s: string }[] = [
    { k: 'pix', t: 'PIX', i: <QrCode className="w-5 h-5" />, s: `${op.desconto_pix_pct}% de desconto · aprovação na hora` },
    { k: 'cartao', t: 'Cartão de crédito', i: <CreditCard className="w-5 h-5" />, s: modo === 'total' ? `Em até ${op.max_parcelas}x sem juros` : 'À vista' },
    { k: 'boleto', t: 'Boleto', i: <Barcode className="w-5 h-5" />, s: 'Compensa em até 2 dias úteis' },
  ]

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
      <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">Ambiente de demonstração: nenhuma cobrança real é feita. Para testar o cartão use qualquer número válido (ex.: 4111 1111 1111 1111); o 4000 0000 0000 0002 é recusado pela operadora.</p>
      <div className="flex items-end justify-between border-b border-slate-200 pb-4">
        <div><p className="text-xs text-slate-500">Pagamento da matrícula</p><p className="font-semibold text-slate-900">{op.curso}</p></div>
        <div className="text-right">{forma === 'pix' && <p className="text-xs text-slate-500 line-through">{brl(cheio)}</p>}<p className="text-2xl font-bold text-slate-900">{brl(valor)}</p>{forma === 'pix' && <p className="text-xs font-semibold text-emerald-700">{op.desconto_pix_pct}% off no PIX</p>}</div>
      </div>
      {!cobranca && (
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
      )}

      {!cobranca && (
        <>
          <div className="grid sm:grid-cols-3 gap-2">
            {FORMAS.map(f => (
              <button key={f.k} onClick={() => { setForma(f.k); setErro('') }} className={`text-left rounded-xl border p-3 transition ${forma === f.k ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-500/30' : 'border-slate-300 hover:border-slate-400'}`}>
                <span className="flex items-center gap-2 font-semibold text-slate-900">{f.i}{f.t}</span><span className="block text-xs text-slate-600 mt-1">{f.s}</span>
              </button>
            ))}
          </div>

          {forma === 'cartao' && (
            <div className="space-y-3">
              <label className="block"><span className="block text-xs font-medium text-slate-600 mb-1">Número do cartão</span><input className={CAMPO} inputMode="numeric" autoComplete="cc-number" placeholder="0000 0000 0000 0000" value={cartao.numero} onChange={e => setCartao({ ...cartao, numero: maskNum(e.target.value) })} /></label>
              <label className="block"><span className="block text-xs font-medium text-slate-600 mb-1">Nome impresso no cartão</span><input className={CAMPO} autoComplete="cc-name" value={cartao.nome} onChange={e => setCartao({ ...cartao, nome: e.target.value.toUpperCase() })} /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className="block text-xs font-medium text-slate-600 mb-1">Validade</span><input className={CAMPO} inputMode="numeric" autoComplete="cc-exp" placeholder="MM/AA" value={cartao.validade} onChange={e => setCartao({ ...cartao, validade: maskVal(e.target.value) })} /></label>
                <label className="block"><span className="block text-xs font-medium text-slate-600 mb-1">CVV</span><input className={CAMPO} inputMode="numeric" autoComplete="cc-csc" maxLength={4} value={cartao.cvv} onChange={e => setCartao({ ...cartao, cvv: e.target.value.replace(/\D/g, '') })} /></label>
              </div>
              {modo === 'total' ? (
                <label className="block"><span className="block text-xs font-medium text-slate-600 mb-1">Parcelas</span>
                  <select className={CAMPO} value={parcelas} onChange={e => setParcelas(Number(e.target.value))}>
                    {Array.from({ length: nParc }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}x de {brl(valor / n)} sem juros</option>)}
                  </select>
                </label>
              ) : <p className="text-xs text-slate-600">A matrícula é paga à vista. Para parcelar no cartão, escolha pagar o {op.rotulo_total} todo.</p>}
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
          <div className="mx-auto w-44 h-44 rounded-xl border-2 border-slate-900 grid place-items-center bg-white"><QrCode className="w-32 h-32 text-slate-900" /></div>
          <p className="text-sm text-slate-600">Escaneie o QR Code ou use o PIX copia e cola. Vale por 30 minutos.</p>
          <div className="text-left"><p className="text-[11px] font-mono break-all rounded-lg bg-slate-100 border border-slate-200 p-3 text-slate-700">{cobranca.dados.copia_cola}</p></div>
          <button onClick={() => { navigator.clipboard?.writeText(cobranca.dados.copia_cola); setCopiado(true); setTimeout(() => setCopiado(false), 2000) }} className="inline-flex items-center gap-2 text-sm text-slate-700 border border-slate-300 rounded-lg px-4 py-2"><Copy className="w-4 h-4" />{copiado ? 'Copiado!' : 'Copiar código'}</button>
        </div>
      )}
      {cobranca && forma === 'boleto' && (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">Boleto gerado. Vencimento em <strong>{new Date(cobranca.dados.vencimento + 'T12:00').toLocaleDateString('pt-BR')}</strong>.</p>
          <p className="text-sm font-mono break-all rounded-lg bg-slate-100 border border-slate-200 p-3 text-slate-800">{cobranca.dados.linha}</p>
          <div className="h-12 rounded bg-[repeating-linear-gradient(90deg,#0f172a_0,#0f172a_2px,#fff_2px,#fff_4px,#0f172a_4px,#0f172a_5px,#fff_5px,#fff_8px)]" />
        </div>
      )}
      {cobranca && (
        <div className="border-t border-slate-200 pt-4 space-y-2">
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">Demonstração: no sistema real o banco avisa o pagamento sozinho. Aqui, clique abaixo para simular que o aluno pagou.</p>
          {erro && <p className="text-sm text-red-600">{erro}</p>}
          <button onClick={jaPaguei} disabled={ocupado} className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 text-white font-semibold px-6 py-3 disabled:opacity-60">
            {ocupado && <Loader2 className="w-4 h-4 animate-spin" />}Simular pagamento realizado
          </button>
          <button onClick={() => setCobranca(null)} className="w-full text-sm text-slate-600 underline">Escolher outra forma de pagamento</button>
        </div>
      )}
    </div>
  )
}

/** Tela final: matrícula ativa, contrato e acesso ao Portal/AVA. */
export function MatriculaConfirmada({ r, numero, onPdf, onEntrar, entrando, erro }: { r: Concluido; numero: number; onPdf: () => void; onEntrar: (destino: string) => void; entrando: boolean; erro: string }) {
  const forma = r.forma === 'cartao' ? `cartão em ${r.parcelas}x` : r.forma === 'pix' ? 'PIX' : 'boleto'
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center space-y-4">
      <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto" />
      <h2 className="text-xl font-bold text-slate-900">Matrícula confirmada!</h2>
      <p className="text-sm text-slate-600">Pagamento por {forma} aprovado. Matrícula nº <strong>{numero}</strong>. Você agora é aluno(a) da FICV.</p>
      <div className="text-left text-sm bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1.5 text-slate-700">
        <p><strong>Seu acesso ao Portal do Aluno</strong></p>
        <p>Usuário: <span className="font-mono">{r.acesso.cpf}</span> (seu CPF, só números)</p>
        <p>Senha do primeiro acesso: o seu CPF. Você escolhe uma senha nova logo em seguida.</p>
        <p className="text-xs text-slate-500">Seu contrato assinado fica no Portal, na área Cadastro. A área de estudos (AVA) aparece no menu do Portal.</p>
      </div>
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <button onClick={() => onEntrar('/aluno')} disabled={entrando} className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 text-white font-semibold px-6 py-3 disabled:opacity-60">{entrando ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />} Entrar no Portal do Aluno</button>
        <button onClick={() => onEntrar('/ava')} disabled={entrando} className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-600 text-white font-semibold px-6 py-3 disabled:opacity-60"><GraduationCap className="w-4 h-4" /> Ir direto ao AVA</button>
        <button onClick={onPdf} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 text-slate-800 font-semibold px-6 py-3"><Download className="w-4 h-4" /> Contrato (PDF)</button>
      </div>
    </div>
  )
}
