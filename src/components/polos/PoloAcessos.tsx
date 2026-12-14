// Logins do portal do polo, dentro do cadastro do polo (só admin).
import { useCallback, useEffect, useState } from "react"
import { Copy, KeyRound, Trash2, UserPlus } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { showError, showSuccess } from "@/utils/toast"
import { Btn, Inp } from "@/components/cpa/cpaUi"
import { copiar, dataBr } from "./polosUtil"

interface Acesso { user_id: string; nome: string; email: string; ativo: boolean; ultimo_acesso: string | null }

async function chamar(body: Record<string, unknown>) {
    const { data: { session } } = await supabase.auth.getSession()
    const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/polo-acesso`, {
        method: "POST", headers: { "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({ ...body, base: window.location.origin }),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error ?? "Erro")
    return d
}

export function PoloAcessos({ poloId }: { poloId: string }) {
    const [lista, setLista] = useState<Acesso[]>([])
    const [nome, setNome] = useState(""); const [email, setEmail] = useState("")
    const [ocupado, setOcupado] = useState(false)
    const [senha, setSenha] = useState<{ email: string; senha: string; enviado: boolean } | null>(null)
    const carregar = useCallback(() => chamar({ action: "listar", polo_id: poloId }).then((d) => setLista(d.usuarios)).catch((e) => showError(e.message)), [poloId])
    useEffect(() => { carregar() }, [carregar])
    const agir = async (fn: () => Promise<{ senha?: string; email_enviado?: boolean } | void>, email?: string) => {
        setOcupado(true)
        try { const r = await fn(); if (r && r.senha && email) setSenha({ email, senha: r.senha, enviado: !!r.email_enviado }); await carregar() } catch (e) { showError((e as Error).message) } finally { setOcupado(false) }
    }
    return (
        <div className="sm:col-span-2 mt-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-main)]">Acesso ao portal do polo</p>
            <p className="mb-2 text-xs text-[var(--text-muted)]">Cada pessoa do polo entra em <b>{window.location.origin}/polo</b> com e-mail e senha própria.</p>
            {lista.map((u) => (
                <div key={u.user_id} className={`mb-1 flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-card)] p-2 text-sm ${u.ativo ? "" : "opacity-60"}`}>
                    <span className="min-w-0 truncate">{u.nome} <span className="text-[var(--text-muted)]">· {u.email}{u.ultimo_acesso ? ` · último acesso ${dataBr(u.ultimo_acesso)}` : " · nunca entrou"}</span></span>
                    <span className="flex shrink-0 gap-1">
                        <button type="button" disabled={ocupado} className="p-1.5 text-primary" title="Gerar nova senha" aria-label="Gerar nova senha" onClick={() => agir(() => chamar({ action: "redefinir", user_id: u.user_id }), u.email)}><KeyRound className="h-4 w-4" /></button>
                        <button type="button" disabled={ocupado} className="px-1.5 text-xs text-primary" onClick={() => agir(() => chamar({ action: "ativar", user_id: u.user_id, ativo: !u.ativo }))}>{u.ativo ? "Bloquear" : "Liberar"}</button>
                        <button type="button" disabled={ocupado} className="p-1.5 text-red-500" title="Remover acesso" aria-label="Remover acesso" onClick={() => { if (window.confirm(`Remover o acesso de ${u.nome}?`)) agir(() => chamar({ action: "remover", user_id: u.user_id })) }}><Trash2 className="h-4 w-4" /></button>
                    </span>
                </div>
            ))}
            {!lista.length && <p className="text-xs text-[var(--text-muted)]">Ninguém com acesso ainda.</p>}
            <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <Inp placeholder="Nome da pessoa" value={nome} onChange={(e) => setNome(e.target.value)} />
                <Inp type="email" placeholder="E-mail de acesso" value={email} onChange={(e) => setEmail(e.target.value)} />
                <Btn size="sm" disabled={ocupado || !nome.trim() || !email.trim()} onClick={() => agir(async () => { const r = await chamar({ action: "criar", polo_id: poloId, nome, email }); setNome(""); setEmail(""); showSuccess("Acesso criado"); return { ...r, } }, email)}><UserPlus className="mr-1 inline h-3.5 w-3.5" />Criar acesso</Btn>
            </div>
            {senha && (
                <div className="mt-2 rounded-lg bg-amber-500/10 p-3 text-sm text-[var(--text-main)]">
                    Senha temporária de <b>{senha.email}</b>: <code className="rounded bg-[var(--bg-card)] px-1.5 py-0.5">{senha.senha}</code>
                    <button type="button" className="ml-2 inline-flex items-center gap-1 text-primary" onClick={async () => { (await copiar(senha.senha)) ? showSuccess("Copiada") : showError("Não foi possível copiar") }}><Copy className="h-3.5 w-3.5" />Copiar</button>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">{senha.enviado ? "Também enviada por e-mail." : "O e-mail não foi enviado (Resend não configurada ou falhou): passe a senha à pessoa por outro canal."} Ela só aparece agora; a pessoa troca no primeiro acesso.</p>
                </div>
            )}
        </div>
    )
}
