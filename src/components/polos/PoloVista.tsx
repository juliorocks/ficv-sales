// Visão do painel do polo (links, materiais, matrículas e comissões), usada pela página do token e pelo portal com login.
import { useState } from "react"
import { Check, Copy, Mail, MessageCircle, Share2 } from "lucide-react"
import { PoloMateriaisVista, MaterialPolo } from "./PoloMateriaisVista"
import { STATUS_COM, brl2, dataBr, urlArquivo } from "./polosUtil"

export interface PoloDados {
    polo: { nome: string; codigo: string; cidade: string | null; uf: string | null; meta_mensal: number | null; pix_chave?: string | null; banco?: string | null; agencia?: string | null; conta?: string | null; comissao_tipo?: string; comissao_valor?: number; comissao_base?: string; repasse_dias?: number; banner?: string | null; supervisor_nome?: string | null; supervisor_email?: string | null; supervisor_whatsapp?: string | null; supervisor_foto?: string | null }
    ofertas: { slug: string; nome: string; nivel: string; modalidade: string | null; semestre: string | null; valor_parcela: number | null; parcelas: number | null }[]
    materiais: MaterialPolo[]
    vendas: { numero: number; status: string; criado_em: string; pago_em: string | null; aluno: string; curso: string; papel?: string; comissao: { valor: number; status: string; pago_em: string | null } | null }[]
    resumo: { a_conferir: number; aprovada: number; paga: number }
}


// endereço do site público (a página de cada polo fica em /polos/<código>/)
const SITE_PUBLICO = "https://ficv.edu.br"

export function PoloVista({ d, onBaixar, topo, extra }: { d: PoloDados; onBaixar: (id: string) => void; topo?: React.ReactNode; extra?: React.ReactNode }) {
    const [copiado, setCopiado] = useState("")
    const copia = async (t: string, k: string) => { try { await navigator.clipboard.writeText(t) } catch { /* ignora */ } setCopiado(k); setTimeout(() => setCopiado(""), 1500) }
    const baixar = onBaixar
    const paginaPolo = `${SITE_PUBLICO}/polos/${d.polo.codigo}/`
    const compartilhar = async (o: { nome: string; slug: string; url?: string; texto?: string }) => {
        const url = o.url ?? link(o.slug), texto = o.texto ?? `${o.nome} - Faculdade Internacional Cidade Viva. Matricule-se pelo link:`
        if (navigator.share) { try { await navigator.share({ title: o.nome, text: texto, url }); return } catch { return } }
        window.open(`https://wa.me/?text=${encodeURIComponent(`${texto} ${url}`)}`, "_blank", "noopener")
    }
    const link = (slug: string) => `${window.location.origin}/matricula/${slug}?polo=${d.polo.codigo}`
    const pagas = d.vendas.filter((v) => v.status === "ativa").length
    return (
        <div className="min-h-dvh bg-slate-50 text-slate-800">
            <header className="relative overflow-hidden bg-[#0d1431] text-white">
                {d.polo.banner && <><img src={/^https?:/.test(d.polo.banner) ? d.polo.banner : urlArquivo(d.polo.banner)} alt="" className="absolute inset-0 h-full w-full object-cover" /><div className="absolute inset-0 bg-gradient-to-r from-[#0d1431]/90 via-[#0d1431]/60 to-[#0d1431]/30" /></>}
                <div className="relative mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-8 sm:py-10"><img src="/email/logo-ficv.png" alt="Faculdade Internacional Cidade Viva" className="h-10 w-auto sm:h-14" /><div className="min-w-0 flex-1"><p className="text-xs uppercase tracking-widest text-[#e9b64a]">Painel do polo</p><h1 className="text-2xl font-semibold">{d.polo.nome}</h1><p className="text-sm text-white/80">{[d.polo.cidade, d.polo.uf].filter(Boolean).join(" / ")}</p></div>{topo}</div>
            </header>
            {d.polo.supervisor_nome && (() => { const zap = (d.polo.supervisor_whatsapp ?? "").replace(/\D/g, ""); return (
                <div className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
                    {d.polo.supervisor_foto ? <img src={/^https?:/.test(d.polo.supervisor_foto) ? d.polo.supervisor_foto : urlArquivo(d.polo.supervisor_foto)} alt="" className="h-11 w-11 rounded-full object-cover" /> : <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0d1431] font-semibold text-white">{d.polo.supervisor_nome.trim()[0]}</div>}
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Supervisor:</span><span className="text-base font-semibold">{d.polo.supervisor_nome}</span>
                    {d.polo.supervisor_email && <a href={`mailto:${d.polo.supervisor_email}`} className="inline-flex items-center gap-1.5 text-slate-600 hover:underline"><Mail className="h-4 w-4" />{d.polo.supervisor_email}</a>}
                    {zap.length >= 10 && <a href={`https://wa.me/${zap.startsWith("55") ? zap : `55${zap}`}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-emerald-600 hover:underline"><MessageCircle className="h-4 w-4" />WhatsApp</a>}
                </div></div>) })()}
            <main className="mx-auto max-w-5xl space-y-8 px-4 py-6">
                <section className="grid gap-3 sm:grid-cols-4">
                    {[["Matrículas pagas", String(pagas)], ["Comissão a conferir", brl2(d.resumo.a_conferir)], ["Aprovada, a receber", brl2(d.resumo.aprovada)], ["Comissão recebida", brl2(d.resumo.paga)]].map(([t, v]) => <div key={t} className="rounded-2xl bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">{t}</p><p className="text-xl font-semibold">{v}</p></div>)}
                </section>
                <section>
                    <h2 className="mb-1 text-lg font-semibold">Seus links de matrícula</h2>
                    <p className="mb-3 text-sm text-slate-500">Quem se matricular por estes links é contabilizado para o seu polo.</p>
                    <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3 shadow-sm ring-1 ring-[#e9b64a]"><div className="min-w-0 flex-1"><p className="truncate font-medium">Página do {d.polo.nome} <span className="ml-1 rounded-full bg-[#e9b64a]/25 px-2 py-0.5 text-[11px] font-semibold text-[#8a6a12]">todos os cursos</span></p><p className="truncate text-xs text-slate-500">{paginaPolo}</p></div>
                            <button type="button" onClick={() => copia(paginaPolo, "pagina")} className="inline-flex items-center gap-1 rounded-lg bg-[#0d1431] px-3 py-1.5 text-sm text-white">{copiado === "pagina" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copiado === "pagina" ? "Copiado" : "Copiar link"}</button>
                            <button type="button" onClick={() => compartilhar({ nome: d.polo.nome, slug: "", url: paginaPolo, texto: `${d.polo.nome} - Faculdade Internacional Cidade Viva. Conheça os cursos e matricule-se:` })} className="inline-flex items-center gap-1 rounded-lg border border-[#0d1431] px-3 py-1.5 text-sm text-[#0d1431]"><Share2 className="h-3.5 w-3.5" />Compartilhar</button></div>
                        {d.ofertas.map((o) => <div key={o.slug} className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3 shadow-sm"><div className="min-w-0 flex-1"><p className="truncate font-medium">{o.nome}</p><p className="truncate text-xs text-slate-500">{link(o.slug)}</p></div>
                            <button type="button" onClick={() => copia(link(o.slug), o.slug)} className="inline-flex items-center gap-1 rounded-lg bg-[#0d1431] px-3 py-1.5 text-sm text-white">{copiado === o.slug ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copiado === o.slug ? "Copiado" : "Copiar link"}</button>
                            <button type="button" onClick={() => compartilhar(o)} className="inline-flex items-center gap-1 rounded-lg border border-[#0d1431] px-3 py-1.5 text-sm text-[#0d1431]"><Share2 className="h-3.5 w-3.5" />Compartilhar</button></div>)}
                        {!d.ofertas.length && <p className="text-sm text-slate-500">Nenhum curso com matrícula direta aberta no momento.</p>}
                    </div>
                </section>
                <section>
                    <h2 className="mb-3 text-lg font-semibold">Materiais de divulgação</h2>
                    <PoloMateriaisVista materiais={d.materiais} onBaixar={baixar} />
                </section>
                {extra}
                <section>
                    <h2 className="mb-3 text-lg font-semibold">Matrículas do polo</h2>
                    <div className="overflow-x-auto rounded-2xl bg-white shadow-sm"><table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-slate-500"><th className="p-3">Data</th><th>Aluno</th><th>Curso</th><th>Situação</th><th className="pr-3 text-right">Comissão</th></tr></thead>
                        <tbody>{d.vendas.map((v) => <tr key={v.numero} className="border-t border-slate-100"><td className="p-3 whitespace-nowrap">{dataBr(v.pago_em ?? v.criado_em)}</td><td>{v.aluno}{v.papel === "indicacao" ? <span className="ml-1 text-xs text-slate-500">(indicado por você, estuda em outro polo)</span> : v.papel === "estudo" ? <span className="ml-1 text-xs text-slate-500">(estuda no seu polo)</span> : null}</td><td className="max-w-[240px] truncate">{v.curso}</td>
                            <td>{v.status === "ativa" ? "Paga" : v.status === "aguardando_pagamento" ? "Aguardando pagamento" : v.status === "aguardando_aceite" ? "Em andamento" : v.status}</td>
                            <td className="pr-3 text-right whitespace-nowrap">{v.comissao ? <>{brl2(v.comissao.valor)} <span className="text-xs text-slate-500">· {STATUS_COM[v.comissao.status]?.nome}</span></> : "—"}</td></tr>)}
                            {!d.vendas.length && <tr><td colSpan={5} className="p-6 text-center text-slate-500">Ainda sem matrículas pelo seu link.</td></tr>}</tbody></table></div>
                </section>
            </main>
        </div>
    )
}
