// Portal do polo com login próprio (/polo): e-mail e senha, painel, dados de repasse e materiais.
import { useCallback, useEffect, useState } from "react"
import { LogOut } from "lucide-react"
import type { Session } from "@supabase/supabase-js"
import { poloSupabase as supabase } from "./poloClient"
import { PoloDados, PoloVista } from "./PoloVista"

const CAIXA = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#e9b64a]"
const BOTAO = "rounded-lg bg-[#0d1431] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"

function Moldura({ children }: { children: React.ReactNode }) {
    return <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-4"><div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-sm"><div className="flex justify-center bg-[#0d1431] px-6 py-5"><img src="/email/logo-ficv.png" alt="Faculdade Internacional Cidade Viva" className="h-14 w-auto" /></div><div className="p-6">{children}</div></div></div>
}

const FN_SENHA = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/polo-senha`
async function chamarSenha(body: Record<string, unknown>) {
    const k = import.meta.env.VITE_SUPABASE_ANON_KEY as string
    const r = await fetch(FN_SENHA, { method: "POST", headers: { "Content-Type": "application/json", apikey: k, Authorization: `Bearer ${k}` }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error ?? "Erro")
    return d
}

function EsqueciSenha({ onVoltar }: { onVoltar: () => void }) {
    const [email, setEmail] = useState(""); const [ocupado, setOcupado] = useState(false); const [enviado, setEnviado] = useState(false); const [erro, setErro] = useState("")
    const enviar = async (e: React.FormEvent) => {
        e.preventDefault(); setErro(""); setOcupado(true)
        try { await chamarSenha({ action: "pedir", email, base: window.location.origin }); setEnviado(true) } catch (x) { setErro((x as Error).message) } finally { setOcupado(false) }
    }
    return (
        <Moldura>
            <h1 className="mb-1 text-xl font-semibold text-slate-800">Esqueci minha senha</h1>
            {enviado ? <p className="my-4 text-sm text-slate-600">Se este e-mail tiver acesso ao portal, enviamos um link para escolher uma nova senha. Ele vale por 1 hora. Confira também o spam.</p> : (
                <form onSubmit={enviar} className="mt-3 space-y-3">
                    <p className="text-sm text-slate-500">Informe o e-mail do seu acesso e enviaremos um link.</p>
                    <input className={CAIXA} type="email" placeholder="Seu e-mail" value={email} onChange={(e) => setEmail(e.target.value)} required />
                    {erro && <p className="text-sm text-red-600">{erro}</p>}
                    <button className={`${BOTAO} w-full`} disabled={ocupado}>{ocupado ? "Enviando…" : "Enviar link"}</button>
                </form>
            )}
            <button type="button" className="mt-4 text-sm text-slate-600 underline" onClick={onVoltar}>Voltar para o login</button>
        </Moldura>
    )
}

function NovaSenhaPorLink({ token, onFim }: { token: string; onFim: () => void }) {
    const [a, setA] = useState(""); const [b, setB] = useState(""); const [erro, setErro] = useState(""); const [ocupado, setOcupado] = useState(false); const [ok, setOk] = useState(false)
    const salvar = async (e: React.FormEvent) => {
        e.preventDefault(); setErro("")
        if (a.length < 8) return setErro("Use pelo menos 8 caracteres.")
        if (a !== b) return setErro("As senhas não são iguais.")
        setOcupado(true)
        try { await chamarSenha({ action: "redefinir", token, senha: a }); setOk(true) } catch (x) { setErro((x as Error).message) } finally { setOcupado(false) }
    }
    return (
        <Moldura>
            <h1 className="mb-3 text-xl font-semibold text-slate-800">Escolha uma nova senha</h1>
            {ok ? <><p className="mb-4 text-sm text-slate-600">Senha alterada. Já pode entrar.</p><button className={`${BOTAO} w-full`} onClick={onFim}>Ir para o login</button></> : (
                <form onSubmit={salvar} className="space-y-3">
                    <input className={CAIXA} type="password" autoComplete="new-password" placeholder="Nova senha (mín. 8 caracteres)" value={a} onChange={(e) => setA(e.target.value)} />
                    <input className={CAIXA} type="password" autoComplete="new-password" placeholder="Repita a nova senha" value={b} onChange={(e) => setB(e.target.value)} />
                    {erro && <p className="text-sm text-red-600">{erro}</p>}
                    <button className={`${BOTAO} w-full`} disabled={ocupado}>{ocupado ? "Salvando…" : "Salvar senha"}</button>
                </form>
            )}
        </Moldura>
    )
}

function Login({ onEsqueci }: { onEsqueci: () => void }) {
    const [email, setEmail] = useState(""); const [senha, setSenha] = useState(""); const [erro, setErro] = useState(""); const [ocupado, setOcupado] = useState(false)
    const entrar = async (e: React.FormEvent) => {
        e.preventDefault(); setErro(""); setOcupado(true)
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha })
        setOcupado(false)
        if (error) setErro("E-mail ou senha incorretos.")
    }
    return (
        <Moldura>
            <p className="text-xs uppercase tracking-widest text-[#b8892a]">Portal do polo</p>
            <h1 className="mb-4 text-xl font-semibold text-slate-800">Entrar</h1>
            <form onSubmit={entrar} className="space-y-3">
                <input className={CAIXA} type="email" autoComplete="username" placeholder="Seu e-mail" value={email} onChange={(e) => setEmail(e.target.value)} required />
                <input className={CAIXA} type="password" autoComplete="current-password" placeholder="Senha" value={senha} onChange={(e) => setSenha(e.target.value)} required />
                {erro && <p className="text-sm text-red-600">{erro}</p>}
                <button className={`${BOTAO} w-full`} disabled={ocupado}>{ocupado ? "Entrando…" : "Entrar"}</button>
            </form>
            <button type="button" className="mt-4 text-sm text-slate-600 underline" onClick={onEsqueci}>Esqueci minha senha</button>
            <p className="mt-2 text-xs text-slate-500">Ainda não tem acesso? Peça à equipe da FICV.</p>
        </Moldura>
    )
}

function TrocarSenha({ onOk }: { onOk: () => void }) {
    const [a, setA] = useState(""); const [b, setB] = useState(""); const [erro, setErro] = useState(""); const [ocupado, setOcupado] = useState(false)
    const salvar = async (e: React.FormEvent) => {
        e.preventDefault(); setErro("")
        if (a.length < 8) return setErro("Use pelo menos 8 caracteres.")
        if (a !== b) return setErro("As senhas não são iguais.")
        setOcupado(true)
        const { error } = await supabase.auth.updateUser({ password: a, data: { must_change: false } })
        setOcupado(false)
        if (error) return setErro(error.message)
        onOk()
    }
    return (
        <Moldura>
            <h1 className="mb-1 text-xl font-semibold text-slate-800">Escolha sua senha</h1>
            <p className="mb-4 text-sm text-slate-500">A senha temporária vale só para o primeiro acesso.</p>
            <form onSubmit={salvar} className="space-y-3">
                <input className={CAIXA} type="password" autoComplete="new-password" placeholder="Nova senha (mín. 8 caracteres)" value={a} onChange={(e) => setA(e.target.value)} />
                <input className={CAIXA} type="password" autoComplete="new-password" placeholder="Repita a nova senha" value={b} onChange={(e) => setB(e.target.value)} />
                {erro && <p className="text-sm text-red-600">{erro}</p>}
                <button className={`${BOTAO} w-full`} disabled={ocupado}>{ocupado ? "Salvando…" : "Salvar e entrar"}</button>
            </form>
        </Moldura>
    )
}

function DadosRepasse({ d, onSalvo }: { d: PoloDados; onSalvo: () => void }) {
    const [f, setF] = useState({ pix: d.polo.pix_chave ?? "", banco: d.polo.banco ?? "", agencia: d.polo.agencia ?? "", conta: d.polo.conta ?? "" })
    const [msg, setMsg] = useState(""); const [ocupado, setOcupado] = useState(false)
    const salvar = async () => {
        setOcupado(true); setMsg("")
        const { error } = await supabase.rpc("polo_meus_dados_salvar", { p_pix: f.pix, p_banco: f.banco, p_agencia: f.agencia, p_conta: f.conta })
        setOcupado(false)
        if (error) return setMsg("Não foi possível salvar.")
        setMsg("Dados salvos."); onSalvo()
    }
    return (
        <section>
            <h2 className="mb-1 text-lg font-semibold">Onde você recebe</h2>
            <p className="mb-3 text-sm text-slate-500">O repasse das comissões aprovadas é feito para estes dados.{d.polo.repasse_dias ? ` Prazo: ${d.polo.repasse_dias} dias após a aprovação.` : ""}</p>
            <div className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-4">
                <input className={`${CAIXA} sm:col-span-4`} placeholder="Chave Pix (CPF, CNPJ, e-mail, telefone ou aleatória)" value={f.pix} onChange={(e) => setF({ ...f, pix: e.target.value })} />
                <input className={CAIXA} placeholder="Banco" value={f.banco} onChange={(e) => setF({ ...f, banco: e.target.value })} />
                <input className={CAIXA} placeholder="Agência" value={f.agencia} onChange={(e) => setF({ ...f, agencia: e.target.value })} />
                <input className={CAIXA} placeholder="Conta" value={f.conta} onChange={(e) => setF({ ...f, conta: e.target.value })} />
                <div className="flex items-center gap-3"><button className={BOTAO} disabled={ocupado} onClick={salvar}>{ocupado ? "Salvando…" : "Salvar"}</button>{msg && <span className="text-sm text-slate-600">{msg}</span>}</div>
            </div>
        </section>
    )
}

function Painel({ session }: { session: Session }) {
    const [d, setD] = useState<PoloDados | null>(null); const [erro, setErro] = useState("")
    const carregar = useCallback(async () => {
        const { data, error } = await supabase.rpc("polo_meu_painel")
        if (error) return setErro(/SEM_ACESSO/.test(error.message) ? "Esta conta não tem acesso a nenhum polo ativo. Fale com a equipe da FICV." : "Não foi possível carregar o painel.")
        setD(data as PoloDados)
    }, [])
    useEffect(() => { carregar() }, [carregar])
    const sair = <button onClick={() => supabase.auth.signOut()} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white hover:bg-white/20"><LogOut className="h-3.5 w-3.5" />Sair</button>
    if (erro) return <Moldura><p className="mb-2 text-sm text-slate-700">{erro}</p><p className="mb-4 text-xs text-slate-500">Conta: {session.user.email}</p><button className={BOTAO} onClick={() => supabase.auth.signOut()}>Sair</button></Moldura>
    if (!d) return <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-slate-500">Carregando…</div>
    return <PoloVista d={d} topo={sair} extra={<DadosRepasse d={d} onSalvo={carregar} />} onBaixar={(id) => { supabase.rpc("polo_meu_baixar", { p_material: id }).then(() => {}) }} />
}

export function PoloPortal() {
    const [session, setSession] = useState<Session | null | undefined>(undefined)
    const [trocou, setTrocou] = useState(false)
    const [tela, setTela] = useState<"login" | "esqueci">("login")
    const [token, setToken] = useState(() => new URLSearchParams(window.location.search).get("redefinir") ?? "")
    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => setSession(data.session))
        const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
        return () => sub.subscription.unsubscribe()
    }, [])
    if (token) return <NovaSenhaPorLink token={token} onFim={() => { setToken(""); window.history.replaceState(null, "", "/polo"); supabase.auth.signOut() }} />
    if (session === undefined) return <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-slate-500">Carregando…</div>
    if (!session) return tela === "esqueci" ? <EsqueciSenha onVoltar={() => setTela("login")} /> : <Login onEsqueci={() => setTela("esqueci")} />
    if (session.user.user_metadata?.must_change && !trocou) return <TrocarSenha onOk={() => setTrocou(true)} />
    return <Painel session={session} />
}
