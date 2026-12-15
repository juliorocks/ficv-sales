// Cadastro de supervisores dos polos: dados de contato (aparecem no painel do polo) e vínculo com vários polos de uma vez.
import { useRef, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { ImagePlus, Loader2, Mail, MessageCircle, Pencil, Plus, Trash2 } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { withTimeout } from "@/utils/withTimeout"
import { showError, showSuccess } from "@/utils/toast"
import { Modal, Rot } from "@/components/ava-admin/ui"
import { Btn, Inp } from "@/components/cpa/cpaUi"
import { Supervisor, urlArquivo } from "./polosUtil"

type PoloRef = { id: string; nome: string; uf: string | null; supervisor_id: string | null }
const foto = (p: string) => (/^https?:/.test(p) ? p : urlArquivo(p))

export function PolosSupervisores() {
    const qc = useQueryClient()
    const [edit, setEdit] = useState<Partial<Supervisor> | null>(null)
    const { data: sups, isLoading } = useQuery({ queryKey: ["polo-supervisores"], queryFn: async () => ((await withTimeout(supabase.from("polo_supervisores").select("*").order("nome"), 15000, "Supervisores")).data ?? []) as Supervisor[] })
    const { data: polos } = useQuery({ queryKey: ["polos-sup-vinculo"], queryFn: async () => ((await supabase.from("polos").select("id,nome,uf,supervisor_id").order("nome")).data ?? []) as PoloRef[] })
    const refresh = () => { qc.invalidateQueries({ queryKey: ["polo-supervisores"] }); qc.invalidateQueries({ queryKey: ["polos-sup-vinculo"] }); qc.invalidateQueries({ queryKey: ["polos"] }) }
    const remover = async (s: Supervisor) => {
        if (!window.confirm(`Excluir o supervisor "${s.nome}"? Os polos dele ficam sem supervisor.`)) return
        await supabase.auth.getSession()
        const { error } = await supabase.from("polo_supervisores").delete().eq("id", s.id)
        if (error) return showError(error.message)
        if (s.foto && !/^https?:/.test(s.foto)) await supabase.storage.from("polo-materiais").remove([s.foto])
        showSuccess("Supervisor excluído"); refresh()
    }
    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
                <p className="text-sm text-[var(--text-muted)]">Cadastre o supervisor uma vez e vincule aos polos. Ele aparece no painel de cada polo vinculado, com e-mail e WhatsApp para contato.</p>
                <Btn size="sm" onClick={() => setEdit({ ativo: true })}><Plus className="mr-1 inline h-3.5 w-3.5" />Novo supervisor</Btn>
            </div>
            {isLoading && <Loader2 className="mx-auto h-5 w-5 animate-spin" />}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {(sups ?? []).map((s) => {
                    const meus = (polos ?? []).filter((p) => p.supervisor_id === s.id)
                    return (
                        <div key={s.id} className="glass-card flex flex-col gap-2 p-4">
                            <div className="flex items-center gap-3">
                                {s.foto ? <img src={foto(s.foto)} alt="" className="h-14 w-14 rounded-full object-cover" /> : <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/15 text-lg font-semibold text-primary">{s.nome.trim()[0]}</div>}
                                <div className="min-w-0 flex-1"><p className="truncate font-semibold text-[var(--text-main)]">{s.nome}</p>{!s.ativo && <span className="text-xs text-[var(--text-muted)]">Inativo</span>}</div>
                                <button type="button" aria-label="Editar" className="p-1.5 text-[var(--text-muted)] hover:text-primary" onClick={() => setEdit(s)}><Pencil className="h-4 w-4" /></button>
                                <button type="button" aria-label="Excluir" className="p-1.5 text-[var(--text-muted)] hover:text-red-500" onClick={() => remover(s)}><Trash2 className="h-4 w-4" /></button>
                            </div>
                            <div className="space-y-0.5 text-sm text-[var(--text-muted)]">
                                {s.email && <p className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" />{s.email}</p>}
                                {s.whatsapp && <p className="flex items-center gap-1.5"><MessageCircle className="h-3.5 w-3.5" />{s.whatsapp}</p>}
                            </div>
                            <p className="text-xs text-[var(--text-muted)]">{meus.length ? `${meus.length} polo(s): ${meus.map((p) => p.nome.replace(/^Polo /, "")).join(", ")}` : "Nenhum polo vinculado"}</p>
                        </div>
                    )
                })}
            </div>
            {!isLoading && !(sups ?? []).length && <p className="p-8 text-center text-[var(--text-muted)]">Nenhum supervisor cadastrado.</p>}
            {edit && <SupervisorForm s={edit} polos={polos ?? []} sups={sups ?? []} onClose={() => setEdit(null)} onOk={() => { setEdit(null); refresh() }} />}
        </div>
    )
}

function SupervisorForm({ s, polos, sups, onClose, onOk }: { s: Partial<Supervisor>; polos: PoloRef[]; sups: Supervisor[]; onClose: () => void; onOk: () => void }) {
    const [f, setF] = useState<Partial<Supervisor>>(s)
    const [sel, setSel] = useState<Set<string>>(new Set(polos.filter((p) => s.id && p.supervisor_id === s.id).map((p) => p.id)))
    const [busca, setBusca] = useState("")
    const [subindo, setSubindo] = useState(false)
    const [ocupado, setOcupado] = useState(false)
    const ref = useRef<HTMLInputElement>(null)
    const nomeSup = (id: string | null) => sups.find((x) => x.id === id)?.nome
    const enviar = async (file: File | undefined) => {
        if (!file) return
        if (!file.type.startsWith("image/")) return showError("Escolha uma imagem (JPG, PNG ou WebP).")
        setSubindo(true)
        try {
            const bmp = await createImageBitmap(file)
            const lado = Math.min(bmp.width, bmp.height), k = Math.min(1, 400 / lado)
            const c = document.createElement("canvas"); c.width = c.height = Math.round(lado * k)
            c.getContext("2d")!.drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, c.width, c.height)
            const blob: Blob | null = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85))
            if (!blob) throw new Error("Não foi possível ler a imagem.")
            await supabase.auth.getSession()
            const caminho = `supervisores/${crypto.randomUUID()}.jpg`
            const up = await supabase.storage.from("polo-materiais").upload(caminho, blob, { contentType: "image/jpeg" })
            if (up.error) throw up.error
            setF((x) => ({ ...x, foto: caminho }))
        } catch (e) { showError((e as Error).message) } finally { setSubindo(false) }
    }
    const salvar = async () => {
        if (!f.nome?.trim()) return showError("Informe o nome do supervisor.")
        if (f.email && !/^\S+@\S+\.\S+$/.test(f.email.trim())) return showError("E-mail inválido.")
        setOcupado(true)
        try {
            await supabase.auth.getSession()
            const corpo = { nome: f.nome.trim(), email: f.email?.trim() || null, whatsapp: f.whatsapp?.trim() || null, foto: f.foto || null, ativo: f.ativo !== false }
            const q = f.id ? supabase.from("polo_supervisores").update(corpo).eq("id", f.id) : supabase.from("polo_supervisores").insert(corpo)
            const { data, error } = await withTimeout(q.select("id"), 15000, "Salvar supervisor")
            if (error) throw error
            const id = f.id ?? data?.[0]?.id
            if (!id) throw new Error("Não foi possível salvar (sessão expirada?). Entre de novo.")
            const antes = polos.filter((p) => p.supervisor_id === id).map((p) => p.id)
            const tirar = antes.filter((x) => !sel.has(x)), por = [...sel]
            if (tirar.length) { const r = await supabase.from("polos").update({ supervisor_id: null }).in("id", tirar); if (r.error) throw r.error }
            if (por.length) { const r = await supabase.from("polos").update({ supervisor_id: id }).in("id", por).select("id"); if (r.error) throw r.error }
            if (s.foto && !/^https?:/.test(s.foto) && s.foto !== (f.foto ?? null)) await supabase.storage.from("polo-materiais").remove([s.foto])
            showSuccess("Supervisor salvo"); onOk()
        } catch (e) { showError((e as Error).message) } finally { setOcupado(false) }
    }
    const lista = polos.filter((p) => !busca || p.nome.toLowerCase().includes(busca.toLowerCase()))
    return (
        <Modal titulo={f.id ? "Editar supervisor" : "Novo supervisor"} onClose={onClose} largura="max-w-2xl">
            <div className="flex items-center gap-3">
                <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => { enviar(e.target.files?.[0]); e.target.value = "" }} />
                {f.foto ? <img src={foto(f.foto)} alt="" className="h-16 w-16 rounded-full object-cover" /> : <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--bg-card)] text-xs text-[var(--text-muted)] ring-1 ring-[var(--border)]">sem foto</div>}
                <Btn variant="outline" size="sm" disabled={subindo} onClick={() => ref.current?.click()}><ImagePlus className="mr-1 inline h-3.5 w-3.5" />{subindo ? "Enviando…" : f.foto ? "Trocar foto" : "Escolher foto"}</Btn>
                {f.foto && <button type="button" className="text-sm text-red-500" onClick={() => setF((x) => ({ ...x, foto: null }))}>Remover</button>}
            </div>
            <Rot>Nome</Rot><Inp placeholder="Digite o nome do supervisor" value={f.nome ?? ""} onChange={(e) => setF({ ...f, nome: e.target.value })} />
            <div className="grid gap-3 sm:grid-cols-2">
                <div><Rot>E-mail</Rot><Inp type="email" placeholder="supervisor@exemplo.com.br" value={f.email ?? ""} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
                <div><Rot>WhatsApp</Rot><Inp placeholder="(00) 00000-0000" value={f.whatsapp ?? ""} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} /></div>
            </div>
            <div className="mt-3 flex items-center justify-between"><Rot>Polos deste supervisor ({sel.size})</Rot>
                <div className="flex items-center gap-2 text-xs"><button type="button" className="text-primary hover:underline" onClick={() => setSel(new Set(polos.map((p) => p.id)))}>Marcar todos</button><button type="button" className="text-[var(--text-muted)] hover:underline" onClick={() => setSel(new Set())}>Limpar</button></div></div>
            <Inp placeholder="Buscar polo" value={busca} onChange={(e) => setBusca(e.target.value)} />
            <div className="mt-2 grid max-h-56 gap-1 overflow-y-auto sm:grid-cols-2">
                {lista.map((p) => { const outro = p.supervisor_id && p.supervisor_id !== f.id ? nomeSup(p.supervisor_id) : null
                    return <label key={p.id} className="flex items-center gap-2 rounded-lg bg-[var(--bg-card)] px-2 py-1.5 text-sm text-[var(--text-main)]"><input type="checkbox" checked={sel.has(p.id)} onChange={() => setSel((x) => { const n = new Set(x); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n })} /><span className="min-w-0 flex-1 truncate">{p.nome}</span>{outro && <span className="shrink-0 text-[11px] text-[var(--text-muted)]">hoje: {outro}</span>}</label> })}
            </div>
            <label className="mt-4 flex items-center gap-1.5 text-sm text-[var(--text-main)]"><input type="checkbox" checked={f.ativo !== false} onChange={(e) => setF({ ...f, ativo: e.target.checked })} />Ativo (inativo não aparece no painel do polo)</label>
            <div className="mt-5 flex justify-end gap-2"><Btn variant="outline" onClick={onClose}>Cancelar</Btn><Btn disabled={ocupado} onClick={salvar}>{ocupado ? "Salvando…" : "Salvar"}</Btn></div>
        </Modal>
    )
}
