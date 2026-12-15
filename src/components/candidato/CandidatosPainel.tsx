// Menu "Candidatos": quem se inscreveu, quem fez/ não fez a prova, notas, decisão do ENEM, banco de temas e configurações. Só admin.
import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Loader2, Plus, RefreshCw, Search, Trash2, X } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { withTimeout } from "@/utils/withTimeout"
import { showError, showSuccess } from "@/utils/toast"

type Aba = "candidatos" | "temas" | "config"
const INPUT = "w-full rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)]"
const BTN = "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-50"
const fmt = (d?: string | null) => d ? new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—"
const STATUS: Record<string, string> = { inscrito: "Inscrito", aguardando_resultado: "Aguardando resultado", aprovado: "Aprovado", reprovado: "Reprovado" }
const COR: Record<string, string> = { inscrito: "bg-slate-500/15 text-slate-500", aguardando_resultado: "bg-sky-500/15 text-sky-600", aprovado: "bg-emerald-500/15 text-emerald-600", reprovado: "bg-red-500/15 text-red-600" }

async function chamarAdmin(body: Record<string, unknown>) {
    const { data: { session } } = await supabase.auth.getSession()
    const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/candidato-api`, { method: "POST", headers: { "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${session?.access_token}` }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error ?? "Falha na chamada.")
    return d
}

export function CandidatosPainel() {
    const [aba, setAba] = useState<Aba>("candidatos")
    const ABAS: [Aba, string][] = [["candidatos", "Candidatos"], ["temas", "Temas da redação"], ["config", "Configurações"]]
    return (
        <div className="space-y-5">
            <div>
                <h2 className="text-xl font-semibold text-[var(--text-main)]">Candidatos</h2>
                <p className="text-sm text-[var(--text-muted)]">Pré-matrícula e processo seletivo: ENEM (conferência do comprovante) ou vestibular (redação corrigida por IA).</p>
            </div>
            <div role="tablist" className="flex gap-1 border-b border-[var(--border)]">
                {ABAS.map(([k, n]) => <button key={k} role="tab" aria-selected={aba === k} onClick={() => setAba(k)} className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${aba === k ? "border-[var(--accent,#e9b64a)] text-[var(--text-main)]" : "border-transparent text-[var(--text-muted)]"}`}>{n}</button>)}
            </div>
            {aba === "candidatos" && <Lista />}
            {aba === "temas" && <Temas />}
            {aba === "config" && <Config />}
        </div>
    )
}

function Lista() {
    const qc = useQueryClient()
    const [q, setQ] = useState("")
    const [filtro, setFiltro] = useState("")
    const [aberto, setAberto] = useState<any>(null)
    const { data, isLoading } = useQuery({
        queryKey: ["cand-lista"], refetchInterval: 30_000,
        queryFn: async () => {
            const { data, error } = await withTimeout(supabase.from("cand_candidatos").select("*, cand_redacoes(id,status,nota,resultado,iniciada_em,enviada_em,tema_titulo,motivo_abandono)").order("criado_em", { ascending: false }).limit(500), 15000, "Candidatos")
            if (error) throw error
            return data as any[]
        },
    })
    const lista = (data ?? []).filter(c => (!filtro || c.status === filtro || (filtro === "enem_pendente" && c.enem_status === "em_analise") || (filtro === "sem_prova" && !c.forma_ingresso)) && (!q || `${c.nome} ${c.cpf} ${c.email}`.toLowerCase().includes(q.toLowerCase())))
    const total = (data ?? []).length
    const cont = (f: (c: any) => boolean) => (data ?? []).filter(f).length
    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[["Inscritos", total], ["Sem escolha de ingresso", cont(c => !c.forma_ingresso)], ["Aguardando resultado", cont(c => c.status === "aguardando_resultado")], ["ENEM p/ conferir", cont(c => c.enem_status === "em_analise")], ["Aprovados", cont(c => c.status === "aprovado")]].map(([n, v]) => (
                    <div key={n as string} className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-3"><p className="text-xs text-[var(--text-muted)]">{n}</p><p className="text-2xl font-semibold text-[var(--text-main)]">{v}</p></div>
                ))}
            </div>
            <div className="flex gap-2 flex-wrap">
                <div className="relative flex-1 min-w-[200px]"><Search className="h-4 w-4 absolute left-3 top-2.5 text-[var(--text-muted)]" /><input className={`${INPUT} pl-9`} placeholder="Buscar por nome, CPF ou e-mail" value={q} onChange={e => setQ(e.target.value)} /></div>
                <select className={`${INPUT} !w-auto`} value={filtro} onChange={e => setFiltro(e.target.value)}>
                    <option value="">Todos</option><option value="inscrito">Inscritos</option><option value="sem_prova">Sem escolha de ingresso</option><option value="aguardando_resultado">Aguardando resultado</option><option value="enem_pendente">ENEM a conferir</option><option value="aprovado">Aprovados</option><option value="reprovado">Reprovados</option>
                </select>
            </div>
            {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : (
                <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--bg-card)]">
                    <table className="w-full text-sm">
                        <thead><tr className="text-left text-xs text-[var(--text-muted)] border-b border-[var(--border)]"><th className="p-3">Candidato</th><th className="p-3">Ingresso</th><th className="p-3">Situação</th><th className="p-3">Redações</th><th className="p-3">Inscrição</th></tr></thead>
                        <tbody>
                            {lista.map(c => {
                                const reds = (c.cand_redacoes ?? []) as any[]
                                const ult = [...reds].sort((a, b) => (b.iniciada_em ?? "").localeCompare(a.iniciada_em ?? ""))[0]
                                return (
                                    <tr key={c.id} onClick={() => setAberto(c)} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--bg-card-hover)] cursor-pointer">
                                        <td className="p-3"><p className="font-medium text-[var(--text-main)]">{c.nome}</p><p className="text-xs text-[var(--text-muted)]">{c.email} · {c.telefone}</p></td>
                                        <td className="p-3">{c.forma_ingresso === "enem" ? `ENEM${c.enem_media ? ` (${c.enem_media})` : ""}` : c.forma_ingresso === "vestibular" ? "Vestibular" : "—"}{c.enem_status === "em_analise" && <span className="ml-1 text-xs text-amber-600">a conferir</span>}</td>
                                        <td className="p-3"><span className={`rounded-full px-2 py-0.5 text-xs ${COR[c.status] ?? ""}`}>{STATUS[c.status] ?? c.status}</span></td>
                                        <td className="p-3 text-xs">{reds.length ? `${reds.length} · última: ${ult?.status === "corrigida" ? `${Number(ult.nota).toFixed(1)}` : ult?.status}` : "—"}</td>
                                        <td className="p-3 text-xs text-[var(--text-muted)]">{fmt(c.criado_em)}</td>
                                    </tr>
                                )
                            })}
                            {!lista.length && <tr><td colSpan={5} className="p-6 text-center text-[var(--text-muted)]">Nenhum candidato.</td></tr>}
                        </tbody>
                    </table>
                </div>
            )}
            {aberto && <Detalhe c={aberto} onFechar={() => { setAberto(null); qc.invalidateQueries({ queryKey: ["cand-lista"] }) }} />}
        </div>
    )
}

function Detalhe({ c, onFechar }: { c: any; onFechar: () => void }) {
    const [cand, setCand] = useState(c)
    const [obs, setObs] = useState(c.enem_obs ?? "")
    const { data: reds, refetch } = useQuery({
        queryKey: ["cand-reds", c.id],
        queryFn: async () => (await supabase.from("cand_redacoes").select("*").eq("candidato_id", c.id).order("iniciada_em", { ascending: false })).data ?? [],
    })
    const abrirArquivo = async () => {
        const { data, error } = await supabase.storage.from("candidatos").createSignedUrl(cand.enem_arquivo, 300)
        if (error || !data) return showError("Não foi possível abrir o arquivo.")
        window.open(data.signedUrl, "_blank", "noopener")
    }
    const decidirEnem = useMutation({
        mutationFn: async (status: "aprovado" | "reprovado") => {
            await supabase.auth.getSession()
            const novo: any = { enem_status: status, enem_obs: obs || null, atualizado_em: new Date().toISOString() }
            if (status === "aprovado") { novo.status = "aprovado"; novo.aprovado_em = new Date().toISOString() }
            const { data, error } = await supabase.from("cand_candidatos").update(novo).eq("id", c.id).select().single()
            if (error || !data) throw new Error("Não foi possível salvar.")
            setCand(data)
        },
        onSuccess: () => showSuccess("Decisão registrada."), onError: (e: any) => showError(e.message),
    })
    const decidirManual = useMutation({
        mutationFn: async (status: "aprovado" | "reprovado" | "inscrito") => {
            await supabase.auth.getSession()
            const { data, error } = await supabase.from("cand_candidatos").update({ status, aprovado_em: status === "aprovado" ? new Date().toISOString() : null, atualizado_em: new Date().toISOString() }).eq("id", c.id).select().single()
            if (error || !data) throw new Error("Não foi possível salvar.")
            setCand(data)
        },
        onSuccess: () => showSuccess("Situação alterada."), onError: (e: any) => showError(e.message),
    })
    const corrigir = useMutation({
        mutationFn: (id: string) => chamarAdmin({ action: "admin_corrigir", redacao_id: id }),
        onSuccess: () => { showSuccess("Redação corrigida de novo."); refetch() }, onError: (e: any) => showError(e.message),
    })
    return (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center overflow-y-auto p-4" onClick={onFechar}>
            <div className="w-full max-w-3xl rounded-2xl bg-[var(--bg-card-hover)] p-5 space-y-4 my-6" onClick={e => e.stopPropagation()}>
                <div className="flex items-start justify-between gap-3">
                    <div><h3 className="text-lg font-semibold text-[var(--text-main)]">{cand.nome}</h3><p className="text-xs text-[var(--text-muted)]">CPF {cand.cpf} · {cand.email} · {cand.telefone}{cand.polo_codigo ? ` · polo ${cand.polo_codigo}` : ""}{cand.oferta_slug ? ` · oferta ${cand.oferta_slug}` : ""}</p></div>
                    <button onClick={onFechar} aria-label="Fechar"><X className="h-5 w-5" /></button>
                </div>
                <div className="flex items-center gap-2 flex-wrap text-sm">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${COR[cand.status] ?? ""}`}>{STATUS[cand.status] ?? cand.status}</span>
                    <span className="text-[var(--text-muted)]">Decisão manual:</span>
                    <button className={`${BTN} bg-emerald-600 text-white`} onClick={() => confirm("Aprovar este candidato manualmente?") && decidirManual.mutate("aprovado")}>Aprovar</button>
                    <button className={`${BTN} bg-red-600 text-white`} onClick={() => confirm("Reprovar este candidato?") && decidirManual.mutate("reprovado")}>Reprovar</button>
                    <button className={`${BTN} border border-[var(--border)]`} onClick={() => decidirManual.mutate("inscrito")}>Voltar a inscrito</button>
                </div>
                {cand.enem_arquivo && (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4 space-y-2">
                        <p className="font-medium text-[var(--text-main)]">ENEM · média {cand.enem_media} · {cand.enem_ano} <span className="text-xs text-[var(--text-muted)]">(mínimo configurado: ver Configurações)</span></p>
                        <p className="text-xs">Situação: {cand.enem_status === "em_analise" ? "a conferir" : cand.enem_status}</p>
                        <button className={`${BTN} border border-[var(--border)]`} onClick={abrirArquivo}>Abrir comprovante</button>
                        <input className={INPUT} placeholder="Observação para o candidato (opcional)" value={obs} onChange={e => setObs(e.target.value)} />
                        <div className="flex gap-2"><button className={`${BTN} bg-emerald-600 text-white`} onClick={() => decidirEnem.mutate("aprovado")}>Aprovar nota</button><button className={`${BTN} bg-red-600 text-white`} onClick={() => decidirEnem.mutate("reprovado")}>Reprovar nota</button></div>
                    </div>
                )}
                <div className="space-y-3">
                    <p className="font-medium text-[var(--text-main)]">Redações ({reds?.length ?? 0})</p>
                    {(reds ?? []).map((r: any) => (
                        <div key={r.id} className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4 space-y-2 text-sm">
                            <div className="flex items-center justify-between gap-2 flex-wrap"><p className="font-medium text-[var(--text-main)]">{r.tema_titulo}</p><span className="text-xs text-[var(--text-muted)]">{r.status}{r.nota != null ? ` · nota ${Number(r.nota).toFixed(1)} · ${r.resultado}` : ""}</span></div>
                            <p className="text-xs text-[var(--text-muted)]">Início {fmt(r.iniciada_em)} · envio {fmt(r.enviada_em)} · aviso ao candidato {fmt(r.notificado_em)}{r.motivo_abandono ? ` · motivo: ${r.motivo_abandono}` : ""}</p>
                            {r.competencias && <ul className="text-xs list-disc pl-5">{(r.competencias as any[]).map(k => <li key={k.id}><b>{k.nome}</b>: {k.nota} — {k.comentario}</li>)}</ul>}
                            {r.parecer && <p className="text-xs"><b>Parecer:</b> {r.parecer}</p>}
                            {r.notificacao?.envio && <p className="text-xs text-[var(--text-muted)]">Envio: e-mail {String(r.notificacao.envio.email)} · WhatsApp {String(r.notificacao.envio.whatsapp)}</p>}
                            {r.texto && <details><summary className="cursor-pointer text-xs">Ver texto ({r.caracteres} caracteres)</summary><p className="whitespace-pre-wrap mt-2 text-[13px]">{r.texto}</p></details>}
                            {r.texto && ["corrigida", "erro", "enviada"].includes(r.status) && <button className={`${BTN} border border-[var(--border)]`} disabled={corrigir.isPending} onClick={() => corrigir.mutate(r.id)}>{corrigir.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}Corrigir de novo</button>}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

function Temas() {
    const qc = useQueryClient()
    const [t, setT] = useState({ titulo: "", proposta: "" })
    const { data } = useQuery({ queryKey: ["cand-temas"], queryFn: async () => (await supabase.from("cand_temas").select("*").order("id")).data ?? [] })
    const add = useMutation({
        mutationFn: async () => { await supabase.auth.getSession(); const { data, error } = await supabase.from("cand_temas").insert({ titulo: t.titulo.trim(), proposta: t.proposta.trim() || null }).select(); if (error || !data?.length) throw new Error("Não foi possível salvar o tema.") },
        onSuccess: () => { setT({ titulo: "", proposta: "" }); qc.invalidateQueries({ queryKey: ["cand-temas"] }) }, onError: (e: any) => showError(e.message),
    })
    const alt = useMutation({
        mutationFn: async (p: { id: number; ativo?: boolean; excluir?: boolean }) => {
            await supabase.auth.getSession()
            const r = p.excluir ? await supabase.from("cand_temas").delete().eq("id", p.id).select() : await supabase.from("cand_temas").update({ ativo: p.ativo }).eq("id", p.id).select()
            if (r.error || !r.data?.length) throw new Error("Não foi possível alterar.")
        },
        onSuccess: () => qc.invalidateQueries({ queryKey: ["cand-temas"] }), onError: (e: any) => showError(e.message),
    })
    return (
        <div className="space-y-4">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4 space-y-2">
                <p className="font-medium text-[var(--text-main)]">Novo tema</p>
                <input className={INPUT} placeholder="Título do tema (evite assuntos polêmicos)" value={t.titulo} onChange={e => setT(x => ({ ...x, titulo: e.target.value }))} />
                <textarea className={INPUT} rows={2} placeholder="Texto de apoio / proposta mostrado ao candidato" value={t.proposta} onChange={e => setT(x => ({ ...x, proposta: e.target.value }))} />
                <button className={`${BTN} bg-[#e9b64a] text-[#0d1431]`} disabled={t.titulo.trim().length < 5 || add.isPending} onClick={() => add.mutate()}><Plus className="h-4 w-4" />Adicionar</button>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] divide-y divide-[var(--border)]">
                {(data ?? []).map((x: any) => (
                    <div key={x.id} className="p-3 flex items-start gap-3">
                        <div className="flex-1 min-w-0"><p className={`text-sm font-medium ${x.ativo ? "text-[var(--text-main)]" : "text-[var(--text-muted)] line-through"}`}>{x.titulo}</p>{x.proposta && <p className="text-xs text-[var(--text-muted)]">{x.proposta}</p>}<p className="text-[11px] text-[var(--text-muted)]">sorteado {x.usos}×</p></div>
                        <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={x.ativo} onChange={e => alt.mutate({ id: x.id, ativo: e.target.checked })} />ativo</label>
                        <button aria-label="Excluir" onClick={() => confirm("Excluir este tema?") && alt.mutate({ id: x.id, excluir: true })}><Trash2 className="h-4 w-4 text-red-500" /></button>
                    </div>
                ))}
            </div>
        </div>
    )
}

function Config() {
    const qc = useQueryClient()
    const { data } = useQuery({ queryKey: ["cand-config"], queryFn: async () => (await supabase.from("cand_config").select("*").eq("id", 1).single()).data })
    const [f, setF] = useState<any>(null)
    const v = f ?? data
    const salvar = useMutation({
        mutationFn: async () => {
            await supabase.auth.getSession()
            const { id: _i, ...resto } = v
            const { data: r, error } = await supabase.from("cand_config").update({ ...resto, atualizado_em: new Date().toISOString() }).eq("id", 1).select()
            if (error || !r?.length) throw new Error("Não foi possível salvar.")
        },
        onSuccess: () => { showSuccess("Configurações salvas."); setF(null); qc.invalidateQueries({ queryKey: ["cand-config"] }) }, onError: (e: any) => showError(e.message),
    })
    if (!v) return <Loader2 className="h-5 w-5 animate-spin" />
    const up = (k: string, val: unknown) => setF({ ...v, [k]: val })
    const num = (k: string, rot: string, dica?: string) => <label className="block"><span className="block text-xs text-[var(--text-muted)] mb-1">{rot}</span><input className={INPUT} type="number" step="any" value={v[k] ?? ""} onChange={e => up(k, e.target.value === "" ? null : Number(e.target.value))} />{dica && <span className="text-[11px] text-[var(--text-muted)]">{dica}</span>}</label>
    return (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4 space-y-4 max-w-2xl">
            <div className="grid sm:grid-cols-2 gap-3">
                {num("nota_minima", "Nota mínima da redação (0 a 10)")}
                {num("minutos", "Tempo da redação (minutos)")}
                {num("min_caracteres", "Mínimo de caracteres", "Abaixo da metade disso, a nota nunca passa.")}
                {num("delay_minutos", "Espera até avisar o candidato (minutos)", "A IA corrige na hora; o aviso sai depois deste intervalo.")}
                {num("enem_media_minima", "Média mínima do ENEM", "Referência para quem confere o comprovante.")}
            </div>
            <label className="block"><span className="block text-xs text-[var(--text-muted)] mb-1">Modelo da IA</span><input className={INPUT} value={v.modelo_ia ?? ""} onChange={e => up("modelo_ia", e.target.value)} /></label>
            <label className="block"><span className="block text-xs text-[var(--text-muted)] mb-1">Critérios adicionais para a correção (opcional)</span><textarea className={INPUT} rows={3} value={v.criterios_extra ?? ""} onChange={e => up("criterios_extra", e.target.value || null)} /></label>
            <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!v.email_ativo} onChange={e => up("email_ativo", e.target.checked)} />Avisar o resultado por e-mail</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!v.whatsapp_ativo} onChange={e => up("whatsapp_ativo", e.target.checked)} />Avisar o resultado por WhatsApp</label>
                <label className="block"><span className="block text-xs text-[var(--text-muted)] mb-1">Template de WhatsApp (aprovado na Meta; variáveis: {"{{1}}"} primeiro nome, {"{{2}}"} aprovado/não aprovado, {"{{3}}"} link)</span><input className={INPUT} value={v.whatsapp_template ?? ""} onChange={e => up("whatsapp_template", e.target.value || null)} placeholder="nome_do_template" /></label>
            </div>
            <button className={`${BTN} bg-[#e9b64a] text-[#0d1431]`} disabled={!f || salvar.isPending} onClick={() => salvar.mutate()}>{salvar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Salvar</button>
        </div>
    )
}
