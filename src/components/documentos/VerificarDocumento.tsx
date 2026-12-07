/** Página pública /verificar/:codigo: confere se um documento (histórico, certificado, declaração, contrato) foi mesmo emitido pela FICV. Fala só com documento-verificar. */
import React, { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CheckCircle2, Loader2, Search, ShieldAlert, XCircle } from 'lucide-react'

type Resp = { encontrado: boolean; codigo?: string; tipo_nome?: string; aluno_nome?: string; curso?: string | null; emitido_em?: string; hash?: string; integro?: boolean; revogado?: boolean }

async function verificar(codigo: string): Promise<Resp> {
  const anon = import.meta.env.VITE_SUPABASE_ANON_KEY
  const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/documento-verificar`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: anon, Authorization: `Bearer ${anon}` }, body: JSON.stringify({ codigo }) })
  return r.json()
}

export function VerificarDocumento() {
  const { codigo } = useParams()
  const nav = useNavigate()
  const [entrada, setEntrada] = useState(codigo ?? '')
  const [res, setRes] = useState<Resp | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState(false)

  useEffect(() => {
    if (!codigo) { setRes(null); return }
    setCarregando(true); setErro(false)
    verificar(codigo).then(setRes).catch(() => setErro(true)).finally(() => setCarregando(false))
  }, [codigo])

  const ok = res?.encontrado && res.integro && !res.revogado
  return (
    <div className="min-h-dvh bg-[#f4f5f7] px-4 py-8 text-[#1a1a2e]">
      <div className="mx-auto max-w-xl space-y-5">
        <div className="text-center">
          <img src="/email/logo-ficv.png" alt="FICV" className="mx-auto h-14" />
          <h1 className="mt-3 text-xl font-semibold">Verificação de documento</h1>
          <p className="text-sm text-[#555]">Confira se um documento foi realmente emitido pela Faculdade Internacional Cidade Viva.</p>
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const c = entrada.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length === 12) nav(`/verificar/${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}`) }}>
          <input value={entrada} onChange={(e) => setEntrada(e.target.value)} placeholder="Código do documento (XXXX-XXXX-XXXX)" className="min-w-0 flex-1 rounded-xl border border-[#d0d3da] bg-white px-4 py-3 text-sm uppercase tracking-wider" />
          <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-[#1a1a2e] px-4 py-3 text-sm font-medium text-white"><Search className="h-4 w-4" />Verificar</button>
        </form>
        {carregando && <p className="flex items-center justify-center gap-2 text-sm text-[#555]"><Loader2 className="h-4 w-4 animate-spin" />Verificando…</p>}
        {erro && <p className="text-center text-sm text-red-600">Não foi possível verificar agora. Tente de novo.</p>}
        {res && !carregando && (
          res.encontrado ? (
            <div className={`space-y-3 rounded-2xl border p-5 ${ok ? 'border-emerald-300 bg-emerald-50' : 'border-red-300 bg-red-50'}`}>
              <div className="flex items-center gap-2">
                {ok ? <CheckCircle2 className="h-6 w-6 text-emerald-600" /> : <ShieldAlert className="h-6 w-6 text-red-600" />}
                <p className="font-semibold">{ok ? 'Documento autêntico' : res.revogado ? 'Documento REVOGADO: não tem validade' : 'Documento com problema de integridade: não use'}</p>
              </div>
              <dl className="space-y-1.5 text-sm">
                <Linha r="Documento" v={res.tipo_nome} /><Linha r="Aluno(a)" v={res.aluno_nome} /><Linha r="Curso" v={res.curso} />
                <Linha r="Emitido em" v={res.emitido_em ? new Date(res.emitido_em).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' }) : null} />
                <Linha r="Código" v={res.codigo} />
              </dl>
              <p className="break-all text-[11px] text-[#555]">Hash SHA-256: {res.hash}</p>
              <p className="text-xs text-[#555]">Compare o nome e o código com o documento que você recebeu. Notas e dados pessoais não são exibidos aqui.</p>
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-5"><XCircle className="mt-0.5 h-6 w-6 shrink-0 text-red-600" /><div><p className="font-semibold">Documento não encontrado</p><p className="text-sm text-[#555]">Não há emissão com esse código. Confira se digitou certo; se o documento tem outro código, desconfie dele.</p></div></div>
          )
        )}
      </div>
    </div>
  )
}

const Linha = ({ r, v }: { r: string; v?: string | null }) => <div className="flex justify-between gap-4"><dt className="text-[#555]">{r}</dt><dd className="text-right font-medium">{v || '—'}</dd></div>
