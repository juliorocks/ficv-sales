// Editor genérico das tabelas site_*: lista + janela de edição montada a partir da descrição dos campos.
// Mesmo cuidado do resto do CRM: sessão conferida antes de escrever e .select() depois (token em refresh
// faz UPDATE filtrar 0 linhas sem erro). Imagens vão para o bucket público "site".
import { useState } from "react"
import { createPortal } from "react-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Trash2, X } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { withTimeout } from "@/utils/withTimeout"
import { showError, showSuccess } from "@/utils/toast"
import { Btn, CAMPO, Inp } from "../cpa/cpaUi"

export const BUCKET_SITE = "site"
const TIPOS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" }
const MAX_BYTES = 5 * 1024 * 1024

export type Campo = {
    k: string
    rotulo: string
    tipo: "texto" | "area" | "numero" | "dinheiro" | "select" | "bool" | "data" | "imagem" | "video" | "lista" | "multi" | "slug" | "tags" | "texto-lista"
    opcoes?: [string, string][]
    sub?: Campo[]                       // lista: campos de cada item
    ajuda?: string
    largo?: boolean                     // ocupa a linha toda
    opcoesRemotas?: { tabela: string; valor: string; rotulo: string; filtro?: [string, string]; texto?: boolean }
    de?: string                         // slug: campo de onde sugerir
}
export type Linha = Record<string, any>

export type Tabela = {
    tabela: string
    titulo: string
    descricao: string
    singular: string
    campos: Campo[]
    novo: () => Linha
    resumo: (l: Linha) => { titulo: string; sub?: string; imagem?: string | null; selo?: { rotulo: string; classe: string } }
    ordenar?: boolean                    // coluna "ordem" com setas
    unico?: boolean                      // linha única (id = 1)
    orderBy?: { coluna: string; asc?: boolean }
}

export const slugify = (s: string) =>
    s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
const paraInput = (iso: string | null) => {
    if (!iso) return ""
    const d = new Date(iso)
    const p = (n: number) => String(n).padStart(2, "0")
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
export const urlPublica = (v: string | null | undefined) => (!v ? "" : /^https?:/.test(v) ? v : supabase.storage.from(BUCKET_SITE).getPublicUrl(v).data.publicUrl)

async function sessao() {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) throw new Error("Sua sessão expirou. Entre de novo.")
    return session
}

export const SELO_PUB = { rotulo: "Publicado", classe: "bg-emerald-100 text-emerald-900" }
export const SELO_RASC = { rotulo: "Rascunho", classe: "bg-amber-100 text-amber-900" }

export function CrudSite({ def }: { def: Tabela }) {
    const qc = useQueryClient()
    const [edicao, setEdicao] = useState<Linha | null>(null)
    const chave = ["site", def.tabela]
    const { data: linhas = [], isLoading, error } = useQuery({
        queryKey: chave,
        queryFn: async () => {
            let q = supabase.from(def.tabela).select("*")
            if (def.ordenar) q = q.order("ordem")
            const o = def.orderBy
            if (o) q = q.order(o.coluna, { ascending: o.asc ?? false })
            else if (!def.ordenar && !def.unico) q = q.order("criado_em", { ascending: false })
            const { data, error } = await withTimeout(q, 15000, `A lista de ${def.titulo.toLowerCase()}`)
            if (error) throw error
            return (data ?? []) as Linha[]
        },
    })
    const atualizar = () => qc.invalidateQueries({ queryKey: chave })

    const salvar = useMutation({
        mutationFn: async (l: Linha) => {
            await sessao()
            const reg: Linha = {}
            for (const c of def.campos) reg[c.k] = l[c.k]
            const existe = def.unico || linhas.some((x) => x.id === l.id)
            const resp = def.unico
                ? await withTimeout(supabase.from(def.tabela).update(reg).eq("id", 1).select("id"), 15000, "O salvamento")
                : existe
                    ? await withTimeout(supabase.from(def.tabela).update(reg).eq("id", l.id).select("id"), 15000, "O salvamento")
                    : await withTimeout(supabase.from(def.tabela).insert({ ...reg, id: l.id, ...(def.ordenar ? { ordem: (linhas.at(-1)?.ordem ?? 0) + 1 } : {}) }).select("id"), 15000, "O salvamento")
            if (resp.error) throw resp.error
            if (!resp.data?.length) throw new Error("Nada foi salvo (sessão expirada?). Recarregue a página e tente de novo.")
        },
        onSuccess: () => { setEdicao(null); atualizar(); showSuccess(`${def.singular} salvo. Para aparecer no site, clique em Publicar site.`) },
        onError: (e: Error) => showError(e.message),
    })
    const excluir = useMutation({
        mutationFn: async (l: Linha) => {
            await sessao()
            const { data, error } = await withTimeout(supabase.from(def.tabela).delete().eq("id", l.id).select("id"), 15000, "A exclusão")
            if (error) throw error
            if (!data?.length) throw new Error("Nada foi excluído (sessão expirada?). Recarregue a página.")
        },
        onSuccess: () => { atualizar(); showSuccess(`${def.singular} excluído. Clique em Publicar site para tirar do site.`) },
        onError: (e: Error) => showError(e.message),
    })
    const mover = useMutation({
        mutationFn: async ({ i, d }: { i: number; d: -1 | 1 }) => {
            await sessao()
            const a = linhas[i]
            const b = linhas[i + d]
            if (!a || !b) return
            const [oa, ob] = a.ordem === b.ordem ? [i + d, i] : [b.ordem, a.ordem]
            for (const [id, ordem] of [[a.id, oa], [b.id, ob]] as const) {
                const { error } = await supabase.from(def.tabela).update({ ordem }).eq("id", id)
                if (error) throw error
            }
        },
        onSuccess: atualizar,
        onError: (e: Error) => showError(e.message),
    })

    if (def.unico) {
        const l = linhas[0]
        return (
            <div className="space-y-4">
                <Cabecalho def={def} />
                {isLoading && <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin" /></div>}
                {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
                {l && <FormUnico def={def} valor={l} salvando={salvar.isPending} onSalvar={(v) => salvar.mutate(v)} />}
            </div>
        )
    }

    return (
        <div className="space-y-4">
            <Cabecalho def={def} acao={<Btn onClick={() => setEdicao({ ...def.novo(), id: crypto.randomUUID() })}><Plus className="mr-2 h-4 w-4" /> Novo(a) {def.singular.toLowerCase()}</Btn>} />
            {isLoading && <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin" /></div>}
            {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
            {!isLoading && !error && linhas.length === 0 && (
                <div className="glass-card p-10 text-center text-sm text-[var(--text-muted)]">Nada cadastrado ainda. Use o botão acima para criar.</div>
            )}
            <div className="space-y-2">
                {linhas.map((l, i) => {
                    const r = def.resumo(l)
                    return (
                        <div key={l.id} className="glass-card flex items-center gap-4 p-3">
                            {r.imagem !== undefined && (
                                <div className="h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-[var(--bg-card-hover)]">
                                    {r.imagem && <img src={urlPublica(r.imagem)} alt="" loading="lazy" className="h-full w-full object-cover" />}
                                </div>
                            )}
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <p className="truncate font-semibold">{r.titulo}</p>
                                    {r.selo && <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${r.selo.classe}`}>{r.selo.rotulo}</span>}
                                </div>
                                {r.sub && <p className="truncate text-xs text-[var(--text-muted)]">{r.sub}</p>}
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                                {def.ordenar && <>
                                    <Icone titulo="Subir" disabled={i === 0 || mover.isPending} onClick={() => mover.mutate({ i, d: -1 })}><ArrowUp className="h-4 w-4" /></Icone>
                                    <Icone titulo="Descer" disabled={i === linhas.length - 1 || mover.isPending} onClick={() => mover.mutate({ i, d: 1 })}><ArrowDown className="h-4 w-4" /></Icone>
                                </>}
                                <Icone titulo="Editar" onClick={() => setEdicao(l)}><Pencil className="h-4 w-4" /></Icone>
                                <Icone titulo="Excluir" disabled={excluir.isPending} onClick={() => { if (confirm(`Excluir "${r.titulo}"? Não dá para desfazer.`)) excluir.mutate(l) }}><Trash2 className="h-4 w-4" /></Icone>
                            </div>
                        </div>
                    )
                })}
            </div>
            {edicao && createPortal(
                <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-3 md:p-8" onMouseDown={(e) => { if (e.target === e.currentTarget) setEdicao(null) }}>
                    <div className="glass-card !bg-[var(--bg-card-hover)] relative w-full max-w-6xl p-5 md:p-6">
                        <button type="button" aria-label="Fechar" onClick={() => setEdicao(null)} className="absolute right-3 top-3 rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-card-hover)]"><X className="h-4 w-4" /></button>
                        <h3 className="mb-4 text-lg font-bold">{linhas.some((x) => x.id === edicao.id) ? "Editar" : "Novo(a)"} {def.singular.toLowerCase()}</h3>
                        <FormUnico def={def} valor={edicao} salvando={salvar.isPending} onSalvar={(v) => salvar.mutate(v)} onCancelar={() => setEdicao(null)} />
                    </div>
                </div>,
                document.body,
            )}
        </div>
    )
}

function Cabecalho({ def, acao }: { def: Tabela; acao?: React.ReactNode }) {
    return (
        <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
                <h3 className="text-xl font-bold tracking-tight text-[var(--text-main)]">{def.titulo}</h3>
                <p className="max-w-2xl text-sm text-[var(--text-muted)]">{def.descricao}</p>
            </div>
            {acao}
        </div>
    )
}

function Icone({ titulo, onClick, disabled, children }: { titulo: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
    return (
        <button type="button" aria-label={titulo} title={titulo} onClick={onClick} disabled={disabled}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-card-hover)] disabled:opacity-40">
            {children}
        </button>
    )
}

function FormUnico({ def, valor, salvando, onSalvar, onCancelar }: { def: Tabela; valor: Linha; salvando: boolean; onSalvar: (l: Linha) => void; onCancelar?: () => void }) {
    const [v, setV] = useState<Linha>(valor)
    const [enviando, setEnviando] = useState(false)
    const set = (k: string, x: any) => setV((p) => ({ ...p, [k]: x }))
    const salvarAgora = () => {
        const nomeCampo = def.campos.find((c) => c.k === "nome" || c.k === "titulo")
        if (nomeCampo && !String(v[nomeCampo.k] ?? "").trim()) return showError(`Preencha "${nomeCampo.rotulo}".`)
        const sl = def.campos.find((c) => c.tipo === "slug")
        const final = { ...v }
        if (sl && !final[sl.k] && sl.de) final[sl.k] = slugify(String(final[sl.de] ?? ""))
        if (sl && !final[sl.k] && !def.unico) return showError("O endereço (slug) não pode ficar vazio.")
        onSalvar(final)
    }
    return (
        <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {def.campos.map((c) => (
                    <div key={c.k} className={c.largo || ["area", "lista", "multi", "imagem", "video", "texto-lista"].includes(c.tipo) ? "md:col-span-2" : ""}>
                        <CampoEdit campo={c} valor={v[c.k]} todos={v} onChange={(x) => set(c.k, x)} onEnviando={setEnviando} tabela={def.tabela} id={v.id ?? "unico"} />
                    </div>
                ))}
            </div>
            <div className="flex justify-end gap-2">
                {onCancelar && <Btn variant="outline" onClick={onCancelar}>Cancelar</Btn>}
                <Btn disabled={salvando || enviando} onClick={salvarAgora}>{salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}</Btn>
            </div>
        </div>
    )
}

const Rot = ({ c }: { c: Campo }) => (
    <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
        {c.rotulo}{c.ajuda && <span className="ml-2 normal-case tracking-normal opacity-80">· {c.ajuda}</span>}
    </label>
)

function CampoEdit({ campo: c, valor, todos, onChange, onEnviando, tabela, id }: {
    campo: Campo; valor: any; todos: Linha; onChange: (x: any) => void; onEnviando: (b: boolean) => void; tabela: string; id: string
}) {
    const [envio, setEnvio] = useState(false)
    switch (c.tipo) {
        case "texto":
            return <div><Rot c={c} /><Inp value={valor ?? ""} onChange={(e) => onChange(e.target.value)} /></div>
        case "slug":
            return <div><Rot c={c} /><Inp value={valor ?? ""} placeholder={c.de ? slugify(String(todos[c.de] ?? "")) : ""} onChange={(e) => onChange(slugify(e.target.value))} /></div>
        case "area":
            return <div><Rot c={c} /><textarea rows={c.k === "descricao" || c.k === "corpo" ? 10 : 4} className={CAMPO} value={valor ?? ""} onChange={(e) => onChange(e.target.value)} /></div>
        case "numero":
            return <div><Rot c={c} /><Inp type="number" value={valor ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} /></div>
        case "dinheiro":
            return <div><Rot c={c} /><Inp type="number" step="0.01" value={valor ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} /></div>
        case "select":
            if (c.opcoesRemotas) return <SelectRemoto c={c} valor={valor} onChange={onChange} />
            return <div><Rot c={c} /><select className={CAMPO} value={valor ?? ""} onChange={(e) => onChange(e.target.value)}>{c.opcoes!.map(([k, r]) => <option key={k} value={k}>{r}</option>)}</select></div>
        case "bool":
            return <label className="flex items-center gap-2 pt-5 text-sm"><input type="checkbox" checked={!!valor} onChange={(e) => onChange(e.target.checked)} />{c.rotulo}{c.ajuda && <span className="text-xs text-[var(--text-muted)]">· {c.ajuda}</span>}</label>
        case "data":
            return <div><Rot c={c} /><Inp type="datetime-local" value={paraInput(valor)} onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : null)} /></div>
        case "tags":
            return <div><Rot c={c} /><Inp value={(valor ?? []).join(", ")} placeholder="separe por vírgula" onChange={(e) => onChange(e.target.value.split(",").map((s) => s.trim()).filter(Boolean))} /></div>
        case "texto-lista":   // um item por linha
            return <div><Rot c={c} /><textarea rows={5} className={CAMPO} value={(valor ?? []).join("\n")} onChange={(e) => onChange(e.target.value.split("\n"))} onBlur={(e) => onChange(e.target.value.split("\n").map((s) => s.trim()).filter(Boolean))} /></div>
        case "imagem":
            return (
                <div>
                    <Rot c={c} />
                    <div className="flex items-center gap-3">
                        <div className="h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-[var(--bg-card-hover)]">
                            {valor && <img src={urlPublica(valor)} alt="" className="h-full w-full object-cover" />}
                        </div>
                        <label className="btn-pill cursor-pointer px-4 py-2 text-sm">
                            {envio ? "Enviando…" : valor ? "Trocar imagem" : "Enviar imagem"}
                            <input type="file" accept={Object.keys(TIPOS).join(",")} className="hidden" disabled={envio} onChange={async (e) => {
                                const f = e.target.files?.[0]
                                e.target.value = ""
                                if (!f) return
                                if (!TIPOS[f.type]) return showError("Use PNG, JPG, WebP ou SVG.")
                                if (f.size > MAX_BYTES) return showError("A imagem passa de 5 MB. Reduza e envie de novo.")
                                setEnvio(true); onEnviando(true)
                                try {
                                    await sessao()
                                    const path = `${tabela}/${id}-${c.k}-${Date.now()}.${TIPOS[f.type]}`
                                    const { error } = await withTimeout(supabase.storage.from(BUCKET_SITE).upload(path, f, { contentType: f.type }), 40000, "O envio da imagem")
                                    if (error) throw error
                                    onChange(path)
                                } catch (er) { showError((er as Error).message) } finally { setEnvio(false); onEnviando(false) }
                            }} />
                        </label>
                        {valor && <button type="button" className="text-xs text-[var(--text-muted)] underline" onClick={() => onChange(null)}>Remover</button>}
                    </div>
                    <Inp className="mt-2" placeholder="Ou cole o link da imagem (https://...)" value={/^https?:/.test(valor ?? "") ? valor : ""} onChange={(e) => onChange(e.target.value.trim() || null)} />
                </div>
            )
        case "video":
            return (
                <div className="md:col-span-2">
                    <Rot c={c} />
                    <Inp placeholder="Cole o link (YouTube, Vimeo ou arquivo .mp4)" value={/^https?:/.test(valor ?? "") ? valor : ""} onChange={(e) => onChange(e.target.value.trim() || null)} />
                    <div className="mt-2 flex items-center gap-3 text-sm">
                        <label className="btn-pill cursor-pointer px-4 py-2">
                            {envio ? "Enviando…" : "Ou enviar arquivo de vídeo (MP4/WebM, até 50 MB)"}
                            <input type="file" accept="video/mp4,video/webm" className="hidden" disabled={envio} onChange={async (e) => {
                                const f = e.target.files?.[0]
                                e.target.value = ""
                                if (!f) return
                                if (!["video/mp4", "video/webm"].includes(f.type)) return showError("Use um vídeo MP4 ou WebM.")
                                if (f.size > 50 * 1024 * 1024) return showError("O vídeo passa de 50 MB. Comprima e envie de novo.")
                                setEnvio(true); onEnviando(true)
                                try {
                                    await sessao()
                                    const path = `${tabela}/${id}-${c.k}-${Date.now()}.${f.type === "video/webm" ? "webm" : "mp4"}`
                                    const { error } = await withTimeout(supabase.storage.from(BUCKET_SITE).upload(path, f, { contentType: f.type }), 600000, "O envio do vídeo")
                                    if (error) throw error
                                    onChange(path)
                                } catch (er) { showError((er as Error).message) } finally { setEnvio(false); onEnviando(false) }
                            }} />
                        </label>
                        {valor && !/^https?:/.test(valor) && <span className="text-xs text-[var(--text-muted)]">Arquivo enviado ✓</span>}
                        {valor && <button type="button" className="text-xs text-[var(--text-muted)] underline" onClick={() => onChange(null)}>Remover</button>}
                    </div>
                </div>
            )
        case "multi":
            return <Multi c={c} valor={valor ?? []} onChange={onChange} />
        case "lista":
            return <Lista c={c} valor={valor ?? []} onChange={onChange} />
    }
}

function SelectRemoto({ c, valor, onChange }: { c: Campo; valor: any; onChange: (x: any) => void }) {
    const o = c.opcoesRemotas!
    const { data = [] } = useQuery({
        queryKey: ["site-opcoes", o.tabela],
        queryFn: async () => {
            const { data, error } = await supabase.from(o.tabela).select(`${o.valor}, ${o.rotulo}`).order(o.rotulo)
            if (error) throw error
            return (data ?? []) as unknown as Record<string, any>[]
        },
    })
    return (
        <div><Rot c={c} />
            <select className={CAMPO} value={valor ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : o.texto ? e.target.value : Number(e.target.value))}>
                <option value="">Nenhum</option>
                {data.map((d) => <option key={d[o.valor]} value={d[o.valor]}>{d[o.rotulo]}</option>)}
            </select>
        </div>
    )
}

function Multi({ c, valor, onChange }: { c: Campo; valor: string[]; onChange: (x: string[]) => void }) {
    const o = c.opcoesRemotas!
    const { data = [] } = useQuery({
        queryKey: ["site-opcoes", o.tabela],
        queryFn: async () => {
            let q = supabase.from(o.tabela).select(`${o.valor}, ${o.rotulo}`).order(o.rotulo)
            if (o.filtro) q = q.eq(o.filtro[0], o.filtro[1])
            const { data, error } = await q
            if (error) throw error
            return (data ?? []) as unknown as Record<string, string>[]
        },
    })
    const nome = (id: string) => data.find((d) => d[o.valor] === id)?.[o.rotulo] ?? id
    const livres = data.filter((d) => !valor.includes(d[o.valor]))
    const mover = (i: number, d: -1 | 1) => { const n = [...valor]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); onChange(n) }
    return (
        <div>
            <Rot c={c} />
            <div className="space-y-1">
                {valor.map((id, i) => (
                    <div key={id} className="flex items-center gap-2 rounded-lg bg-[var(--bg-card-hover)] px-3 py-1.5 text-sm">
                        <span className="flex-1 truncate">{nome(id)}</span>
                        <Icone titulo="Subir" disabled={i === 0} onClick={() => mover(i, -1)}><ArrowUp className="h-3.5 w-3.5" /></Icone>
                        <Icone titulo="Descer" disabled={i === valor.length - 1} onClick={() => mover(i, 1)}><ArrowDown className="h-3.5 w-3.5" /></Icone>
                        <Icone titulo="Tirar" onClick={() => onChange(valor.filter((x) => x !== id))}><X className="h-3.5 w-3.5" /></Icone>
                    </div>
                ))}
            </div>
            <select className={`${CAMPO} mt-2`} value="" onChange={(e) => e.target.value && onChange([...valor, e.target.value])}>
                <option value="">+ Adicionar…</option>
                {livres.map((d) => <option key={d[o.valor]} value={d[o.valor]}>{d[o.rotulo]}</option>)}
            </select>
        </div>
    )
}

function Lista({ c, valor, onChange }: { c: Campo; valor: any[]; onChange: (x: any[]) => void }) {
    const vazio = () => Object.fromEntries(c.sub!.map((s) => [s.k, s.tipo === "texto-lista" ? [] : ""]))
    const set = (i: number, k: string, x: any) => onChange(valor.map((it, j) => (j === i ? { ...it, [k]: x } : it)))
    const mover = (i: number, d: -1 | 1) => { const n = [...valor]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); onChange(n) }
    return (
        <div>
            <Rot c={c} />
            <div className="space-y-3">
                {valor.map((it, i) => (
                    <div key={i} className="space-y-2 rounded-xl bg-[var(--bg-card-hover)] p-3">
                        {c.sub!.map((s) => <CampoEdit key={s.k} campo={s} valor={it[s.k]} todos={it} onChange={(x) => set(i, s.k, x)} onEnviando={() => {}} tabela="lista" id="x" />)}
                        <div className="flex justify-end gap-1">
                            <Icone titulo="Subir" disabled={i === 0} onClick={() => mover(i, -1)}><ArrowUp className="h-3.5 w-3.5" /></Icone>
                            <Icone titulo="Descer" disabled={i === valor.length - 1} onClick={() => mover(i, 1)}><ArrowDown className="h-3.5 w-3.5" /></Icone>
                            <Icone titulo="Remover item" onClick={() => onChange(valor.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></Icone>
                        </div>
                    </div>
                ))}
            </div>
            <Btn variant="outline" size="sm" className="mt-2" onClick={() => onChange([...valor, vazio()])}><Plus className="mr-1 h-3.5 w-3.5" /> Adicionar</Btn>
        </div>
    )
}
