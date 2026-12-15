// Materiais de divulgação no painel do polo: abas por pasta, subpastas, busca e visão em lista ou miniaturas.
import { useMemo, useState } from "react"
import { ChevronRight, Folder, LayoutGrid, List, Search } from "lucide-react"
import { Miniatura } from "./Miniatura"
import { CATEGORIAS, dataBr, fmtBytes, urlArquivo } from "./polosUtil"

export interface MaterialPolo { id: string; titulo: string; descricao: string | null; categoria: string; pasta?: string | null; tipo: string; arquivo_path: string | null; miniatura_path?: string | null; nome_arquivo: string | null; mime?: string | null; tamanho: number | null; url: string | null; destaque: boolean; criado_em?: string }

const caminhoDe = (m: MaterialPolo) => (m.pasta?.trim() ? m.pasta.split("/").map((x) => x.trim()).filter(Boolean) : [CATEGORIAS.find(([k]) => k === m.categoria)?.[1] ?? "Geral"])
const href = (m: MaterialPolo) => (m.tipo === "arquivo" && m.arquivo_path ? urlArquivo(m.arquivo_path) : m.url ?? "#")
const comeca = (c: string[], p: string[]) => p.every((x, i) => c[i] === x)

export function PoloMateriaisVista({ materiais, onBaixar }: { materiais: MaterialPolo[]; onBaixar: (id: string) => void }) {
    const itens = useMemo(() => materiais.map((m) => ({ m, c: caminhoDe(m) })), [materiais])
    const abas = useMemo(() => { const mp = new Map<string, number>(); itens.forEach(({ c }) => mp.set(c[0], (mp.get(c[0]) ?? 0) + 1)); return [...mp.entries()].sort((a, b) => a[0].localeCompare(b[0], "pt-BR")) }, [itens])
    const [aba, setAba] = useState<string | null>(null)
    const [sub, setSub] = useState<string[]>([])
    const [modo, setModo] = useState<"miniaturas" | "lista">("miniaturas")
    const [q, setQ] = useState("")
    const topo = aba && abas.some(([n]) => n === aba) ? aba : abas[0]?.[0] ?? null
    const atual = topo ? [topo, ...sub] : []
    const busca = q.trim().toLowerCase()
    const doNivel = itens.filter(({ c }) => comeca(c, atual))
    const arquivos = busca
        ? itens.filter(({ m }) => `${m.titulo} ${m.descricao ?? ""} ${m.nome_arquivo ?? ""}`.toLowerCase().includes(busca)).map(({ m }) => m)
        : doNivel.filter(({ c }) => c.length === atual.length).map(({ m }) => m)
    const pastas = busca ? [] : (() => { const mp = new Map<string, number>(); doNivel.forEach(({ c }) => { if (c.length > atual.length) mp.set(c[atual.length], (mp.get(c[atual.length]) ?? 0) + 1) }); return [...mp.entries()].sort((a, b) => a[0].localeCompare(b[0], "pt-BR")) })()
    if (!materiais.length) return <p className="text-sm text-slate-500">Nenhum material disponível ainda.</p>
    return (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <div className="flex gap-1 overflow-x-auto border-b border-slate-100 bg-slate-50 px-2">
                {abas.map(([n, qt]) => <button key={n} type="button" onClick={() => { setAba(n); setSub([]); setQ("") }} className={`shrink-0 border-b-2 px-4 py-3 text-sm ${topo === n && !busca ? "border-[#0d1431] font-semibold text-[#0d1431]" : "border-transparent text-slate-500 hover:text-slate-800"}`}>{n} <span className="ml-1 text-xs text-slate-400">{qt}</span></button>)}
            </div>
            <div className="space-y-4 p-4">
                <div className="flex flex-wrap items-center gap-2">
                    <nav className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-sm text-slate-500">
                        {busca ? <span>Resultados da busca</span> : atual.map((n, i) => <span key={i} className="flex items-center gap-1">{i > 0 && <ChevronRight className="h-3.5 w-3.5" />}<button type="button" disabled={i === atual.length - 1} onClick={() => setSub(atual.slice(1, i + 1))} className={i === atual.length - 1 ? "font-semibold text-slate-800" : "hover:underline"}>{n}</button></span>)}
                    </nav>
                    <label className="relative"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar arquivo..." className="w-56 rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#0d1431]" /></label>
                    <div className="flex overflow-hidden rounded-lg border border-slate-200">
                        {([["miniaturas", LayoutGrid, "Miniaturas"], ["lista", List, "Lista"]] as const).map(([k, Ic, t]) => <button key={k} type="button" title={t} aria-label={t} onClick={() => setModo(k)} className={`px-3 py-2 ${modo === k ? "bg-[#0d1431] text-white" : "bg-white text-slate-500"}`}><Ic className="h-4 w-4" /></button>)}
                    </div>
                </div>
                {pastas.length > 0 && (
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {pastas.map(([n, qt]) => <button key={n} type="button" onClick={() => setSub([...sub, n])} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left hover:border-[#e9b64a]"><Folder className="h-6 w-6 shrink-0 fill-amber-300 text-amber-400" /><span className="min-w-0 flex-1 truncate font-medium">{n}</span><span className="rounded-full border border-slate-300 px-2 text-xs text-slate-500">{qt}</span></button>)}
                    </div>
                )}
                {modo === "miniaturas" ? (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {arquivos.map((m) => <a key={m.id} href={href(m)} target="_blank" rel="noreferrer" onClick={() => onBaixar(m.id)} className="overflow-hidden rounded-xl border border-slate-200 hover:ring-2 hover:ring-[#e9b64a]">
                            <Miniatura m={m} className="h-36 w-full" />
                            <div className="p-3"><p className="truncate font-medium">{m.titulo}</p><p className="text-xs text-slate-500">{m.nome_arquivo ?? "Link"}{m.tamanho ? ` · ${fmtBytes(m.tamanho)}` : ""}</p>{m.descricao && <p className="mt-1 line-clamp-2 text-sm text-slate-600">{m.descricao}</p>}</div></a>)}
                    </div>
                ) : (
                    <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-slate-500"><th className="py-2">Documento</th><th className="hidden sm:table-cell">Descrição</th><th>Tamanho</th><th className="hidden sm:table-cell">Enviado em</th><th className="text-right">Baixar</th></tr></thead>
                        <tbody>{arquivos.map((m) => <tr key={m.id} className="border-t border-slate-100"><td className="py-2"><div className="flex items-center gap-3"><Miniatura m={m} className="h-10 w-14 shrink-0 rounded" /><span className="font-medium">{m.titulo}</span></div></td><td className="hidden max-w-[260px] truncate text-slate-600 sm:table-cell">{m.descricao ?? "—"}</td><td className="whitespace-nowrap">{m.tamanho ? fmtBytes(m.tamanho) : "—"}</td><td className="hidden whitespace-nowrap sm:table-cell">{m.criado_em ? dataBr(m.criado_em) : "—"}</td><td className="text-right"><a href={href(m)} target="_blank" rel="noreferrer" onClick={() => onBaixar(m.id)} className="rounded-lg bg-[#0d1431] px-3 py-1.5 text-xs text-white">{m.tipo === "arquivo" ? "Baixar" : "Abrir"}</a></td></tr>)}</tbody></table></div>
                )}
                {!arquivos.length && !pastas.length && <p className="py-6 text-center text-sm text-slate-500">{busca ? "Nada encontrado." : "Esta pasta está vazia."}</p>}
            </div>
        </div>
    )
}
