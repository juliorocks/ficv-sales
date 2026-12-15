import { useMemo, useRef, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { ImagePlus, ArrowLeft, Copy, ExternalLink, Link2, Loader2, Plus, Search, Trash2 } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { withTimeout } from "@/utils/withTimeout"
import { showError, showSuccess } from "@/utils/toast"
import { Modal, Rot } from "@/components/ava-admin/ui"
import { Btn, CAMPO, Inp } from "@/components/cpa/cpaUi"
import { UF_PATH } from "./ufPaths"
import { PoloAcessos } from "./PoloAcessos"
import { urlArquivo, BASES, NIVEIS, Polo, Regra, codigoDe, codigoPadrao, nomePadrao, copiar, linkMatricula, linkPainelPolo, regraTexto } from "./polosUtil"

const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"]
const NOME_UF: Record<string, string> = { AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins" }
const VAZIO: Partial<Polo> = { codigo: "", nome: "", publicar_site: true, empresa: "faculdade", ativo: true, comissao_tipo: "percentual", comissao_valor: 30, comissao_base: "matricula", repasse_dias: 30 }

export function PolosCadastro() {
    const qc = useQueryClient()
    const [busca, setBusca] = useState("")
    const [filtro, setFiltro] = useState<"ativos" | "todos" | "inativos">("ativos")
    const [edit, setEdit] = useState<Partial<Polo> | null>(null)
    const [ufAberta, setUfAberta] = useState<string | null>(null)
    const { data: polos, isLoading } = useQuery({
        queryKey: ["polos-lista"],
        queryFn: async () => {
            const { data, error } = await withTimeout(supabase.from("polos").select("*").order("uf").order("cidade").order("nome"), 15000, "Polos")
            if (error) throw error
            return (data ?? []) as Polo[]
        },
    })
    const lista = useMemo(() => (polos ?? []).filter((p) => (filtro === "todos" || (filtro === "ativos" ? p.ativo : !p.ativo))
        && (!busca || `${p.nome} ${p.cidade ?? ""} ${p.codigo} ${p.responsavel ?? ""}`.toLowerCase().includes(busca.toLowerCase()))), [polos, busca, filtro])
    const porUf = useMemo(() => { const m = new Map<string, Polo[]>(); for (const p of lista) { const k = p.uf || "Sem estado"; m.set(k, [...(m.get(k) ?? []), p]) } return [...m].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])) }, [lista])
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" /><Inp className="!pl-9" placeholder="Buscar por nome, cidade ou código" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
                <select aria-label="Filtrar por estado" className={`${CAMPO} !w-auto`} value={ufAberta ?? ""} onChange={(e) => setUfAberta(e.target.value || null)}>
                    <option value="">Todos os estados</option>
                    {porUf.map(([uf, itens]) => <option key={uf} value={uf}>{NOME_UF[uf] ? `${NOME_UF[uf]} (${uf})` : uf} · {itens.length}</option>)}
                </select>
                {(["ativos", "inativos", "todos"] as const).map((f) => (
                    <button key={f} type="button" onClick={() => setFiltro(f)} className={`rounded-full px-3 py-1.5 text-sm capitalize ${filtro === f ? "bg-primary text-white" : "bg-[var(--bg-card)] ring-1 ring-[var(--border)] text-[var(--text-main)]"}`}>{f}</button>
                ))}
                <Btn onClick={() => setEdit({ ...VAZIO })}><Plus className="mr-1 inline h-4 w-4" />Novo polo</Btn>
            </div>
            {isLoading ? <div className="glass-card flex items-center gap-2 p-6 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div> : (
                !busca && !ufAberta ? (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {porUf.map(([uf, itens]) => (
                            <button key={uf} type="button" onClick={() => setUfAberta(uf)} className="glass-card flex items-center gap-4 p-4 text-left transition hover:ring-2 hover:ring-primary/40">
                                <svg viewBox="0 0 100 100" className="h-20 w-20 shrink-0" aria-hidden="true">{UF_PATH[uf] ? <path d={UF_PATH[uf]} className="fill-primary/25 stroke-primary" strokeWidth="1.5" strokeLinejoin="round" /> : <circle cx="50" cy="50" r="30" className="fill-primary/20" />}</svg>
                                <div className="min-w-0">
                                    <p className="text-2xl font-bold text-[var(--text-main)]">{uf}</p>
                                    <p className="truncate text-xs text-[var(--text-muted)]">{NOME_UF[uf] ?? ""}</p>
                                    <p className="mt-1 text-sm text-[var(--text-main)]"><b>{itens.length}</b> {itens.length === 1 ? "polo" : "polos"}</p>
                                    <p className="truncate text-xs text-[var(--text-muted)]">{itens.map((p) => p.cidade).filter(Boolean).join(", ")}</p>
                                </div>
                            </button>
                        ))}
                        {!porUf.length && <div className="glass-card col-span-full p-8 text-center text-sm text-[var(--text-muted)]">Nenhum polo por aqui.</div>}
                    </div>
                ) : (
                <div className="space-y-5">
                    {ufAberta && !busca && (
                        <button type="button" onClick={() => setUfAberta(null)} className="inline-flex items-center gap-2 text-sm font-medium text-primary"><ArrowLeft className="h-4 w-4" />Todos os estados</button>
                    )}
                    {porUf.filter(([uf]) => busca || uf === ufAberta).map(([uf, itens]) => (
                        <div key={uf}>
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{NOME_UF[uf] ? `${NOME_UF[uf]} (${uf})` : uf} · {itens.length} {itens.length === 1 ? "polo" : "polos"}</p>
                            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {itens.map((p) => (
                        <div key={p.id} className={`glass-card p-4 ${p.ativo ? "" : "opacity-60"}`}>
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0"><p className="truncate font-semibold text-[var(--text-main)]">{p.nome}</p><p className="text-xs text-[var(--text-muted)]">{[p.cidade, p.uf].filter(Boolean).join(" / ") || "sem cidade"} · {p.empresa === "escola" ? "Escola" : "Faculdade"}</p></div>
                                {!p.ativo && <span className="rounded-full bg-slate-500/15 px-2 py-0.5 text-[10px] text-slate-500">Inativo</span>}
                                {p.ativo && p.publicar_site && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-600">No site</span>}
                            </div>
                            <p className="mt-2 text-sm text-[var(--text-muted)]">Comissão: <b className="text-[var(--text-main)]">{regraTexto(p.comissao_tipo, p.comissao_valor)}</b> · código <code>{p.codigo}</code></p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                <Btn size="sm" variant="outline" onClick={async () => { (await copiar(linkPainelPolo(p.token))) ? showSuccess("Link da página do polo copiado") : showError("Não foi possível copiar") }}><Link2 className="mr-1 inline h-3.5 w-3.5" />Página do polo</Btn>
                                <Btn size="sm" variant="outline" onClick={() => setEdit(p)}>Editar</Btn>
                            </div>
                        </div>
                    ))}
                            </div>
                        </div>
                    ))}
                    {!lista.length && <div className="glass-card p-8 text-center text-sm text-[var(--text-muted)]">Nenhum polo por aqui.</div>}
                </div>
                )
            )}
            {edit && <PoloForm inicial={edit} onClose={() => setEdit(null)} onSaved={() => { qc.invalidateQueries({ queryKey: ["polos-lista"] }); qc.invalidateQueries({ queryKey: ["polos-dashboard"] }) }} />}
        </div>
    )
}

function PoloForm({ inicial, onClose, onSaved }: { inicial: Partial<Polo>; onClose: () => void; onSaved: () => void }) {
    const [f, setF] = useState<Partial<Polo>>(inicial)
    // padrão da FICV: graduação 30% e pós 70%, ambos sobre a matrícula
    const [regras, setRegras] = useState<Regra[]>(inicial.id ? [] : [{ curso_chave: null, nivel: "pos", tipo: "percentual", valor: 70, base: "matricula" }])
    const [salvando, setSalvando] = useState(false)
    const novo = !inicial.id
    const set = <K extends keyof Polo>(k: K, v: Polo[K] | null) => setF((x) => ({ ...x, [k]: v }))
    // cidade/UF preenchem nome e código no padrão enquanto a pessoa não os escreveu à mão
    const setLocal = (campo: "cidade" | "uf", v: string) => setF((x) => {
        const n = { ...x, [campo]: v || null } as Partial<Polo>
        const antes = { nome: nomePadrao(x.cidade ?? "", x.uf ?? ""), codigo: codigoPadrao(x.cidade ?? "", x.uf ?? "") }
        if (novo || !x.nome || x.nome === antes.nome) n.nome = nomePadrao(n.cidade ?? "", n.uf ?? "") || x.nome
        if (novo || !x.codigo || x.codigo === antes.codigo) n.codigo = codigoPadrao(n.cidade ?? "", n.uf ?? "") || x.codigo
        return n
    })
    const [enviandoCapa, setEnviandoCapa] = useState(false)
    const capaRef = useRef<HTMLInputElement>(null)
    const enviarCapa = async (file: File | undefined) => {
        if (!file) return
        if (!file.type.startsWith("image/")) return showError("Escolha uma imagem (JPG, PNG ou WebP).")
        setEnviandoCapa(true)
        try {
            const bmp = await createImageBitmap(file)
            const k = Math.min(1, 1920 / bmp.width)
            const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
            c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height)
            const blob: Blob | null = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85))
            if (!blob) throw new Error("Não foi possível ler a imagem.")
            await supabase.auth.getSession()
            const caminho = `capas/${(f.codigo || "polo")}-${crypto.randomUUID()}.jpg`
            const up = await supabase.storage.from("polo-materiais").upload(caminho, blob, { contentType: "image/jpeg" })
            if (up.error) throw up.error
            set("site_capa_path", caminho)
        } catch (e) { showError((e as Error).message) } finally { setEnviandoCapa(false) }
    }
    const [enviandoSup, setEnviandoSup] = useState(false)
    const supRef = useRef<HTMLInputElement>(null)
    const enviarSup = async (file: File | undefined) => {
        if (!file) return
        if (!file.type.startsWith("image/")) return showError("Escolha uma imagem (JPG, PNG ou WebP).")
        setEnviandoSup(true)
        try {
            const bmp = await createImageBitmap(file)
            const lado = Math.min(bmp.width, bmp.height), k = Math.min(1, 400 / lado)
            const c = document.createElement("canvas"); c.width = c.height = Math.round(lado * k)
            c.getContext("2d")!.drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, c.width, c.height)
            const blob: Blob | null = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85))
            if (!blob) throw new Error("Não foi possível ler a imagem.")
            await supabase.auth.getSession()
            const caminho = `supervisores/${(f.codigo || "polo")}-${crypto.randomUUID()}.jpg`
            const up = await supabase.storage.from("polo-materiais").upload(caminho, blob, { contentType: "image/jpeg" })
            if (up.error) throw up.error
            set("supervisor_foto", caminho)
        } catch (e) { showError((e as Error).message) } finally { setEnviandoSup(false) }
    }
    const { data: regrasBanco } = useQuery({
        queryKey: ["polo-regras", inicial.id], enabled: !!inicial.id, staleTime: Infinity, refetchOnWindowFocus: false,
        queryFn: async () => { const { data } = await supabase.from("polo_regras").select("*").eq("polo_id", inicial.id!).order("id"); setRegras((data ?? []) as Regra[]); return data },
    })
    void regrasBanco
    const { data: cursos } = useQuery({ queryKey: ["cursos-lista-polos"], staleTime: 300_000, queryFn: async () => ((await supabase.from("ac_cursos_lista").select("chave,nome").order("nome")).data ?? []) as { chave: string; nome: string }[] })
    const { data: ofertas } = useQuery({ queryKey: ["ofertas-links-polos"], staleTime: 60_000, queryFn: async () => ((await supabase.from("mat_ofertas").select("slug,nome,ativo").not("slug", "is", null).order("nome")).data ?? []) as { slug: string; nome: string; ativo: boolean }[] })

    const [aba, setAba] = useState<"dados" | "cursos">("dados")
    const { data: cursosSite } = useQuery({ queryKey: ["site-cursos-polos"], staleTime: 60_000, queryFn: async () => ((await supabase.from("site_cursos").select("slug,nome,nivel").eq("status", "publicado").order("ordem")).data ?? []) as { slug: string; nome: string; nivel: string }[] })
    const marcados = f.site_cursos ?? []
    const alternar = (slug: string) => set("site_cursos", marcados.includes(slug) ? marcados.filter((x) => x !== slug) : [...marcados, slug])
    const salvar = async () => {
        if (!f.nome?.trim()) return showError("Informe o nome do polo")
        const codigo = (f.codigo || codigoDe(f.nome)).trim()
        if (!/^[a-z0-9][a-z0-9-]{1,38}$/.test(codigo)) return showError("O código do link só aceita letras minúsculas, números e hífen (2 a 39 caracteres)")
        setSalvando(true)
        try {
            await supabase.auth.getSession()
            const { id, token, ...resto } = f as Polo
            void token
            const corpo = { ...resto, codigo, comissao_valor: Number(f.comissao_valor) || 0, repasse_dias: Number(f.repasse_dias) || 0, meta_mensal: f.meta_mensal ? Number(f.meta_mensal) : null, latitude: f.latitude === null || f.latitude === undefined || String(f.latitude) === "" ? null : Number(String(f.latitude).replace(",", ".")), longitude: f.longitude === null || f.longitude === undefined || String(f.longitude) === "" ? null : Number(String(f.longitude).replace(",", ".")), atualizado_em: new Date().toISOString() }
            const q = id ? supabase.from("polos").update(corpo).eq("id", id) : supabase.from("polos").insert(corpo)
            const { data, error } = await withTimeout(q.select("id"), 15000, "Salvar polo")
            if (error) throw new Error(error.code === "23505" ? "Já existe um polo com esse código de link" : error.message)
            const pid = id ?? data?.[0]?.id
            if (!pid) throw new Error("Não foi possível salvar o polo")
            await supabase.from("polo_regras").delete().eq("polo_id", pid)
            const rs = regras.filter((r) => r.curso_chave || r.nivel).map((r) => ({ polo_id: pid, curso_chave: r.curso_chave || null, nivel: r.curso_chave ? null : r.nivel, tipo: r.tipo, valor: Number(r.valor) || 0, base: r.base }))
            if (rs.length) { const { error: e2 } = await supabase.from("polo_regras").insert(rs); if (e2) throw e2 }
            if (inicial.site_capa_path && !/^https?:/.test(inicial.site_capa_path) && inicial.site_capa_path !== (f.site_capa_path ?? null)) await supabase.storage.from("polo-materiais").remove([inicial.site_capa_path])
            if (inicial.supervisor_foto && !/^https?:/.test(inicial.supervisor_foto) && inicial.supervisor_foto !== (f.supervisor_foto ?? null)) await supabase.storage.from("polo-materiais").remove([inicial.supervisor_foto])
            showSuccess("Polo salvo")
            onSaved(); onClose()
        } catch (e) { showError((e as Error).message) } finally { setSalvando(false) }
    }
    const codigo = f.codigo || (f.nome ? codigoDe(f.nome) : "")
    return (
        <Modal titulo={novo ? "Novo polo" : `Polo: ${inicial.nome}`} onClose={onClose} largura="max-w-3xl">
            <div className="mb-3 flex gap-2">
                {([["dados", "Dados do polo"], ["cursos", "Cursos na página do polo"]] as const).map(([k, n]) => (
                    <button key={k} type="button" onClick={() => setAba(k)} className={`rounded-full px-4 py-1.5 text-sm font-medium ${aba === k ? "bg-primary text-white" : "bg-[var(--bg-card-hover)] text-[var(--text-main)]"}`}>{n}</button>
                ))}
            </div>
            {aba === "cursos" && (
                <div>
                    <p className="text-sm text-[var(--text-muted)]">Escolha quais cursos aparecem na página pública deste polo. Sem nenhum marcado, aparecem todos os cursos publicados no site.</p>
                    <div className="mt-2 flex gap-3 text-sm"><button type="button" className="text-primary" onClick={() => set("site_cursos", (cursosSite ?? []).map((c) => c.slug))}>Marcar todos</button><button type="button" className="text-primary" onClick={() => set("site_cursos", null)}>Limpar (mostrar todos)</button></div>
                    {(["graduacao", "pos", "livre"] as const).map((n) => {
                        const l = (cursosSite ?? []).filter((c) => c.nivel === n)
                        return l.length ? (
                            <div key={n} className="mt-3">
                                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-main)]">{n === "graduacao" ? "Graduação" : n === "pos" ? "Pós-graduação" : "Cursos livres"}</p>
                                <div className="mt-1 grid gap-1 sm:grid-cols-2">{l.map((c) => (
                                    <label key={c.slug} className="flex items-center gap-2 rounded-lg bg-[var(--bg-card)] p-2 text-sm text-[var(--text-main)]"><input type="checkbox" checked={marcados.includes(c.slug)} onChange={() => alternar(c.slug)} />{c.nome}</label>
                                ))}</div>
                            </div>
                        ) : null
                    })}
                    {!cursosSite?.length && <p className="mt-3 text-sm text-[var(--text-muted)]">Nenhum curso publicado no site neste ambiente.</p>}
                    <p className="mt-3 text-xs text-[var(--text-muted)]">{marcados.length ? `${marcados.length} curso(s) marcado(s).` : "Nenhum marcado: todos aparecem."} Clique em Salvar polo e depois em Publicar site.</p>
                </div>
            )}
            <div className={`grid gap-x-4 sm:grid-cols-2 ${aba === "cursos" ? "hidden" : ""}`}>
                <div className="sm:col-span-2"><Rot>Nome do polo</Rot><Inp placeholder="Polo Cidade/UF (preenchido pela cidade e estado)" value={f.nome ?? ""} onChange={(e) => set("nome", e.target.value)} /></div>
                <div><Rot>Código do link</Rot><Inp placeholder="uf-cidade, ex.: pe-recife" value={f.codigo ?? ""} onChange={(e) => set("codigo", codigoDe(e.target.value))} /><p className="mt-1 text-[11px] text-[var(--text-muted)]">Vai no endereço: …/matricula/curso?polo=<b>{codigo || "codigo"}</b></p></div>
                <div><Rot>Empresa</Rot><select className={CAMPO} value={f.empresa} onChange={(e) => set("empresa", e.target.value as Polo["empresa"])}><option value="faculdade">Faculdade</option><option value="escola">Escola</option></select></div>
                <div><Rot>Responsável</Rot><Inp placeholder="Nome de quem responde pelo polo" value={f.responsavel ?? ""} onChange={(e) => set("responsavel", e.target.value)} /></div>
                <div><Rot>CNPJ ou CPF</Rot><Inp placeholder="Somente números" value={f.documento ?? ""} onChange={(e) => set("documento", e.target.value)} /></div>
                <div><Rot>E-mail</Rot><Inp placeholder="contato@polo.com.br" value={f.email ?? ""} onChange={(e) => set("email", e.target.value)} /></div>
                <div><Rot>Telefone / WhatsApp</Rot><Inp placeholder="(00) 00000-0000" value={f.telefone ?? ""} onChange={(e) => set("telefone", e.target.value)} /></div>
                <div className="sm:col-span-2"><Rot>Endereço</Rot><Inp placeholder="Rua, número, bairro" value={f.endereco ?? ""} onChange={(e) => set("endereco", e.target.value)} /></div>
                <div><Rot>Cidade</Rot><Inp placeholder="Cidade" value={f.cidade ?? ""} onChange={(e) => setLocal("cidade", e.target.value)} /></div>
                <div><Rot>Estado</Rot><select className={CAMPO} value={f.uf ?? ""} onChange={(e) => setLocal("uf", e.target.value)}><option value="">Escolha</option>{UFS.map((u) => <option key={u}>{u}</option>)}</select></div>

                <p className="sm:col-span-2 mt-5 text-xs font-semibold uppercase tracking-wider text-[var(--text-main)]">Comissão</p>
                <div><Rot>Tipo</Rot><select className={CAMPO} value={f.comissao_tipo} onChange={(e) => set("comissao_tipo", e.target.value as Polo["comissao_tipo"])}><option value="percentual">Percentual (%)</option><option value="fixo">Valor fixo por matrícula (R$)</option></select></div>
                <div><Rot>{f.comissao_tipo === "fixo" ? "Valor por matrícula (R$)" : "Percentual (%)"}</Rot><Inp type="number" step="0.01" min="0" placeholder="Ex.: 10" value={f.comissao_valor ?? ""} onChange={(e) => set("comissao_valor", e.target.value as unknown as number)} /></div>
                {f.comissao_tipo !== "fixo" && <div><Rot>Calculada sobre</Rot><select className={CAMPO} value={f.comissao_base} onChange={(e) => set("comissao_base", e.target.value as Polo["comissao_base"])}>{BASES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>}
                <div><Rot>Repasse após o aceite (dias)</Rot><Inp type="number" min="0" placeholder="30" value={f.repasse_dias ?? ""} onChange={(e) => set("repasse_dias", e.target.value as unknown as number)} /></div>
                <div><Rot>Meta mensal de matrículas</Rot><Inp type="number" min="0" placeholder="Opcional" value={f.meta_mensal ?? ""} onChange={(e) => set("meta_mensal", (e.target.value || null) as unknown as number)} /></div>

                <div className="sm:col-span-2 mt-4">
                    <div className="flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-main)]">Regras especiais</p>
                        <button type="button" className="text-sm font-medium text-primary" onClick={() => setRegras((r) => [...r, { curso_chave: null, nivel: "graduacao", tipo: "percentual", valor: 10, base: "contrato" }])}>+ Adicionar regra</button></div>
                    <p className="text-[11px] text-[var(--text-muted)]">Quando um curso ou nível paga diferente da regra padrão. O curso vale mais que o nível.</p>
                    {regras.map((r, i) => (
                        <div key={i} className="mt-2 grid items-end gap-2 sm:grid-cols-[1.4fr_1fr_0.7fr_1fr_auto]">
                            <select className={CAMPO} value={r.curso_chave ? `c:${r.curso_chave}` : `n:${r.nivel}`} onChange={(e) => { const [t, v] = [e.target.value.slice(0, 1), e.target.value.slice(2)]; setRegras((x) => x.map((y, j) => (j === i ? { ...y, curso_chave: t === "c" ? v : null, nivel: t === "n" ? (v as Regra["nivel"]) : null } : y))) }}>
                                <optgroup label="Nível">{NIVEIS.map(([k, n]) => <option key={k} value={`n:${k}`}>{n}</option>)}</optgroup>
                                <optgroup label="Curso">{(cursos ?? []).map((c) => <option key={c.chave} value={`c:${c.chave}`}>{c.nome}</option>)}</optgroup>
                            </select>
                            <select className={CAMPO} value={r.tipo} onChange={(e) => setRegras((x) => x.map((y, j) => (j === i ? { ...y, tipo: e.target.value as Regra["tipo"] } : y)))}><option value="percentual">%</option><option value="fixo">R$ fixo</option></select>
                            <Inp type="number" step="0.01" min="0" placeholder="Valor" value={r.valor} onChange={(e) => setRegras((x) => x.map((y, j) => (j === i ? { ...y, valor: e.target.value as unknown as number } : y)))} />
                            <select className={CAMPO} disabled={r.tipo === "fixo"} value={r.base} onChange={(e) => setRegras((x) => x.map((y, j) => (j === i ? { ...y, base: e.target.value as Regra["base"] } : y)))}>{BASES.map(([k, n]) => <option key={k} value={k}>{n.split(" (")[0]}</option>)}</select>
                            <button type="button" aria-label="Remover regra" className="p-2 text-red-500" onClick={() => setRegras((x) => x.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button>
                        </div>
                    ))}
                </div>

                <p className="sm:col-span-2 mt-5 text-xs font-semibold uppercase tracking-wider text-[var(--text-main)]">Supervisor do polo (aparece no painel do polo, para contato direto)</p>
                <div className="sm:col-span-2 flex items-center gap-3">
                    <input ref={supRef} type="file" accept="image/*" className="hidden" onChange={(e) => { enviarSup(e.target.files?.[0]); e.target.value = "" }} />
                    {f.supervisor_foto ? <img src={/^https?:/.test(f.supervisor_foto) ? f.supervisor_foto : urlArquivo(f.supervisor_foto)} alt="" className="h-16 w-16 rounded-full object-cover" /> : <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--bg-card)] text-xs text-[var(--text-muted)] ring-1 ring-[var(--border)]">sem foto</div>}
                    <Btn variant="outline" size="sm" disabled={enviandoSup} onClick={() => supRef.current?.click()}><ImagePlus className="mr-1 inline h-3.5 w-3.5" />{enviandoSup ? "Enviando…" : f.supervisor_foto ? "Trocar foto" : "Escolher foto"}</Btn>
                    {f.supervisor_foto && <button type="button" className="text-sm text-red-500" onClick={() => set("supervisor_foto", null)}>Remover</button>}
                </div>
                <div><Rot>Nome do supervisor</Rot><Inp placeholder="Digite o nome do supervisor" value={f.supervisor_nome ?? ""} onChange={(e) => set("supervisor_nome", e.target.value)} /></div>
                <div><Rot>E-mail do supervisor</Rot><Inp type="email" placeholder="supervisor@exemplo.com.br" value={f.supervisor_email ?? ""} onChange={(e) => set("supervisor_email", e.target.value)} /></div>
                <div className="sm:col-span-2"><Rot>WhatsApp do supervisor</Rot><Inp placeholder="(00) 00000-0000" value={f.supervisor_whatsapp ?? ""} onChange={(e) => set("supervisor_whatsapp", e.target.value)} /></div>

                <p className="sm:col-span-2 mt-5 text-xs font-semibold uppercase tracking-wider text-[var(--text-main)]">Aparecer no site (mapa de polos)</p>
                <label className="sm:col-span-2 mt-1 flex items-center gap-2 text-sm text-[var(--text-main)]"><input type="checkbox" checked={!!f.publicar_site} onChange={(e) => set("publicar_site", e.target.checked)} /> Mostrar este polo no mapa e ter página própria no site (só aparece se estiver ativo)</label>
                <div className="sm:col-span-2">
                    <Rot>Banner do polo / foto da cidade (fundo do cabeçalho da página do polo no site e do painel do polo)</Rot>
                    <input ref={capaRef} type="file" accept="image/*" className="hidden" onChange={(e) => { enviarCapa(e.target.files?.[0]); e.target.value = "" }} />
                    {f.site_capa_path && <img src={/^https?:/.test(f.site_capa_path) ? f.site_capa_path : urlArquivo(f.site_capa_path)} alt="" className="mb-2 h-32 w-full rounded-xl object-cover" />}
                    <div className="flex items-center gap-2">
                        <Btn variant="outline" size="sm" disabled={enviandoCapa} onClick={() => capaRef.current?.click()}><ImagePlus className="mr-1 inline h-3.5 w-3.5" />{enviandoCapa ? "Enviando…" : f.site_capa_path ? "Trocar foto" : "Escolher foto"}</Btn>
                        {f.site_capa_path && <button type="button" className="text-sm text-red-500" onClick={() => set("site_capa_path", null)}>Remover</button>}
                        <Inp className="min-w-[16rem] flex-1" placeholder="…ou cole o link da foto (https://…)" value={/^https?:/.test(f.site_capa_path ?? "") ? (f.site_capa_path ?? "") : ""} onChange={(e) => set("site_capa_path", e.target.value.trim() || null)} />
                        <span className="text-xs text-[var(--text-muted)]">Foto larga (paisagem, 1920 px ou mais) de um ponto conhecido da cidade. Ela fica escurecida atrás do texto.</span>
                    </div>
                </div>
                <div><Rot>Latitude</Rot><Inp placeholder="-8.047562" value={f.latitude ?? ""} onChange={(e) => set("latitude", e.target.value as unknown as number)} /></div>
                <div><Rot>Longitude</Rot><Inp placeholder="-34.877000" value={f.longitude ?? ""} onChange={(e) => set("longitude", e.target.value as unknown as number)} /></div>
                <p className="sm:col-span-2 text-[11px] text-[var(--text-muted)]">Sem coordenadas o polo não aparece no mapa (só na lista). Para achar: no Google Maps, clique com o botão direito no local e copie os dois números.</p>
                <div className="sm:col-span-2"><Rot>Endereço público</Rot><Inp placeholder="Rua, número, bairro, CEP" value={f.site_endereco ?? ""} onChange={(e) => set("site_endereco", e.target.value)} /></div>
                <div><Rot>Telefone público</Rot><Inp placeholder="(00) 0000-0000" value={f.site_telefone ?? ""} onChange={(e) => set("site_telefone", e.target.value)} /></div>
                <div><Rot>WhatsApp público</Rot><Inp placeholder="(00) 00000-0000" value={f.site_whatsapp ?? ""} onChange={(e) => set("site_whatsapp", e.target.value)} /></div>
                <div><Rot>E-mail público</Rot><Inp placeholder="polo@exemplo.com.br" value={f.site_email ?? ""} onChange={(e) => set("site_email", e.target.value)} /></div>
                <div><Rot>Horário de atendimento</Rot><Inp placeholder="Seg a sex, 8h às 18h" value={f.site_horario ?? ""} onChange={(e) => set("site_horario", e.target.value)} /></div>
                <div className="sm:col-span-2"><Rot>Apresentação do polo</Rot><textarea className={CAMPO} rows={3} placeholder="Texto curto que aparece na página do polo" value={f.site_descricao ?? ""} onChange={(e) => set("site_descricao", e.target.value)} /></div>

                <p className="sm:col-span-2 mt-5 text-xs font-semibold uppercase tracking-wider text-[var(--text-main)]">Dados para o repasse</p>
                <div className="sm:col-span-2"><Rot>Chave Pix</Rot><Inp placeholder="CPF, CNPJ, e-mail, telefone ou chave aleatória" value={f.pix_chave ?? ""} onChange={(e) => set("pix_chave", e.target.value)} /></div>
                <div><Rot>Banco</Rot><Inp placeholder="Banco" value={f.banco ?? ""} onChange={(e) => set("banco", e.target.value)} /></div>
                <div className="grid grid-cols-2 gap-2"><div><Rot>Agência</Rot><Inp placeholder="0000" value={f.agencia ?? ""} onChange={(e) => set("agencia", e.target.value)} /></div><div><Rot>Conta</Rot><Inp placeholder="00000-0" value={f.conta ?? ""} onChange={(e) => set("conta", e.target.value)} /></div></div>
                <div className="sm:col-span-2"><Rot>Observações</Rot><textarea className={CAMPO} rows={2} placeholder="Anotações internas" value={f.observacoes ?? ""} onChange={(e) => set("observacoes", e.target.value)} /></div>
                <label className="sm:col-span-2 mt-3 flex items-center gap-2 text-sm text-[var(--text-main)]"><input type="checkbox" checked={!!f.ativo} onChange={(e) => set("ativo", e.target.checked)} /> Polo ativo (links desativados não atribuem novas vendas)</label>

                {inicial.id && <PoloAcessos poloId={inicial.id} />}

                {inicial.id && (
                    <div className="sm:col-span-2 mt-5">
                        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-main)]">Links deste polo</p>
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-card)] p-2 text-sm"><span className="min-w-0 truncate">Página do polo (vendas, comissões e materiais)</span>
                            <span className="flex shrink-0 gap-1"><a className="p-1.5 text-primary" href={linkPainelPolo(inicial.token!)} target="_blank" rel="noreferrer" aria-label="Abrir"><ExternalLink className="h-4 w-4" /></a><button type="button" className="p-1.5 text-primary" aria-label="Copiar" onClick={async () => { (await copiar(linkPainelPolo(inicial.token!))) ? showSuccess("Copiado") : showError("Não foi possível copiar") }}><Copy className="h-4 w-4" /></button></span></div>
                        <div className="mt-1 max-h-48 space-y-1 overflow-y-auto">
                            {(ofertas ?? []).map((o) => (
                                <div key={o.slug} className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-card)] p-2 text-sm"><span className="min-w-0 truncate">{o.nome}{!o.ativo && <span className="ml-1 text-[10px] text-[var(--text-muted)]">(matrícula fechada)</span>}</span>
                                    <button type="button" className="p-1.5 text-primary" aria-label="Copiar link" onClick={async () => { (await copiar(linkMatricula(o.slug, inicial.codigo!))) ? showSuccess("Link de matrícula copiado") : showError("Não foi possível copiar") }}><Copy className="h-4 w-4" /></button></div>
                            ))}
                            {!ofertas?.length && <p className="p-2 text-xs text-[var(--text-muted)]">Nenhuma oferta com endereço cadastrada em Acadêmico › Matrícula.</p>}
                        </div>
                    </div>
                )}
            </div>
            <div className="mt-5 flex justify-end gap-2"><Btn variant="outline" onClick={onClose}>Fechar</Btn><Btn disabled={salvando} onClick={salvar}>{salvando ? "Salvando…" : "Salvar polo"}</Btn></div>
        </Modal>
    )
}
