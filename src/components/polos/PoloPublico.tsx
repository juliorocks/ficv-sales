// Página privada do polo por link (/polo/:token), sem login: o acesso é o token do link.
import { useEffect, useState } from "react"
import { useParams } from "react-router-dom"
import { PoloDados, PoloVista } from "./PoloVista"

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/polo-publico`
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string
async function chamar(body: Record<string, unknown>) {
    const r = await fetch(FN_URL, { method: "POST", headers: { "Content-Type": "application/json", apikey: ANON, Authorization: `Bearer ${ANON}` }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error ?? "Erro ao carregar")
    return d
}

export function PoloPublico() {
    const { token = "" } = useParams()
    const [d, setD] = useState<PoloDados | null>(null)
    const [erro, setErro] = useState("")
    useEffect(() => { chamar({ action: "painel", token }).then(setD).catch((e) => setErro(e.message)) }, [token])
    if (erro) return <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-6 text-center text-slate-700">{erro}</div>
    if (!d) return <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-slate-500">Carregando…</div>
    return <PoloVista d={d} onBaixar={(id) => { chamar({ action: "baixar", token, material_id: id }).catch(() => {}) }} />
}
