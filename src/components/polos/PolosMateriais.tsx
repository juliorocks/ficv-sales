// Materiais de divulgação e marketing dos polos (arquivos ou links), por categoria, curso, polo e validade.
import { useRef, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Download, ExternalLink, Loader2, Pencil, Plus, Star, Trash2, Upload } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { withTimeout } from "@/utils/withTimeout"
import { showError, showSuccess } from "@/utils/toast"
import { Modal, Rot } from "@/components/ava-admin/ui"
import { Btn, CAMPO, Inp } from "@/components/cpa/cpaUi"
import { Miniatura } from "./Miniatura"
import { gerarMiniatura } from "./miniaturas"
import { CATEGORIAS, Material, Polo, dataBr, fmtBytes, urlArquivo } from "./polosUtil"

const MAX_MB = 100
const semExt = (n: string) => n.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim()
const vazio = (): Partial<Material> => ({ titulo: "", descricao: "", categoria: "geral", pasta: "", tipo: "arquivo", url: "", curso_chave: "", polo_id: null, inicio: null, fim: null, ativo: true, destaque: false, ordem: 0 })
export const limpaPasta = (p?: string | null) => { const r = (p ?? "").split("/").map((x) => x.trim()).filter(Boolean).join("/"); return r || null }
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
    const [gerando, setGerando] = useState("")
    const faltam = (lista ?? []).filter((m) => m.tipo === "arquivo" && m.arquivo_path && !m.miniatura_path && /\.(pdf|png|jpe?g|gif|webp|mp4|mov|webm)$/i.test(m.nome_arquivo ?? ""))
    const gerarFaltantes = async () => {
        let ok = 0
        await supabase.auth.getSession()
        for (const [i, m] of faltam.entries()) {
            setGerando(`${i + 1}/${faltam.length}`)
            try {
                const r = await fetch(urlArquivo(m.arquivo_path!)); if (!r.ok) continue
                const mini = await gerarMiniatura(await r.blob(), m.mime, m.nome_arquivo ?? "")
                if (!mini) continue
                const mp = m.arquivo_path!.replace(/[^/]+$/, `mini-${crypto.randomUUID()}.jpg`)
                const up = await supabase.storage.from("polo-materiais").upload(mp, mini, { contentType: "image/jpeg" })
                if (up.error) continue
                const { data } = await supabase.from("polo_materiais").update({ miniatura_path: mp }).eq("id", m.id).select("id")
                if (data?.length) ok++
            } catch { /* segue para o próximo */ }
        }
        setGerando(""); showSuccess(`${ok} miniatura(s) gerada(s)`); qc.invalidateQueries({ queryKey: ["polo-materiais"] })
    }
    const remover = async (m: Material) => {
        if (!window.confirm(`Excluir "${m.titulo}"?`)) return
        await supabase.auth.getSession()
        const { error } = await supabase.from("polo_materiais").delete().eq("id", m.id)
        if (error) return showError(error.message)
        const rm = [m.arquivo_path, m.miniatura_path].filter(Boolean) as string[]
        if (rm.length) await supabase.storage.from("polo-materiais").remove(rm)
        showSuccess("Material excluído"); qc.invalidateQueries({ queryKey: ["polo-materiais"] })
    }

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                {[["todas", "Todos"], ...CATEGORIAS].map(([k, n]) => <button key={k} type="button" onClick={() => setCat(k)} className={`rounded-full px-3 py-1.5 text-sm ${cat === k ? "bg-primary text-white" : "bg-[var(--bg-card)] ring-1 ring-[var(--border)] text-[var(--text-main)]"}`}>{n}</button>)}
                <Inp className="!w-56" placeholder="Buscar material" value={q} onChange={(e) => setQ(e.target.value)} />
                {faltam.length > 0 && <Btn size="sm" variant="outline" className="ml-auto" disabled={!!gerando} onClick={gerarFaltantes}>{gerando ? `Gerando ${gerando}…` : `Gerar miniaturas (${faltam.length})`}</Btn>}
                <Btn size="sm" className={faltam.length ? "" : "ml-auto"} onClick={() => setEdit(vazio())}><Plus className="mr-1 inline h-3.5 w-3.5" />Novo material</Btn>
            </div>
            {isLoading && <Loader2 className="mx-auto h-5 w-5 animate-spin" />}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {itens.map((m) => (
                    <div key={m.id} className="glass-card flex flex-col gap-2 overflow-hidden p-4">
                        <a href={m.tipo === "arquivo" && m.arquivo_path ? urlArquivo(m.arquivo_path) : m.url ?? "#"} target="_blank" rel="noreferrer" aria-label={`Abrir ${m.titulo}`}><Miniatura m={m} className="-mx-4 -mt-4 mb-1 h-36" /></a>
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0"><p className="truncate font-semibold text-[var(--text-main)]">{m.destaque && <Star className="mr-1 inline h-3.5 w-3.5 fill-amber-400 text-amber-400" />}{m.titulo}</p>
                                <p className="text-xs text-[var(--text-muted)]">{m.pasta ?? nomeCat(m.categoria)} · {poloNome(m.polo_id)}</p></div>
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
            {edit && <MaterialForm m={edit} polos={polos ?? []} pastas={Array.from(new Set((lista ?? []).map((x) => x.pasta).filter(Boolean) as string[])).sort()} onClose={() => setEdit(null)} onOk={() => { setEdit(null); qc.invalidateQueries({ queryKey: ["polo-materiais"] }) }} />}
        </div>
    )
}

function MaterialForm({ m, polos, pastas, onClose, onOk }: { m: Partial<Material>; polos: Polo[]; pastas: string[]; onClose: () => void; onOk: () => void }) {
    const [f, setF] = useState<Partial<Material>>(m)
    const [arqs, setArqs] = useState<File[]>([])
    const [feitos, setFeitos] = useState(0)
    const [arrasto, setArrasto] = useState(false)
    const arq = arqs[0] ?? null
    const editando = !!f.id
    const addArqs = (fl: FileList | File[] | null) => {
        const novos = Array.from(fl ?? [])
        if (!novos.length) return
        const grandes = novos.filter((x) => x.size > MAX_MB * 1048576)
        if (grandes.length) showError(`Acima de ${MAX_MB} MB (não adicionado): ${grandes.map((x) => x.name).join(", ")}`)
        const ok = novos.filter((x) => x.size <= MAX_MB * 1048576)
        setArqs((a) => (editando ? ok.slice(0, 1) : [...a, ...ok.filter((x) => !a.some((y) => y.name === x.name && y.size === x.size))]))
    }
    const [ocupado, setOcupado] = useState(false)
    const ref = useRef<HTMLInputElement>(null)
    const set = (k: keyof Material, v: unknown) => setF((x) => ({ ...x, [k]: v }))
    const salvar = async () => {
        const multi = !editando && f.tipo === "arquivo"
        const soLinks = !editando && f.tipo === "link"
        if (!multi && !f.titulo?.trim() && !soLinks) return showError("Dê um título ao material.")
        if (multi && !arqs.length) return showError("Escolha ao menos um arquivo.")
        if (f.tipo === "link" && editando && !/^https?:\/\//.test(f.url ?? "")) return showError("O link precisa começar com https://")
        const links = !editando && f.tipo === "link"
            ? (f.url ?? "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.indexOf("|"); return i > 0 && /^https?:\/\//.test(l.slice(i + 1).trim()) ? { nome: l.slice(0, i).trim(), url: l.slice(i + 1).trim() } : { nome: "", url: l } })
            : []
        if (!editando && f.tipo === "link") {
            if (!links.length) return showError("Cole ao menos um link.")
            const ruim = links.find((l) => !/^https?:\/\/\S+$/.test(l.url))
            if (ruim) return showError(`Link inválido (precisa começar com https://): ${ruim.url}`)
        }
        if (f.tipo === "arquivo" && editando && !arq && !f.arquivo_path) return showError("Escolha o arquivo.")
        setOcupado(true); setFeitos(0)
        try {
            await supabase.auth.getSession()
            const comum: Record<string, unknown> = {
                descricao: f.descricao || null, categoria: f.categoria, pasta: limpaPasta(f.pasta), tipo: f.tipo,
                curso_chave: f.curso_chave || null, polo_id: f.polo_id || null,
                inicio: f.inicio || null, fim: f.fim || null, ativo: !!f.ativo, destaque: !!f.destaque, ordem: Number(f.ordem) || 0,
            }
            const subir = async (file: File) => {
                const path = `${new Date().getFullYear()}/${crypto.randomUUID()}-${file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_")}`
                const up = await supabase.storage.from("polo-materiais").upload(path, file, { contentType: file.type || undefined })
                if (up.error) throw new Error(`${file.name}: ${up.error.message}`)
                let miniatura_path: string | null = null
                const mini = await gerarMiniatura(file, file.type || null, file.name)
                if (mini) {
                    const mp = path.replace(/[^/]+$/, `mini-${crypto.randomUUID()}.jpg`)
                    const r = await supabase.storage.from("polo-materiais").upload(mp, mini, { contentType: "image/jpeg" })
                    if (!r.error) miniatura_path = mp
                }
                return { arquivo_path: path, miniatura_path, nome_arquivo: file.name, mime: file.type || null, tamanho: file.size }
            }
            if (multi) {
                const falhas: string[] = []
                for (const file of arqs) {
                    try {
                        const info = await subir(file)
                        const titulo = arqs.length === 1 && f.titulo?.trim() ? f.titulo.trim() : f.titulo?.trim() ? `${f.titulo.trim()} · ${semExt(file.name)}` : semExt(file.name)
                        const { data, error } = await withTimeout(supabase.from("polo_materiais").insert({ ...comum, ...info, titulo, url: null }).select("id"), 20000, "Salvar")
                        if (error || !data?.length) { await supabase.storage.from("polo-materiais").remove([info.arquivo_path, info.miniatura_path].filter(Boolean) as string[]); throw new Error(error?.message ?? "não salvou") }
                    } catch (e) { falhas.push(`${file.name} (${(e as Error).message})`) }
                    setFeitos((n) => n + 1)
                }
                if (falhas.length) { showError(`Não enviados: ${falhas.join("; ")}`); if (falhas.length < arqs.length) onOk(); return }
                showSuccess(arqs.length === 1 ? "Material salvo" : `${arqs.length} materiais enviados`); onOk(); return
            }
            if (soLinks) {
                const hostDe = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, "") } catch { return u } }
                const linhas = links.map((l) => ({ ...comum, titulo: l.nome ? (f.titulo?.trim() && links.length > 1 ? `${f.titulo.trim()} · ${l.nome}` : l.nome) : f.titulo?.trim() && links.length === 1 ? f.titulo.trim() : f.titulo?.trim() ? `${f.titulo.trim()} · ${hostDe(l.url)}` : hostDe(l.url), url: l.url }))
                const { data, error } = await withTimeout(supabase.from("polo_materiais").insert(linhas).select("id"), 20000, "Salvar")
                if (error) throw error
                if (!data?.length) throw new Error("Não foi possível salvar (sessão expirada?). Entre de novo.")
                showSuccess(linhas.length === 1 ? "Material salvo" : `${linhas.length} links salvos`); onOk(); return
            }
            const row: Record<string, unknown> = { ...comum, titulo: f.titulo!.trim(), url: f.tipo === "link" ? f.url : null }
            if (f.tipo === "link") Object.assign(row, { arquivo_path: null, miniatura_path: null, nome_arquivo: null, mime: null, tamanho: null })
            let antigo: string[] = []
            if (f.tipo === "arquivo" && arq) { antigo = [f.arquivo_path, f.miniatura_path].filter(Boolean) as string[]; Object.assign(row, await subir(arq)) }
            const q = f.id ? supabase.from("polo_materiais").update(row).eq("id", f.id).select("id") : supabase.from("polo_materiais").insert(row).select("id")
            const { data, error } = await withTimeout(q, 20000, "Salvar")
            if (error) throw error
            if (!data?.length) throw new Error("Não foi possível salvar (sessão expirada?). Entre de novo.")
            if (antigo.length) await supabase.storage.from("polo-materiais").remove(antigo)
            showSuccess("Material salvo"); onOk()
        } catch (e) { showError((e as Error).message) } finally { setOcupado(false) }
    }
    return (
        <Modal titulo={f.id ? "Editar material" : "Novo material"} onClose={onClose} largura="max-w-2xl">
            <Rot>{!editando ? "Título (opcional: sem ele, usa o nome do arquivo ou do link)" : "Título"}</Rot><Inp placeholder="Ex.: Arte da campanha de matrículas 2027.1" value={f.titulo ?? ""} onChange={(e) => set("titulo", e.target.value)} />
            <Rot>Descrição</Rot><textarea className={CAMPO} rows={3} placeholder="Para que serve e como usar" value={f.descricao ?? ""} onChange={(e) => set("descricao", e.target.value)} />
            <div className="grid gap-3 sm:grid-cols-2">
                <div><Rot>Categoria</Rot><select className={CAMPO} value={f.categoria} onChange={(e) => set("categoria", e.target.value)}>{CATEGORIAS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>
                <div className="sm:col-span-2"><Rot>Pasta (use / para subpastas; vazio = pasta da categoria)</Rot><Inp list="pastas-polo" placeholder="Ex.: Campanhas/2027.1 ou Logos" value={f.pasta ?? ""} onChange={(e) => set("pasta", e.target.value)} /><datalist id="pastas-polo">{pastas.map((p) => <option key={p} value={p} />)}</datalist></div>
                <div><Rot>Quem vê</Rot><select className={CAMPO} value={f.polo_id ?? ""} onChange={(e) => set("polo_id", e.target.value || null)}><option value="">Todos os polos</option>{polos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></div>
                <div><Rot>Início da validade</Rot><Inp type="date" value={f.inicio ?? ""} onChange={(e) => set("inicio", e.target.value || null)} /></div>
                <div><Rot>Fim da validade</Rot><Inp type="date" value={f.fim ?? ""} onChange={(e) => set("fim", e.target.value || null)} /></div>
                <div><Rot>Curso (opcional)</Rot><Inp placeholder="Ex.: Direito" value={f.curso_chave ?? ""} onChange={(e) => set("curso_chave", e.target.value)} /></div>
                <div><Rot>Ordem</Rot><Inp type="number" placeholder="0" value={f.ordem ?? 0} onChange={(e) => set("ordem", e.target.value)} /></div>
            </div>
            <Rot>Conteúdo</Rot>
            <div className="mb-2 flex gap-2">{(["arquivo", "link"] as const).map((t) => <button key={t} type="button" onClick={() => set("tipo", t)} className={`rounded-full px-3 py-1 text-sm ${f.tipo === t ? "bg-primary text-white" : "bg-[var(--bg-card)] ring-1 ring-[var(--border)]"}`}>{t === "arquivo" ? "Arquivo" : "Link"}</button>)}</div>
            {f.tipo === "link" ? (editando ? <Inp placeholder="https://..." value={f.url ?? ""} onChange={(e) => set("url", e.target.value)} /> : (
                <div>
                    <textarea className={CAMPO} rows={4} placeholder={"Cole um ou vários links, um por linha.\nPara dar nome: Nome do material | https://..."} value={f.url ?? ""} onChange={(e) => set("url", e.target.value)} />
                    <p className="mt-1 text-xs text-[var(--text-muted)]">Drive, YouTube, Canva, Instagram, site… qualquer endereço que comece com https://. Cada linha vira um material.</p>
                </div>
            )) : (
                <div>
                    <input ref={ref} type="file" multiple={!editando} accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.svg,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.mp4,.mov,.webm,.mp3,.zip,.txt,.csv" className="hidden" onChange={(e) => { addArqs(e.target.files); e.target.value = "" }} />
                    <div onDragOver={(e) => { e.preventDefault(); setArrasto(true) }} onDragLeave={() => setArrasto(false)} onDrop={(e) => { e.preventDefault(); setArrasto(false); addArqs(e.dataTransfer.files) }}
                        className={`rounded-xl border-2 border-dashed p-4 text-center ${arrasto ? "border-primary bg-primary/5" : "border-[var(--border)]"}`}>
                        <Btn variant="outline" size="sm" onClick={() => ref.current?.click()}><Upload className="mr-1 inline h-3.5 w-3.5" />{editando ? (f.arquivo_path || arq ? "Substituir arquivo" : "Escolher arquivo") : "Escolher arquivos"}</Btn>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">{editando ? "" : "ou arraste vários arquivos para cá · "}PDF, imagens, Word, Excel, PowerPoint, vídeos (MP4), ZIP… até {MAX_MB} MB cada</p>
                        {editando && !arq && f.nome_arquivo && <p className="mt-1 text-xs text-[var(--text-main)]">Atual: {f.nome_arquivo}</p>}
                    </div>
                    {arqs.length > 0 && (
                        <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto">
                            {arqs.map((a, i) => <li key={`${a.name}-${i}`} className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-card)] px-2 py-1 text-sm"><span className="min-w-0 truncate">{a.name} <span className="text-xs text-[var(--text-muted)]">{fmtBytes(a.size)}</span></span><button type="button" aria-label="Tirar da lista" className="p-1 text-[var(--text-muted)] hover:text-red-500" disabled={ocupado} onClick={() => setArqs((x) => x.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></button></li>)}
                        </ul>
                    )}
                </div>
            )}
            <div className="mt-4 flex flex-wrap gap-4 text-sm text-[var(--text-main)]">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={!!f.ativo} onChange={(e) => set("ativo", e.target.checked)} />Ativo</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={!!f.destaque} onChange={(e) => set("destaque", e.target.checked)} />Destaque (aparece primeiro)</label>
            </div>
            <div className="mt-5 flex justify-end gap-2"><Btn variant="outline" onClick={onClose}>Cancelar</Btn><Btn disabled={ocupado} onClick={salvar}>{ocupado ? (arqs.length > 1 ? `Enviando ${feitos}/${arqs.length}…` : "Salvando…") : !editando && f.tipo === "arquivo" && arqs.length > 1 ? `Enviar ${arqs.length} arquivos` : "Salvar"}</Btn></div>
        </Modal>
    )
}
