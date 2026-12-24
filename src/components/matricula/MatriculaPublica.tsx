import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Download, FileText, Loader2, ShieldCheck } from 'lucide-react'
import { ContratoView } from './ContratoView'
import { EscolhaPolo, type PoloOpcao } from './EscolhaPolo'
import { MatriculaConfirmada, type Concluido } from './PagamentoSimulado'
import { PagamentoCielo } from './PagamentoCielo'
import { supabase } from '../../lib/supabase'

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/matricula-aceite`
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string

async function chamar(body: Record<string, unknown>): Promise<any> {
  const r = await fetch(FN_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: `Bearer ${ANON}` }, body: JSON.stringify(body) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error ?? 'Não foi possível concluir agora. Tente de novo.')
  return d
}

type Pessoa = { nome: string; cpf: string; nascimento: string; email: string; telefone: string; cep: string; logradouro: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string }
const VAZIA: Pessoa = { nome: '', cpf: '', nascimento: '', email: '', telefone: '', cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' }
const idadeDe = (n: string) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(n)) return null; const [a, m, d] = n.split('-').map(Number); const h = new Date(); return h.getFullYear() - a - (h.getMonth() + 1 < m || (h.getMonth() + 1 === m && h.getDate() < d) ? 1 : 0) }
const brl = (v: number | null | undefined) => v == null ? '' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const maskCpf = (v: string) => v.replace(/\D/g, '').slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2')
const maskCep = (v: string) => v.replace(/\D/g, '').slice(0, 8).replace(/(\d{5})(\d)/, '$1-$2')
const maskTel = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 11); return d.length > 10 ? d.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3') : d.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3').replace(/-$/, '') }

const CAMPO = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500'
const Campo = ({ rotulo, children, className = '' }: { rotulo: string; children: React.ReactNode; className?: string }) => (
  <label className={`block ${className}`}><span className="block text-xs font-medium text-slate-600 mb-1">{rotulo}</span>{children}</label>
)

function FormPessoa({ p, set, titulo }: { p: Pessoa; set: (p: Pessoa) => void; titulo: string }) {
  const [buscando, setBuscando] = useState(false)
  const up = (k: keyof Pessoa, v: string) => set({ ...p, [k]: v })
  const buscaCep = async (cep: string) => {
    const d = cep.replace(/\D/g, '')
    if (d.length !== 8) return
    setBuscando(true)
    try {
      const r = await fetch(`https://viacep.com.br/ws/${d}/json/`).then(x => x.json())
      if (!r.erro) set({ ...p, cep: maskCep(cep), logradouro: r.logradouro || p.logradouro, bairro: r.bairro || p.bairro, cidade: r.localidade || p.cidade, uf: r.uf || p.uf })
    } catch { /* preenche à mão */ } finally { setBuscando(false) }
  }
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold text-slate-800 mb-1">{titulo}</legend>
      <Campo rotulo="Nome completo"><input className={CAMPO} value={p.nome} onChange={e => up('nome', e.target.value)} autoComplete="name" /></Campo>
      <div className="grid sm:grid-cols-3 gap-3">
        <Campo rotulo="Data de nascimento"><input className={CAMPO} type="date" value={p.nascimento} max={new Date().toISOString().slice(0, 10)} onChange={e => up('nascimento', e.target.value)} autoComplete="bday" /></Campo>
        <Campo rotulo="CPF"><input className={CAMPO} inputMode="numeric" value={p.cpf} onChange={e => up('cpf', maskCpf(e.target.value))} placeholder="000.000.000-00" /></Campo>
        <Campo rotulo="Telefone / WhatsApp"><input className={CAMPO} inputMode="tel" value={p.telefone} onChange={e => up('telefone', maskTel(e.target.value))} placeholder="(83) 99999-9999" autoComplete="tel" /></Campo>
      </div>
      <Campo rotulo="E-mail"><input className={CAMPO} type="email" value={p.email} onChange={e => up('email', e.target.value)} autoComplete="email" /></Campo>
      <div className="grid grid-cols-3 gap-3">
        <Campo rotulo={buscando ? 'CEP (buscando…)' : 'CEP'} className="col-span-1"><input className={CAMPO} inputMode="numeric" value={p.cep} onChange={e => { const v = maskCep(e.target.value); up('cep', v); if (v.length === 9) buscaCep(v) }} placeholder="00000-000" /></Campo>
        <Campo rotulo="Rua / Avenida" className="col-span-2"><input className={CAMPO} value={p.logradouro} onChange={e => up('logradouro', e.target.value)} /></Campo>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Campo rotulo="Número"><input className={CAMPO} value={p.numero} onChange={e => up('numero', e.target.value)} /></Campo>
        <Campo rotulo="Complemento" className="col-span-2"><input className={CAMPO} value={p.complemento} onChange={e => up('complemento', e.target.value)} /></Campo>
      </div>
      <div className="grid grid-cols-6 gap-3">
        <Campo rotulo="Bairro" className="col-span-6 sm:col-span-3"><input className={CAMPO} value={p.bairro} onChange={e => up('bairro', e.target.value)} /></Campo>
        <Campo rotulo="Cidade" className="col-span-4 sm:col-span-2"><input className={CAMPO} value={p.cidade} onChange={e => up('cidade', e.target.value)} /></Campo>
        <Campo rotulo="UF" className="col-span-2 sm:col-span-1"><input className={CAMPO} maxLength={2} value={p.uf} onChange={e => up('uf', e.target.value.toUpperCase())} /></Campo>
      </div>
    </fieldset>
  )
}

async function baixarPdf(matriculaId: string, numero: number) {
  const r = await fetch(FN_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: `Bearer ${ANON}` }, body: JSON.stringify({ action: 'pdf', matricula_id: matriculaId }) })
  if (!r.ok) throw new Error('Não foi possível baixar o PDF agora.')
  const url = URL.createObjectURL(await r.blob())
  const a = document.createElement('a'); a.href = url; a.download = `contrato-${numero}.pdf`; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export function MatriculaPublica() {
  const { slug } = useParams()
  const [busca] = useSearchParams()
  const retomarId = busca.get('m')
  const cand = busca.get('cand') ?? ''
  // link de polo: guarda o código (a pessoa pode recarregar ou voltar depois) e envia ao iniciar
  const polo = (() => {
    const k = `ficv_polo_${slug}`
    const v = (busca.get('polo') ?? '').toLowerCase().trim()
    try { if (v) localStorage.setItem(k, JSON.stringify({ v, t: Date.now() })); const g = JSON.parse(localStorage.getItem(k) ?? 'null'); return g && Date.now() - g.t < 30 * 864e5 ? String(g.v) : '' } catch { return v }
  })()
  const [oferta, setOferta] = useState<any>(null)
  const [ingresso, setIngresso] = useState<{ exige: boolean; aprovado: boolean }>({ exige: false, aprovado: false })
  const [polos, setPolos] = useState<PoloOpcao[]>([])
  const [poloEstudo, setPoloEstudo] = useState('')
  const [erroOferta, setErroOferta] = useState('')
  const [etapa, setEtapa] = useState<'dados' | 'contrato' | 'pronto' | 'pagamento' | 'confirmada'>('dados')
  const [aluno, setAluno] = useState<Pessoa>(VAZIA)
  const [eResp, setEResp] = useState(true)
  const [resp, setResp] = useState<Pessoa>(VAZIA)
  const [contrato, setContrato] = useState<{ matricula_id: string; numero: number; textos: string[]; hash: string; teste: boolean } | null>(null)
  const [aba, setAba] = useState(0)
  const [concordo, setConcordo] = useState(false)
  const [lido, setLido] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const caixa = useRef<HTMLDivElement>(null)
  const [pago, setPago] = useState<Concluido | null>(null)
  const [entrando, setEntrando] = useState(false)

  useEffect(() => {
    document.title = 'Matrícula · FICV'
    chamar({ action: 'polos' }).then(d => setPolos(d.polos ?? [])).catch(() => {})
    chamar({ action: 'oferta', slug, cand }).then(d => {
      setOferta(d.oferta); setIngresso({ exige: !!d.exige_ingresso, aprovado: !!d.candidato?.aprovado })
      if (d.candidato) setAluno(a => ({ ...a, nome: d.candidato.nome, cpf: maskCpf(d.candidato.cpf), email: d.candidato.email, telefone: maskTel(d.candidato.telefone), nascimento: d.candidato.nascimento ?? '' }))
    }).catch(e => setErroOferta(e.message))
    // link de "finalize sua matrícula": volta de onde parou
    if (retomarId) chamar({ action: 'retomar', matricula_id: retomarId }).then(d => {
      if (d.estado === 'aguardando_aceite') {
        setContrato(d); setAluno({ ...VAZIA, ...d.aluno }); setEResp(d.responsavel_e_aluno); if (d.responsavel) setResp({ ...VAZIA, ...d.responsavel }); setEtapa('contrato')
      } else if (d.estado === 'aguardando_pagamento') {
        setContrato({ matricula_id: retomarId, numero: d.numero, textos: [], hash: '', teste: false }); setEtapa('pagamento')
      } else if (d.estado === 'ativa') setErroOferta('Sua matrícula já está ativa. Acesse o Portal do Aluno.')
    }).catch(e => setErro(e.message))
  }, [slug, retomarId])

  const idadeAluno = idadeDe(aluno.nascimento)
  const menor = idadeAluno != null && idadeAluno < 18
  useEffect(() => { if (menor && eResp) setEResp(false) }, [menor, eResp])
  const seguir = async () => {
    setErro('')
    const idResp = idadeDe(resp.nascimento)
    if (polos.length && !poloEstudo) { setErro('Escolha o polo onde você vai estudar.'); window.scrollTo({ top: 0, behavior: 'smooth' }); return }
    if (idadeAluno == null) { setErro('Informe a data de nascimento do aluno.'); return }
    if (!eResp && idResp != null && idResp < 18) { setErro('O responsável financeiro precisa ter 18 anos ou mais.'); return }
    setOcupado(true)
    try {
      const d = await chamar({ action: 'iniciar', oferta_id: oferta.id, cand, aluno, responsavel: eResp ? null : resp, responsavel_e_aluno: eResp, base: window.location.origin, polo, polo_estudo: poloEstudo })
      if (d.ja_assinada) { setContrato({ matricula_id: d.matricula_id, numero: d.numero, textos: [], hash: '', teste: false }); setEtapa('pagamento'); return }
      setContrato(d); setEtapa('contrato'); setAba(0); setLido(false); setConcordo(false); window.scrollTo({ top: 0 })
    } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }
  const aceitar = async () => {
    if (!contrato) return
    setErro(''); setOcupado(true)
    try {
      await chamar({ action: 'aceitar', matricula_id: contrato.matricula_id, texto_hash: contrato.hash, concordo: true })
      setEtapa('pagamento'); window.scrollTo({ top: 0 })
    } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }
  const onScroll = () => { const el = caixa.current; if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 40) setLido(true) }
  useEffect(() => { setLido(false); caixa.current?.scrollTo({ top: 0 }) }, [aba])
  const passos = useMemo(() => ['Seus dados', 'Contrato', 'Pagamento', 'Concluído'], [])
  const idx = etapa === 'dados' ? 0 : etapa === 'contrato' ? 1 : etapa === 'pagamento' || etapa === 'pronto' ? 2 : 3
  const entrar = async (destino: string) => {
    if (!pago) return
    setErro(''); setEntrando(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: pago.acesso.usuario, password: pago.acesso.cpf })
      if (error) throw error
    } catch { /* cai na tela de login do Portal */ }
    window.location.href = destino
  }

  if (erroOferta) return <Casca><div className="bg-white rounded-2xl border border-slate-200 p-8 text-center"><p className="text-slate-700">{erroOferta}</p></div></Casca>
  if (!oferta) return <Casca><div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div></Casca>

  if (ingresso.exige && !ingresso.aprovado && !retomarId) return (
    <Casca titulo={oferta.nome}>
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
        <p className="font-semibold text-slate-900">Este curso tem processo seletivo</p>
        <p className="text-sm text-slate-600">Para se matricular, primeiro é preciso ser aprovado(a) com a nota do ENEM ou na redação do vestibular. É rápido e acontece online.</p>
        <a href={cand ? `/candidato/${cand}` : `/candidato/novo?oferta=${slug ?? ''}${polo ? `&polo=${polo}` : ''}`} className="inline-block rounded-lg px-5 py-3 text-sm font-semibold text-[#0d1431]" style={{ background: '#e9b64a' }}>{cand ? 'Ir para a área do candidato' : 'Começar o processo seletivo'}</a>
      </div>
    </Casca>
  )
  const sub = [oferta.semestre_letivo && `Semestre ${oferta.semestre_letivo}`, oferta.turno, oferta.valor_parcela != null && oferta.num_parcelas && `${oferta.num_parcelas}x de ${brl(oferta.valor_parcela)}`].filter(Boolean).join(' · ')
  return (
    <Casca titulo={oferta.nome} sub={sub}>
      <ol className="flex items-center gap-2 mb-5 text-xs">
        {passos.map((p, i) => (
          <li key={p} className={`flex items-center gap-1.5 ${i <= idx ? 'text-slate-900 font-semibold' : 'text-slate-400'}`}>
            <span className={`w-5 h-5 rounded-full grid place-items-center text-[11px] ${i < idx ? 'bg-emerald-600 text-white' : i === idx ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-500'}`}>{i < idx ? '✓' : i + 1}</span>{p}{i < 3 && <span className="w-4 sm:w-8 h-px bg-slate-300" />}
          </li>
        ))}
      </ol>

      {etapa === 'dados' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-6">
          {polos.length > 0 && <EscolhaPolo polos={polos} valor={poloEstudo} onChange={setPoloEstudo} cepInicial={aluno.cep} />}
          {polos.length > 0 && erro.startsWith('Escolha o polo') && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{erro}</p>}
          <FormPessoa titulo="Dados do aluno" p={aluno} set={setAluno} />
          <label className="flex items-start gap-2.5 text-sm text-slate-800"><input type="checkbox" className="mt-1" checked={eResp} disabled={menor} onChange={e => setEResp(e.target.checked)} /> Eu mesmo sou o responsável financeiro</label>
          {menor && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">Aluno menor de 18 anos: o responsável financeiro precisa ser um adulto. Preencha os dados dele abaixo.</p>}
          {!eResp && <FormPessoa titulo="Dados do responsável financeiro" p={resp} set={setResp} />}
          {erro && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{erro}</p>}
          <button onClick={seguir} disabled={ocupado} className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 text-white font-semibold px-6 py-3 disabled:opacity-60">
            {ocupado && <Loader2 className="w-4 h-4 animate-spin" />} Continuar para o contrato
          </button>
        </div>
      )}

      {etapa === 'contrato' && contrato && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
          {contrato.teste && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">Ambiente de teste: contrato ainda não publicado, sem valor jurídico.</p>}
          <div className="flex items-center gap-2 text-sm text-slate-700"><FileText className="w-4 h-4" /> Leia o contrato até o final. Matrícula nº <strong>{contrato.numero}</strong></div>
          <div className="flex gap-2 text-sm">
            {['Contrato', 'Anexo I (LGPD)'].map((t, i) => <button key={t} onClick={() => setAba(i)} className={`px-3 py-1.5 rounded-lg border ${aba === i ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-300 text-slate-700'}`}>{t}</button>)}
          </div>
          <div ref={caixa} onScroll={onScroll} className="h-[55vh] overflow-y-auto rounded-lg border border-slate-200 p-4 bg-white text-slate-900">
            <ContratoView texto={contrato.textos[aba] ?? ''} />
          </div>
          {!lido && <p className="text-xs text-slate-500">Role até o final de cada parte para liberar o aceite.</p>}
          <label className="flex items-start gap-2.5 text-sm text-slate-800">
            <input type="checkbox" className="mt-1" checked={concordo} disabled={!lido && !concordo} onChange={e => setConcordo(e.target.checked)} />
            Li e concordo com todas as cláusulas do contrato e do Anexo I, e reconheço este aceite eletrônico como minha assinatura.
          </label>
          {erro && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{erro}</p>}
          <div className="flex flex-col-reverse sm:flex-row gap-3">
            <button onClick={() => setEtapa('dados')} className="px-5 py-3 rounded-lg border border-slate-300 text-slate-700">Voltar e corrigir dados</button>
            <button onClick={aceitar} disabled={!concordo || ocupado} className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 text-white font-semibold px-6 py-3 disabled:opacity-50">
              {ocupado ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />} Aceitar e assinar
            </button>
          </div>
        </div>
      )}

      {etapa === 'pagamento' && contrato && (
        <>
          <div className="mb-3 flex items-center gap-2 text-sm text-emerald-700"><ShieldCheck className="w-4 h-4" /> Contrato assinado · matrícula nº {contrato.numero}</div>
          <PagamentoCielo matriculaId={contrato.matricula_id} onPago={r => { setPago(r); setEtapa('confirmada'); window.scrollTo({ top: 0 }) }} onIndisponivel={() => setEtapa('pronto')} />
        </>
      )}

      {etapa === 'confirmada' && contrato && pago && (
        <MatriculaConfirmada r={pago} numero={contrato.numero} entrando={entrando} erro={erro} onEntrar={entrar} onPdf={() => baixarPdf(contrato.matricula_id, contrato.numero).catch(e => setErro(e.message))} />
      )}

      {etapa === 'pronto' && contrato && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
          <h2 className="text-xl font-bold text-slate-900">Contrato assinado</h2>
          <p className="text-slate-600 text-sm">Matrícula nº {contrato.numero}. Baixe o PDF assinado, com o comprovante do aceite. Depois da confirmação do pagamento, seu acesso ao Portal do Aluno é liberado e o contrato fica lá, em Cadastro, para baixar quando quiser.</p>
          <button onClick={() => baixarPdf(contrato.matricula_id, contrato.numero).catch(e => setErro(e.message))} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 text-white font-semibold px-6 py-3"><Download className="w-4 h-4" /> Baixar contrato assinado (PDF)</button>
          {erro && <p className="text-sm text-red-600">{erro}</p>}
          <p className="text-xs text-slate-500">Falta o pagamento para confirmar a matrícula. Enviamos um e-mail com o link para voltar aqui quando quiser; se precisar de ajuda, nossa equipe fala com você pelo WhatsApp informado.</p>
        </div>
      )}
    </Casca>
  )
}

function Casca({ children, titulo, sub }: { children: React.ReactNode; titulo?: string; sub?: string }) {
  return <div className="min-h-dvh bg-slate-50 text-slate-900 [color-scheme:light]" style={{ ['--text-main' as any]: '#0f172a', ['--bg-card-hover' as any]: '#f1f5f9' }}><header style={{ background: '#0d1431' }}><div className="max-w-2xl mx-auto px-4 py-4 flex items-center justify-between"><img src="/ficv-logo-dourado.png" alt="Faculdade Internacional Cidade Viva" width={126} height={54} className="h-11 w-auto" /><span className="text-xs sm:text-sm" style={{ color: '#e9b64a' }}>Matrícula online</span></div>{titulo && <div className="max-w-2xl mx-auto px-4 pb-5"><p className="text-xs uppercase tracking-wide font-semibold" style={{ color: '#e9b64a' }}>Matrícula</p><h1 className="text-xl sm:text-2xl font-bold text-white">{titulo}</h1>{sub && <p className="text-sm mt-1" style={{ color: '#c7cde6' }}>{sub}</p>}</div>}<div style={{ height: 3, background: '#e9b64a' }} /></header><div className="max-w-2xl mx-auto px-4 py-6 sm:py-10">{children}</div><footer className="max-w-2xl mx-auto px-4 pb-10 text-center text-xs text-slate-500">Faculdade Internacional Cidade Viva · Ambiente seguro</footer></div>
}
