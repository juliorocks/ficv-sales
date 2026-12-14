// Materiais de divulgação e marketing dos polos (arquivos ou links), por categoria, curso, polo e validade.
import { useRef, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Download, ExternalLink, Loader2, Pencil, Plus, Star, Trash2, Upload } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { withTimeout } from "@/utils/withTimeout"
import { showError, showSuccess } from "@/utils/toast"
import { Modal, Rot } from "@/components/ava-admin/ui"
import { Btn, CAMPO, Inp } from "@/components/cpa/cpaUi"
import { CATEGORIAS, Material, Polo, dataBr, fmtBytes, urlArquivo } from "./polosUtil"

const vazio = (): Partial<Material> => ({ titulo: "", descricao: "", categoria: "geral", tipo: "arquivo", url: "", curso_chave: "", polo_id: null, inicio: null, fim: null, ativo: true, destaque: false, ordem: 0 })
const nomeCat = (c: string) => CATEGORIAS.find(([k]) => k === c)?.[1] ?? c
const vigente = (m: Material) => { const h = new Date().toISOString().slice(0, 10); return m.ativo && (!m.inicio || m.inicio <= h) && (!m.fim || m.fim >= h) }

export function PolosMateriais() {
    const qc = useQueryClient()
    const [cat, setCat] = useState("todas")
    const [q, setQ] = useState("")
    const [edit, setEdit] = useState<Partial<Material> | null>(null)
    const { data: polos } = useQuery({ queryKey: ["polos-lista"], queryFn: async () => ((await supabase.from("polos").select("id,nome").order("nome")).data ?? []) as Polo[] })
    const { data: lista, isLoading } = useQuery({
        queryKey: ["polo-materiais"],
        queryFn: async () => {
            const { data, error } = await withTimeout(supabase.from("polo_materiais").select("*").order("destaque", { ascending: false }).order("ordem").order("criado_em", { ascending: false }), 20000, "Materiais")
            if (error) throw error
            return (data ?? []) as Material[]
        },
    })
    const itens = (lista ?? []).filter((m) => (cat === "todas" || m.categoria === cat) && (!q || `${m.titulo} ${m.descricao ?? ""}`.toLowerCase().includes(q.toLowerCase())))
    const poloNome = (id: string | null) => (id ? (polos ?? []).find((p) => p.id === id)?.nome ?? "Polo" : "Todos os polos")
    const remover = async (m: Material) => {
        if (!window.confirm(`Excluir "${m.titulo}"?`)) return
        await supabase.auth.getSession()
        const { error } = await supabase.from("polo_materiais").delete().eq("id", m.id)
        if (error) return showError(error.message)
        if (m.arquivo_path) await supabase.storage.from("polo-materiais").remove([m.arquivo_path])
        showSuccess("Material excluído"); qc.invalidateQueries({ queryKey: ["polo-materiais"] })
    }

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                {[["todas", "Todos"], ...CATEGORIAS].map(([k, n]) => <button key={k} type="button" onClick={() => setCat(k)} className={`rounded-full px-3 py-1.5 text-sm ${cat === k ? "bg-primary text-white" : "bg-[var(--bg-card)] ring-1 ring-[var(--border)] text-[var(--text-main)]"}`}>{n}</button>)}
                <Inp className="!w-56" placeholder="Buscar material" value={q} onChange={(e) => setQ(e.target.value)} />
                <Btn size="sm" className="ml-auto" onClick={() => setEdit(vazio())}><Plus className="mr-1 inline h-3.5 w-3.5" />Novo material</Btn>
            </div>
            {isLoading && <Loader2 className="mx-auto h-5 w-5 animate-spin" />}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {itens.map((m) => (
                    <div key={m.id} className="glass-card flex flex-col gap-2 p-4">
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0"><p className="truncate font-semibold text-[var(--text-main)]">{m.destaque && <Star className="mr-1 inline h-3.5 w-3.5 fill-amber-400 text-amber-400" />}{m.titulo}</p>
                                <p className="text-xs text-[var(--text-muted)]">{nomeCat(m.categoria)} · {poloNome(m.polo_id)}</p></div>
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${vigente(m) ? "bg-emerald-500/15 text-emerald-600" : "bg-slate-500/15 text-slate-500"}`}>{!m.ativo ? "Inativo" : vigente(m) ? "No ar" : "Fora do prazo"}</span>
                        </div>
                        {m.descricao && <p className="line-clamp-3 text-sm text-[var(--text-muted)]">{m.descricao}</p>}
                        <p className="text-xs text-[var(--text-muted)]">{m.tipo === "arquivo" ? `${m.nome_arquivo ?? "arquivo"} ${fmtBytes(m.tamanho)}` : "Link externo"}{(m.inicio || m.fim) && ` · ${m.inicio ? dataBr(m.inicio) : "…"} a ${m.fim ? dataBr(m.fim) : "…"}`} · {m.downloads} acesso(s)</p>
                        <div className="mt-auto flex items-center gap-1 pt-1">
                            <a className="inline-flex items-center gap-1 text-sm text-primary hover:underline" target="_blank" rel="noreferrer" href={m.tipo === "arquivo" && m.arquivo_path ? urlArquivo(m.arquivo_path) : m.url ?? "#"}>{m.tipo === "arquivo" ? <Download className="h-3.5 w-3.5" /> : <ExternalLink className="h-3.5 w-3.5" />}Abrir</a>
                            <button type="button" aria-label="Editar" className="ml-auto p-1.5 text-[var(--text-muted)] hover:text-primary" onClick={() => setEdit(m)}><Pencil className="h-4 w-4" /></button>
                            <button type="button" aria-label="Excluir" className="p-1.5 text-[var(--text-muted)] hover:text-red-500" onClick={() => remover(m)}><Trash2 className="h-4 w-4" /></button>
                        </div>
                    </div>
                ))}
            </div>
            {!isLoading && !itens.length && <p className="p-8 text-center text-[var(--text-muted)]">Nenhum material. Cadastre logos, artes de campanha, apresentações, tabelas de preço e roteiros para os polos usarem.</p>}
            {edit && <MaterialForm m={edit} polos={polos ?? []} onClose={() => setEdit(null)} onOk={() => { setEdit(null); qc.invalidateQueries({ queryKey: ["polo-materiais"] }) }} />}
        </div>
    )
}

function MaterialForm({ m, polos, onClose, onOk }: { m: Partial<Material>; polos: Polo[]; onClose: () => void; onOk: () => void }) {
    const [f, setF] = useState<Partial<Material>>(m)
    const [arq, setArq] = useState<File | null>(null)
    const [ocupado, setOcupado] = useState(false)
    const ref = useRef<HTMLInputElement>(null)
    const set = (k: keyof Material, v: unknown) => setF((x) => ({ ...x, [k]: v }))
    const salvar = async () => {
        if (!f.titulo?.trim()) return showError("Dê um título ao material.")
        if (f.tipo === "link" && !/^https?:\/\//.test(f.url ?? "")) return showError("O link precisa começar com https://")
        if (f.tipo === "arquivo" && !arq && !f.arquivo_path) return showError("Escolha o arquivo.")
        if (arq && arq.size > 30 * 1048576) return showError("Arquivo acima de 30 MB.")
        setOcupado(true)
        try {
            await supabase.auth.getSession()
            const row: Record<string, unknown> = {
                titulo: f.titulo!.trim(), descricao: f.descricao || null, categoria: f.categoria, tipo: f.tipo,
                url: f.tipo === "link" ? f.url : null, curso_chave: f.curso_chave || null, polo_id: f.polo_id || null,
                inicio: f.inicio || null, fim: f.fim || null, ativo: !!f.ativo, destaque: !!f.destaque, ordem: Number(f.ordem) || 0,
            }
            if (f.tipo === "link") Object.assign(row, { arquivo_path: null, nome_arquivo: null, mime: null, tamanho: null })
            let antigo: string | null = null
            if (f.tipo === "arquivo" && arq) {
                const path = `${new Date().getFullYear()}/${crypto.randomUUID()}-${arq.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_")}`
                const up = await supabase.storage.from("polo-materiais").upload(path, arq, { contentType: arq.type || undefined })
                if (up.error) throw up.error
                antigo = f.arquivo_path ?? null
                Object.assign(row, { arquivo_path: path, nome_arquivo: arq.name, mime: arq.type || null, tamanho: arq.size })
            }
            const q = f.id ? supabase.from("polo_materiais").update(row).eq("id", f.id).select("id") : supabase.from("polo_materiais").insert(row).select("id")
            const { data, error } = await withTimeout(q, 20000, "Salvar")
            if (error) throw error
            if (!data?.length) throw new Error("Não foi possível salvar (sessão expirada?). Entre de novo.")
            if (antigo) await supabase.storage.from("polo-materiais").remove([antigo])
            showSuccess("Material salvo"); onOk()
        } catch (e) { showError((e as Error).message) } finally { setOcupado(false) }
    }
    return (
        <Modal titulo={f.id ? "Editar material" : "Novo material"} onClose={onClose} largura="max-w-2xl">
            <Rot>Título</Rot><Inp placeholder="Ex.: Arte da campanha de matrículas 2027.1" value={f.titulo ?? ""} onChange={(e) => set("titulo", e.target.value)} />
            <Rot>Descrição</Rot><textarea className={CAMPO} rows={3} placeholder="Para que serve e como usar" value={f.descricao ?? ""} onChange={(e) => set("descricao", e.target.value)} />
            <div className="grid gap-3 sm:grid-cols-2">
                <div><Rot>Categoria</Rot><select className={CAMPO} value={f.categoria} onChange={(e) => set("categoria", e.target.value)}>{CATEGORIAS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>
                <div><Rot>Quem vê</Rot><select className={CAMPO} value={f.polo_id ?? ""} onChange={(e) => set("polo_id", e.target.value || null)}><option value="">Todos os polos</option>{polos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></div>
                <div><Rot>Início da validade</Rot><Inp type="date" value={f.inicio ?? ""} onChange={(e) => set("inicio", e.target.value || null)} /></div>
                <div><Rot>Fim da validade</Rot><Inp type="date" value={f.fim ?? ""} onChange={(e) => set("fim", e.target.value || null)} /></div>
                <div><Rot>Curso (opcional)</Rot><Inp placeholder="Ex.: Direito" value={f.curso_chave ?? ""} onChange={(e) => set("curso_chave", e.target.value)} /></div>
                <div><Rot>Ordem</Rot><Inp type="number" placeholder="0" value={f.ordem ?? 0} onChange={(e) => set("ordem", e.target.value)} /></div>
            </div>
            <Rot>Conteúdo</Rot>
            <div className="mb-2 flex gap-2">{(["arquivo", "link"] as const).map((t) => <button key={t} type="button" onClick={() => set("tipo", t)} className={`rounded-full px-3 py-1 text-sm ${f.tipo === t ? "bg-primary text-white" : "bg-[var(--bg-card)] ring-1 ring-[var(--border)]"}`}>{t === "arquivo" ? "Arquivo" : "Link"}</button>)}</div>
            {f.tipo === "link" ? <Inp placeholder="https://..." value={f.url ?? ""} onChange={(e) => set("url", e.target.value)} /> : (
                <div>
                    <input ref={ref} type="file" className="hidden" onChange={(e) => setArq(e.target.files?.[0] ?? null)} />
                    <Btn variant="outline" size="sm" onClick={() => ref.current?.click()}><Upload className="mr-1 inline h-3.5 w-3.5" />{arq ? "Trocar arquivo" : f.arquivo_path ? "Substituir arquivo" : "Escolher arquivo"}</Btn>
                    <span className="ml-2 text-xs text-[var(--text-muted)]">{arq ? `${arq.name} (${fmtBytes(arq.size)})` : f.nome_arquivo ?? "até 30 MB"}</span>
                </div>
            )}
            <div className="mt-4 flex flex-wrap gap-4 text-sm text-[var(--text-main)]">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={!!f.ativo} onChange={(e) => set("ativo", e.target.checked)} />Ativo</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={!!f.destaque} onChange={(e) => set("destaque", e.target.checked)} />Destaque (aparece primeiro)</label>
            </div>
            <div className="mt-5 flex justify-end gap-2"><Btn variant="outline" onClick={onClose}>Cancelar</Btn><Btn disabled={ocupado} onClick={salvar}>{ocupado ? "Salvando…" : "Salvar"}</Btn></div>
        </Modal>
    )
}
