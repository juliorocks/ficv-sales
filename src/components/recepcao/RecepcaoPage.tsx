import { useMemo, useRef, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, Loader2, Phone, UserCheck, UserX, Mail, MapPin, Clock, Pencil, Trash2, X } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { withTimeout } from "@/utils/withTimeout"
import { showError, showSuccess } from "@/utils/toast"
import { telefoneInvalido } from "@/utils/telefone"
import { useDebounce } from "@/hooks/use-debounce"

type Status = "aguardando" | "em_atendimento" | "atendido" | "sem_atendimento"
type PreCadastro = {
    id: number; nome: string; telefone: string | null; email: string | null; cidade: string | null
    nivel: string | null; curso_interesse: string | null; motivo: string | null; como_conheceu: string | null
    observacoes: string | null; lead_id: number | null; ticket_id: number | null; destino: "comercial" | "secretaria" | null; quer_atendimento: boolean; status: Status; created_at: string
    autor: { full_name: string | null } | null
}

const NIVEIS = ["Graduação", "Pós-graduação", "Curso livre", "Ainda não sabe"]
const MOTIVOS = ["Informações sobre cursos", "Valores e matrícula", "Documentos / Secretaria", "Visita à faculdade", "Outro"]
const COMO = ["Indicação", "Instagram / redes sociais", "Google", "Igreja", "Já passou em frente", "Evento", "Outro"]
const STATUS: Record<Status, { label: string; cor: string }> = {
    aguardando: { label: "Aguardando", cor: "bg-amber-500/15 text-amber-500" },
    em_atendimento: { label: "Em atendimento", cor: "bg-blue-500/15 text-blue-500" },
    atendido: { label: "Atendido", cor: "bg-emerald-500/15 text-emerald-500" },
    sem_atendimento: { label: "Sem atendimento", cor: "bg-slate-500/15 text-[var(--text-muted)]" },
}
const CAMPO = "w-full rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-main)] outline-none focus:border-primary"
const hora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })

const VAZIO = { nome: "", telefone: "", email: "", cidade: "", nivel: "", curso: "", motivo: MOTIVOS[0], como: "", obs: "", quer: true }

export function RecepcaoPage({ userId, role }: { userId: string; role?: string }) {
    const qc = useQueryClient()
    const ehRecepcao = role === "recepcao"
    const ehAdmin = role === "admin"
    const formRef = useRef<HTMLFormElement>(null)
    const [editandoId, setEditandoId] = useState<number | null>(null)
    const [f, setF] = useState(VAZIO)
    const [salvando, setSalvando] = useState(false)
    const [periodo, setPeriodo] = useState<"hoje" | "7d" | "tudo">("hoje")
    const [filtroStatus, setFiltroStatus] = useState<Status | "todos">("todos")
    const [busca, setBusca] = useState("")
    const [buscaAluno, setBuscaAluno] = useState("")
    const qAluno = useDebounce(buscaAluno.trim(), 350)
    const { data: achados = [], isFetching: buscandoAluno } = useQuery({
        queryKey: ["recepcao-buscar-aluno", qAluno],
        enabled: qAluno.length >= 3,
        queryFn: async () => {
            const { data, error } = await withTimeout(supabase.rpc("recepcao_buscar_aluno", { p_q: qAluno }), 15000, "Busca")
            if (error) throw error
            return (data ?? []) as { aluno_id: number; nome: string; situacao: string | null; curso: string | null; celular: string | null; email: string | null; cidade: string | null; ra: string | null }[]
        },
    })
    function usarAluno(a: (typeof achados)[number]) {
        const pos = /^p[oó]s/i.test(a.curso ?? "")
        setF((x) => ({
            ...x, nome: a.nome ?? x.nome, telefone: a.celular ?? x.telefone, email: a.email ?? x.email, cidade: a.cidade ?? x.cidade,
            nivel: a.curso ? (pos ? "Pós-graduação" : "Graduação") : x.nivel,
            motivo: "Documentos / Secretaria",
            obs: [`Já é aluno(a): ${a.situacao ?? "situação não encontrada"}${a.curso ? ` · ${a.curso}` : ""}${a.ra ? ` · RA ${a.ra}` : ""}`, x.obs].filter(Boolean).join("\n"),
        }))
        setBuscaAluno("")
    }
    const set = (k: keyof typeof VAZIO, v: string | boolean) => setF((a) => ({ ...a, [k]: v }))

    const { data: cursos = [] } = useQuery({
        queryKey: ["recepcao-cursos"],
        staleTime: 10 * 60_000,
        queryFn: async () => {
            const { data } = await withTimeout(supabase.from("courses").select("name,type").order("name"))
            return (data ?? []) as { name: string; type: string | null }[]
        },
    })

    const tipoDoNivel: Record<string, string> = { "Graduação": "Graduação", "Pós-graduação": "Pós-Graduação" }
    const cursosDoNivel = useMemo(() => {
        if (f.nivel === "Curso livre") return []
        const tipo = tipoDoNivel[f.nivel]
        return cursos.filter((c) => !tipo || c.type === tipo).map((c) => c.name)
    }, [cursos, f.nivel])
    const { data: lista = [], isLoading } = useQuery({
        queryKey: ["pre-cadastros", periodo, ehRecepcao],
        refetchInterval: 30_000,
        queryFn: async () => {
            let q = supabase.from("pre_cadastros")
                .select("id,nome,telefone,email,cidade,nivel,curso_interesse,motivo,como_conheceu,observacoes,lead_id,ticket_id,destino,quer_atendimento,status,created_at,autor:profiles!pre_cadastros_created_by_fkey(full_name)")
                .order("created_at", { ascending: false }).limit(500)
            if (periodo !== "tudo" && !ehRecepcao) {
                const d = new Date(); d.setHours(0, 0, 0, 0)
                if (periodo === "7d") d.setDate(d.getDate() - 6)
                q = q.gte("created_at", d.toISOString())
            }
            const { data, error } = await withTimeout(q)
            if (error) throw error
            return (data ?? []) as unknown as PreCadastro[]
        },
    })

    const visiveis = useMemo(() => {
        const t = busca.trim().toLowerCase()
        return lista.filter((p) =>
            (filtroStatus === "todos" || p.status === filtroStatus) &&
            (!t || [p.nome, p.telefone, p.email, p.curso_interesse].some((x) => x?.toLowerCase().includes(t))))
    }, [lista, filtroStatus, busca])

    async function salvar(e: React.FormEvent) {
        e.preventDefault()
        if (f.nome.trim().length < 3) return showError("Informe o nome da pessoa.")
        if (!f.telefone.trim() && !f.email.trim()) return showError("Informe ao menos o telefone (WhatsApp) ou o e-mail.")
        if (f.telefone.trim()) { const inv = telefoneInvalido(f.telefone); if (inv) return showError(inv) }
        setSalvando(true)
        try {
            await supabase.auth.getSession()
            const campos = {
                nome: f.nome.trim(), telefone: f.telefone.trim() || null, email: f.email.trim() || null,
                cidade: f.cidade.trim() || null, nivel: f.nivel || null, curso_interesse: f.curso || null,
                motivo: f.motivo || null, como_conheceu: f.como || null, observacoes: f.obs.trim() || null,
                quer_atendimento: f.quer,
            }
            const { data, error } = await withTimeout(editandoId
                ? supabase.from("pre_cadastros").update(campos).eq("id", editandoId).select("id")
                : supabase.from("pre_cadastros").insert({ ...campos, status: f.quer ? "aguardando" : "sem_atendimento", created_by: userId }).select("id"))
            if (error) throw error
            if (!data?.length) throw new Error("O cadastro não foi salvo. Saia e entre de novo no sistema.")
            showSuccess(editandoId ? "Alterações salvas." : "Pré-cadastro salvo.")
            setF(VAZIO); setEditandoId(null)
            qc.invalidateQueries({ queryKey: ["pre-cadastros"] })
        } catch (err) {
            showError(err instanceof Error ? err.message : "Não foi possível salvar.")
        } finally { setSalvando(false) }
    }

    async function mudarStatus(p: PreCadastro, status: Status) {
        try {
            await supabase.auth.getSession()
            const { data, error } = await withTimeout(supabase.from("pre_cadastros").update({
                status, atendido_por: status === "atendido" || status === "em_atendimento" ? userId : null,
                atendido_em: status === "atendido" ? new Date().toISOString() : null,
            }).eq("id", p.id).select("id"))
            if (error) throw error
            if (!data?.length) throw new Error("Sem permissão para alterar este registro.")
            qc.invalidateQueries({ queryKey: ["pre-cadastros"] })
        } catch (err) { showError(err instanceof Error ? err.message : "Não foi possível atualizar.") }
    }

    async function encaminhar(p: PreCadastro, destino: "comercial" | "secretaria") {
        try {
            await supabase.auth.getSession()
            const { data, error } = await withTimeout(supabase.rpc("pre_cadastro_encaminhar", { p_id: p.id, p_destino: destino }))
            if (error) throw error
            showSuccess(destino === "secretaria" ? "Enviado à Secretaria (chamado aberto)."
                : (data as { criado?: boolean })?.criado ? "Enviado ao Comercial (Kanban, coluna Entrada)." : "Já existia um lead dessa pessoa; vinculado.")
            qc.invalidateQueries({ queryKey: ["pre-cadastros"] })
        } catch (err) { showError(err instanceof Error ? err.message : "Não foi possível encaminhar.") }
    }

    function editar(p: PreCadastro) {
        setEditandoId(p.id)
        setF({ nome: p.nome, telefone: p.telefone ?? "", email: p.email ?? "", cidade: p.cidade ?? "", nivel: p.nivel ?? "",
            curso: p.curso_interesse ?? "", motivo: p.motivo ?? MOTIVOS[0], como: p.como_conheceu ?? "", obs: p.observacoes ?? "", quer: p.quer_atendimento })
        setTimeout(() => { formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); formRef.current?.querySelector("input")?.focus() }, 50)
    }

    async function excluir(p: PreCadastro) {
        if (!window.confirm(`Excluir o pré-cadastro de ${p.nome}? Isso não apaga o lead nem o chamado já criados.`)) return
        try {
            await supabase.auth.getSession()
            const { data, error } = await withTimeout(supabase.from("pre_cadastros").delete().eq("id", p.id).select("id"))
            if (error) throw error
            if (!data?.length) throw new Error("Sem permissão para excluir.")
            if (editandoId === p.id) { setEditandoId(null); setF(VAZIO) }
            qc.invalidateQueries({ queryKey: ["pre-cadastros"] })
        } catch (err) { showError(err instanceof Error ? err.message : "Não foi possível excluir.") }
    }

    const aguardando = lista.filter((p) => p.status === "aguardando").length

    return (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
            <form ref={formRef} onSubmit={salvar} className={`h-fit space-y-3 rounded-2xl border bg-[var(--bg-card)] p-5 lg:sticky lg:top-4 ${editandoId ? "border-amber-500 ring-2 ring-amber-500/30" : "border-[var(--border)]"}`}>
                <div>
                    <h2 className="text-lg font-bold text-[var(--text-main)]">{editandoId ? "Editando pré-cadastro" : "Novo pré-cadastro"}</h2>
                    <p className="text-xs text-[var(--text-muted)]">Registre quem chegou perguntando sobre a faculdade. Só nome e um contato são obrigatórios.</p>
                </div>
                {!editandoId && (
                    <div className="relative">
                        <input className={CAMPO} placeholder="Já é aluno? Busque por nome, CPF ou RA" value={buscaAluno} onChange={(e) => setBuscaAluno(e.target.value)} />
                        {qAluno.length >= 3 && buscaAluno.trim() !== "" && (
                            <div className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg-card)] shadow-xl">
                                {buscandoAluno && <p className="p-3 text-xs text-[var(--text-muted)]">Buscando…</p>}
                                {!buscandoAluno && achados.length === 0 && <p className="p-3 text-xs text-[var(--text-muted)]">Nenhum aluno encontrado. Preencha abaixo como visitante.</p>}
                                {achados.map((a) => (
                                    <button key={a.aluno_id} type="button" onClick={() => usarAluno(a)} className="block w-full px-3 py-2 text-left hover:bg-[var(--bg-card-hover)]">
                                        <span className="block text-sm font-medium text-[var(--text-main)]">{a.nome}</span>
                                        <span className="block text-xs text-[var(--text-muted)]">{[a.situacao, a.curso, a.ra && `RA ${a.ra}`].filter(Boolean).join(" · ")}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}
                <label className="block text-xs font-medium text-[var(--text-muted)]">Nome completo *
                    <input className={CAMPO} value={f.nome} onChange={(e) => set("nome", e.target.value)} />
                </label>
                <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs font-medium text-[var(--text-muted)]">WhatsApp / telefone
                        <input className={CAMPO} inputMode="tel" placeholder="(83) 99999-9999" value={f.telefone} onChange={(e) => set("telefone", e.target.value)} />
                    </label>
                    <label className="block text-xs font-medium text-[var(--text-muted)]">E-mail
                        <input className={CAMPO} type="email" value={f.email} onChange={(e) => set("email", e.target.value)} />
                    </label>
                </div>
                <label className="block text-xs font-medium text-[var(--text-muted)]">Cidade / bairro
                    <input className={CAMPO} value={f.cidade} onChange={(e) => set("cidade", e.target.value)} />
                </label>
                <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs font-medium text-[var(--text-muted)]">Nível
                        <select className={CAMPO} value={f.nivel} onChange={(e) => setF((a) => {
                            const tipo = tipoDoNivel[e.target.value]
                            const ok = !a.curso || !tipo || cursos.some((c) => c.name === a.curso && c.type === tipo)
                            return { ...a, nivel: e.target.value, curso: ok && e.target.value !== "Curso livre" ? a.curso : "" }
                        })}>
                            <option value="">—</option>{NIVEIS.map((n) => <option key={n}>{n}</option>)}
                        </select>
                    </label>
                    <label className="block text-xs font-medium text-[var(--text-muted)]">Curso de interesse
                        <select className={CAMPO} value={f.curso} onChange={(e) => set("curso", e.target.value)}>
                            <option value="">Ainda não sabe</option>{cursosDoNivel.map((c) => <option key={c}>{c}</option>)}
                        </select>
                    </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs font-medium text-[var(--text-muted)]">Motivo da visita
                        <select className={CAMPO} value={f.motivo} onChange={(e) => set("motivo", e.target.value)}>
                            {MOTIVOS.map((n) => <option key={n}>{n}</option>)}
                        </select>
                    </label>
                    <label className="block text-xs font-medium text-[var(--text-muted)]">Como conheceu
                        <select className={CAMPO} value={f.como} onChange={(e) => set("como", e.target.value)}>
                            <option value="">—</option>{COMO.map((n) => <option key={n}>{n}</option>)}
                        </select>
                    </label>
                </div>
                <label className="block text-xs font-medium text-[var(--text-muted)]">Observações
                    <textarea className={CAMPO} rows={3} value={f.obs} onChange={(e) => set("obs", e.target.value)} />
                </label>
                <label className="flex items-center gap-2 text-sm text-[var(--text-main)]">
                    <input type="checkbox" checked={f.quer} onChange={(e) => set("quer", e.target.checked)} />
                    Quer ser atendida(o) agora
                </label>
                <button type="submit" disabled={salvando} className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">
                    {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {editandoId ? "Salvar alterações" : "Salvar pré-cadastro"}
                </button>
                {editandoId && <button type="button" onClick={() => { setEditandoId(null); setF(VAZIO) }} className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-muted)]"><X className="h-4 w-4" />Cancelar edição</button>}
                <p className="text-[11px] leading-snug text-[var(--text-muted)]">Dados usados apenas para atendimento e contato sobre os cursos da FICV (LGPD).</p>
            </form>

            <section className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                    <h2 className="mr-auto text-lg font-bold text-[var(--text-main)]">
                        {ehRecepcao ? "Atendimentos de hoje" : "Pré-cadastros"}
                        {aguardando > 0 && <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-500">{aguardando} aguardando</span>}
                    </h2>
                    {!ehRecepcao && (
                        <select className={CAMPO + " !w-auto"} value={periodo} onChange={(e) => setPeriodo(e.target.value as typeof periodo)}>
                            <option value="hoje">Hoje</option><option value="7d">Últimos 7 dias</option><option value="tudo">Tudo</option>
                        </select>
                    )}
                    <select className={CAMPO + " !w-auto"} value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value as typeof filtroStatus)}>
                        <option value="todos">Todos os status</option>
                        {(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
                    </select>
                    <input className={CAMPO + " !w-48"} placeholder="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
                </div>
                {isLoading ? <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" /> : visiveis.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--text-muted)]">Nenhum pré-cadastro por aqui.</p>
                ) : visiveis.map((p) => (
                    <article key={p.id} className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4">
                        <div className="flex flex-col gap-4 sm:flex-row">
                        <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start gap-2">
                            <div className="mr-auto min-w-0">
                                <p className="font-semibold text-[var(--text-main)]">{p.nome}</p>
                                <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-[var(--text-muted)]">
                                    {p.telefone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{p.telefone}</span>}
                                    {p.email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{p.email}</span>}
                                    {p.cidade && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{p.cidade}</span>}
                                    <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{hora(p.created_at)}{p.autor?.full_name ? ` · ${p.autor.full_name}` : ""}</span>
                                </p>
                            </div>
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS[p.status].cor}`}>{STATUS[p.status].label}</span>
                            {ehAdmin && (<>
                                <button type="button" title="Editar" onClick={() => editar(p)} className="rounded-md p-1 text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-main)]"><Pencil className="h-3.5 w-3.5" /></button>
                                <button type="button" title="Excluir" onClick={() => excluir(p)} className="rounded-md p-1 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>
                            </>)}
                        </div>
                        <p className="mt-2 text-sm text-[var(--text-main)]">
                            {[p.nivel, p.curso_interesse, p.motivo].filter(Boolean).join(" · ")}
                            {p.como_conheceu && <span className="text-[var(--text-muted)]"> — conheceu por: {p.como_conheceu}</span>}
                        </p>
                        {p.observacoes && <p className="mt-1 text-xs text-[var(--text-muted)]">{p.observacoes}</p>}
                        {(p.status === "aguardando" || p.status === "em_atendimento") && (
                            <div className="mt-3 flex flex-wrap gap-2">
                                {p.status === "aguardando" && <button type="button" onClick={() => mudarStatus(p, "em_atendimento")} className="rounded-lg border border-[var(--border)] px-3 py-1 text-xs font-medium text-[var(--text-main)] hover:bg-white/5">Iniciar atendimento</button>}
                                <button type="button" onClick={() => mudarStatus(p, "atendido")} className="flex items-center gap-1 rounded-lg border border-emerald-500/40 px-3 py-1 text-xs font-medium text-emerald-500 hover:bg-emerald-500/10"><UserCheck className="h-3 w-3" />Atendido</button>
                                <button type="button" onClick={() => mudarStatus(p, "sem_atendimento")} className="flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-1 text-xs font-medium text-[var(--text-muted)] hover:bg-white/5"><UserX className="h-3 w-3" />Foi embora / sem atendimento</button>
                            </div>
                        )}
                        </div>
                        <div className="flex shrink-0 flex-col justify-center gap-2 sm:w-52">
                            {p.destino ? (
                                <p className="rounded-xl bg-emerald-500/10 px-3 py-3 text-center text-sm font-semibold text-emerald-500">
                                    {p.destino === "comercial" ? `Enviado ao Comercial (lead #${p.lead_id})` : `Enviado à Secretaria (chamado #${p.ticket_id})`}
                                </p>
                            ) : (<>
                                <button type="button" onClick={() => encaminhar(p, "comercial")} disabled={p.status === "atendido"} title={p.status === "atendido" ? "Já atendido" : undefined} className="disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:opacity-40 rounded-xl bg-primary px-4 py-3.5 text-sm font-bold text-white shadow-sm hover:opacity-90">Enviar ao Comercial</button>
                                <button type="button" onClick={() => encaminhar(p, "secretaria")} disabled={p.status === "atendido"} title={p.status === "atendido" ? "Já atendido" : undefined} className="disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:opacity-40 rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-bold text-white shadow-sm hover:opacity-90">Enviar à Secretaria</button>
                            </>)}
                        </div>
                    </div>
                    </article>
                ))}
            </section>
        </div>
    )
}
