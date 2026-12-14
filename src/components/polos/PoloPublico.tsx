// Página privada do polo (/polo/:token): links de matrícula, vendas, comissões e materiais. Sem login; o acesso é o token do link.
import { useEffect, useState } from "react"
import { useParams } from "react-router-dom"
import { Check, Copy, Download, ExternalLink } from "lucide-react"
import { CATEGORIAS, STATUS_COM, brl2, dataBr, fmtBytes, urlArquivo } from "./polosUtil"

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/polo-publico`
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string
async function chamar(body: Record<string, unknown>) {
    const r = await fetch(FN_URL, { method: "POST", headers: { "Content-Type": "application/json", apikey: ANON, Authorization: `Bearer ${ANON}` }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error ?? "Erro ao carregar")
    return d
}
interface Dados {
    polo: { nome: string; codigo: string; cidade: string | null; uf: string | null; meta_mensal: number | null }
    ofertas: { slug: string; nome: string; nivel: string; modalidade: string | null; semestre: string | null; valor_parcela: number | null; parcelas: number | null }[]
    materiais: { id: string; titulo: string; descricao: string | null; categoria: string; tipo: string; arquivo_path: string | null; nome_arquivo: string | null; tamanho: number | null; url: string | null; destaque: boolean }[]
    vendas: { numero: number; status: string; criado_em: string; pago_em: string | null; aluno: string; curso: string; comissao: { valor: number; status: string; pago_em: string | null } | null }[]
    resumo: { a_conferir: number; aprovada: number; paga: number }
}

export function PoloPublico() {
    const { token = "" } = useParams()
    const [d, setD] = useState<Dados | null>(null)
    const [erro, setErro] = useState("")
    const [copiado, setCopiado] = useState("")
    useEffect(() => { chamar({ action: "painel", token }).then(setD).catch((e) => setErro(e.message)) }, [token])
    const copia = async (t: string, k: string) => { try { await navigator.clipboard.writeText(t) } catch { /* ignora */ } setCopiado(k); setTimeout(() => setCopiado(""), 1500) }
    const baixar = (id: string) => { chamar({ action: "baixar", token, material_id: id }).catch(() => {}) }

    if (erro) return <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-6 text-center text-slate-700">{erro}</div>
    if (!d) return <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-slate-500">Carregando…</div>
    const link = (slug: string) => `${window.location.origin}/matricula/${slug}?polo=${d.polo.codigo}`
    const pagas = d.vendas.filter((v) => v.status === "ativa").length
    return (
        <div className="min-h-dvh bg-slate-50 text-slate-800">
            <header className="bg-[#0d1431] px-4 py-6 text-white"><div className="mx-auto max-w-5xl"><p className="text-xs uppercase tracking-widest text-[#e9b64a]">Painel do polo</p><h1 className="text-2xl font-semibold">{d.polo.nome}</h1><p className="text-sm text-white/70">{[d.polo.cidade, d.polo.uf].filter(Boolean).join(" / ")}</p></div></header>
            <main className="mx-auto max-w-5xl space-y-8 px-4 py-6">
                <section className="grid gap-3 sm:grid-cols-4">
                    {[["Matrículas pagas", String(pagas)], ["Comissão a conferir", brl2(d.resumo.a_conferir)], ["Aprovada, a receber", brl2(d.resumo.aprovada)], ["Comissão recebida", brl2(d.resumo.paga)]].map(([t, v]) => <div key={t} className="rounded-2xl bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">{t}</p><p className="text-xl font-semibold">{v}</p></div>)}
                </section>
                <section>
                    <h2 className="mb-1 text-lg font-semibold">Seus links de matrícula</h2>
                    <p className="mb-3 text-sm text-slate-500">Quem se matricular por estes links é contabilizado para o seu polo.</p>
                    <div className="space-y-2">
                        {d.ofertas.map((o) => <div key={o.slug} className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3 shadow-sm"><div className="min-w-0 flex-1"><p className="truncate font-medium">{o.nome}</p><p className="truncate text-xs text-slate-500">{link(o.slug)}</p></div>
                            <button type="button" onClick={() => copia(link(o.slug), o.slug)} className="inline-flex items-center gap-1 rounded-lg bg-[#0d1431] px-3 py-1.5 text-sm text-white">{copiado === o.slug ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copiado === o.slug ? "Copiado" : "Copiar link"}</button></div>)}
                        {!d.ofertas.length && <p className="text-sm text-slate-500">Nenhum curso com matrícula aberta no momento.</p>}
                    </div>
                </section>
                <section>
                    <h2 className="mb-3 text-lg font-semibold">Materiais de divulgação</h2>
                    <div className="grid gap-3 sm:grid-cols-2">
                        {d.materiais.map((m) => <a key={m.id} href={m.tipo === "arquivo" && m.arquivo_path ? urlArquivo(m.arquivo_path) : m.url ?? "#"} target="_blank" rel="noreferrer" onClick={() => baixar(m.id)} className="flex items-start gap-3 rounded-xl bg-white p-3 shadow-sm hover:ring-2 hover:ring-[#e9b64a]">
                            {m.tipo === "arquivo" ? <Download className="mt-0.5 h-4 w-4 shrink-0" /> : <ExternalLink className="mt-0.5 h-4 w-4 shrink-0" />}
                            <div className="min-w-0"><p className="font-medium">{m.titulo}</p><p className="text-xs text-slate-500">{CATEGORIAS.find(([k]) => k === m.categoria)?.[1]}{m.tamanho ? ` · ${fmtBytes(m.tamanho)}` : ""}</p>{m.descricao && <p className="mt-1 text-sm text-slate-600">{m.descricao}</p>}</div></a>)}
                        {!d.materiais.length && <p className="text-sm text-slate-500">Nenhum material disponível ainda.</p>}
                    </div>
                </section>
                <section>
                    <h2 className="mb-3 text-lg font-semibold">Matrículas do polo</h2>
                    <div className="overflow-x-auto rounded-2xl bg-white shadow-sm"><table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-slate-500"><th className="p-3">Data</th><th>Aluno</th><th>Curso</th><th>Situação</th><th className="pr-3 text-right">Comissão</th></tr></thead>
                        <tbody>{d.vendas.map((v) => <tr key={v.numero} className="border-t border-slate-100"><td className="p-3 whitespace-nowrap">{dataBr(v.pago_em ?? v.criado_em)}</td><td>{v.aluno}</td><td className="max-w-[240px] truncate">{v.curso}</td>
                            <td>{v.status === "ativa" ? "Paga" : v.status === "aguardando_pagamento" ? "Aguardando pagamento" : v.status === "aguardando_aceite" ? "Em andamento" : v.status}</td>
                            <td className="pr-3 text-right whitespace-nowrap">{v.comissao ? <>{brl2(v.comissao.valor)} <span className="text-xs text-slate-500">· {STATUS_COM[v.comissao.status]?.nome}</span></> : "—"}</td></tr>)}
                            {!d.vendas.length && <tr><td colSpan={5} className="p-6 text-center text-slate-500">Ainda sem matrículas pelo seu link.</td></tr>}</tbody></table></div>
                </section>
            </main>
        </div>
    )
}
