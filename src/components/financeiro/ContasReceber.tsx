// Contas a Receber (referência: tela do Sponte). Hoje lê as parcelas espelhadas do Sponte (Faculdade e Escola);
// lançar, quitar e cancelar continuam no Sponte até o financeiro passar a ser nosso.
import { useEffect, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Download, Loader2 } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { withTimeout } from "@/utils/withTimeout"
import { Modal, Rot } from "@/components/ava-admin/ui"
import { CAMPO, Inp } from "@/components/cpa/cpaUi"
import { dataBr, iso, NOME } from "./financeiroUtil"

type Empresa = "faculdade" | "escola"
interface Linha { empresa: Empresa; id: string; conta_receber_id: number | null; numero_parcela: string | null; aluno_id: number | null; sacado: string | null; vencimento: string; valor: number; categoria: string | null; situacao: "Pendente" | "Vencida" | "Quitada" | "Cancelada"; data_pagamento: string | null; valor_pago: number | null; juros_multa: number; forma: string | null; bolsa: string | null; conta: string | null; total: number; soma_valor: number; soma_juros: number }
interface Det { parcelas: { numero_parcela: string; vencimento: string; valor_parcela: number; situacao_parcela: string; data_pagamento: string | null; valor_pago: number | null; forma_cobranca: string | null; categoria: string | null; sacado: string | null; conta_creditar: string | null; bolsa_associada: string | null }[]; aluno?: { nome: string; email: string | null; celular: string | null; cpf: string | null } | null }

const PAGINA = 500
const brl2 = (v: number) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
const SELO: Record<string, string> = { Quitada: "bg-emerald-500/15 text-emerald-600", Vencida: "bg-red-500/15 text-red-600", Pendente: "bg-amber-500/15 text-amber-600", Cancelada: "bg-slate-500/15 text-slate-500" }
const cpfMask = (c: string | null) => { const d = (c ?? "").replace(/\D/g, ""); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : c ?? "" }

export function ContasReceber() {
    const [empresa, setEmpresa] = useState<"todas" | Empresa>("faculdade")
    const [situacao, setSituacao] = useState("pendentes")
    const [de, setDe] = useState(() => { const h = new Date(); return iso(new Date(h.getFullYear(), h.getMonth(), 1)) })
    const [ate, setAte] = useState(() => { const h = new Date(); return iso(new Date(h.getFullYear(), h.getMonth() + 1, 0)) })
    const [busca, setBusca] = useState("")
    const [qd, setQd] = useState("")
    const [forma, setForma] = useState("")
    const [cat, setCat] = useState("")
    const [mais, setMais] = useState(0)
    const [aberto, setAberto] = useState<Linha | null>(null)
    useEffect(() => { const t = setTimeout(() => setQd(busca), 350); return () => clearTimeout(t) }, [busca])
    useEffect(() => { setMais(0) }, [empresa, situacao, de, ate, qd, forma, cat])

    const { data, isFetching, error } = useQuery({
        queryKey: ["fin-receber", empresa, situacao, de, ate, qd, forma, cat, mais], staleTime: 30_000,
        queryFn: async () => {
            await supabase.auth.getSession()
            const { data, error } = await withTimeout(supabase.rpc("fin_receber_lista", {
                p_empresa: empresa === "todas" ? null : empresa, p_situacao: situacao, p_inicio: de || null, p_fim: ate || null,
                p_q: qd || null, p_forma: forma || null, p_categoria: cat || null, p_limit: PAGINA * (mais + 1), p_offset: 0,
            }), 30000, "As contas a receber")
            if (error) throw error
            return (data ?? []) as Linha[]
        },
        placeholderData: (p) => p,
    })
    const linhas = data ?? []
    const total = linhas[0] ? Number(linhas[0].total) : 0
    const soma = linhas[0] ? Number(linhas[0].soma_valor) : 0
    const juros = linhas[0] ? Number(linhas[0].soma_juros) : 0
    const formas = useMemo(() => [...new Set([forma, ...linhas.map((l) => l.forma ?? "")].filter(Boolean))].sort(), [linhas, forma])
    const cats = useMemo(() => [...new Set([cat, ...linhas.map((l) => l.categoria ?? "")].filter(Boolean))].sort(), [linhas, cat])

    function csv() {
        const e = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`
        const txt = ["Sacado;Parcela;Vencimento;Valor;Categoria;Situação;Data pgto;Valor pago;Juros/multa;Forma;Bolsa;Empresa", ...linhas.map((l) => [l.sacado, l.numero_parcela, dataBr(l.vencimento), String(l.valor).replace(".", ","), l.categoria, l.situacao, dataBr(l.data_pagamento), l.valor_pago ?? "", String(l.juros_multa).replace(".", ","), l.forma, l.bolsa, NOME[l.empresa]].map(e).join(";"))].join("\n")
        const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + txt], { type: "text/csv;charset=utf-8" })); a.download = "contas-a-receber.csv"; a.click()
    }
    const SEL = `${CAMPO} !w-auto`

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {([["A receber (valor de tabela)", brl2(soma), ""], ["Juros e multa estimados", brl2(juros), "text-amber-500"], ["Total com encargos", brl2(soma + juros), ""], ["Parcelas no filtro", total.toLocaleString("pt-BR"), ""]] as const).map(([t, v, c]) => (
                    <div key={t} className="glass-card p-4"><p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{t}</p><p className={`mt-1 text-xl font-bold tabular-nums ${c}`}>{v}</p></div>))}
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--bg-card-hover)] p-3">
                <Inp placeholder="Buscar pelo nome do sacado" value={busca} onChange={(e) => setBusca(e.target.value)} className={`${CAMPO} !w-60`} />
                <select value={empresa} onChange={(e) => setEmpresa(e.target.value as typeof empresa)} className={SEL}><option value="faculdade">Faculdade</option><option value="escola">Escola</option><option value="todas">Todas as empresas</option></select>
                <select value={situacao} onChange={(e) => setSituacao(e.target.value)} className={SEL}><option value="pendentes">Pendentes</option><option value="vencidas">Vencidas</option><option value="quitadas">Quitadas</option><option value="canceladas">Canceladas</option><option value="todas">Todas</option></select>
                <select value={forma} onChange={(e) => setForma(e.target.value)} className={SEL}><option value="">Todas as formas</option>{formas.map((f) => <option key={f}>{f}</option>)}</select>
                <select value={cat} onChange={(e) => setCat(e.target.value)} className={`${SEL} max-w-[220px]`}><option value="">Todas as categorias</option>{cats.map((f) => <option key={f}>{f}</option>)}</select>
                <label className="flex items-center gap-1 text-xs text-[var(--text-muted)]">Vencimento de<Inp type="date" value={de} onChange={(e) => setDe(e.target.value)} className={`${CAMPO} !w-auto`} />até<Inp type="date" value={ate} onChange={(e) => setAte(e.target.value)} className={`${CAMPO} !w-auto`} /></label>
                <button type="button" onClick={csv} className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs hover:bg-[var(--bg-card)]"><Download className="h-3.5 w-3.5" />CSV</button>
            </div>
            <div className="glass-card overflow-x-auto p-2">
                <table className="w-full min-w-[1100px] text-sm">
                    <thead><tr className="border-b border-[var(--border)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                        {["Parc.", "Sacado", "Vencimento", "Valor", "Categoria", "Situação", "Pago em", "Valor pago", "Juros/multa", "Forma de cobrança", "Bolsa", ...(empresa === "todas" ? ["Empresa"] : [])].map((h) => <th key={h} className="px-2 py-2">{h}</th>)}</tr></thead>
                    <tbody className="tabular-nums">
                        {isFetching && !linhas.length && <tr><td colSpan={12} className="p-6 text-center"><Loader2 className="mx-auto h-4 w-4 animate-spin" /></td></tr>}
                        {error && <tr><td colSpan={12} className="p-6 text-center text-red-500">Não foi possível carregar. Tente um período menor.</td></tr>}
                        {!isFetching && !error && !linhas.length && <tr><td colSpan={12} className="p-6 text-center text-[var(--text-muted)]">Nenhuma parcela neste filtro.</td></tr>}
                        {linhas.map((l) => (
                            <tr key={`${l.empresa}${l.id}`} onClick={() => setAberto(l)} className="cursor-pointer border-b border-[var(--border)]/50 hover:bg-[var(--bg-card-hover)]">
                                <td className="px-2 py-2">{l.numero_parcela ?? "—"}</td><td className="px-2 font-medium">{l.sacado ?? "—"}</td><td className="px-2">{dataBr(l.vencimento)}</td>
                                <td className="px-2 text-right">{brl2(l.valor)}</td><td className="px-2">{l.categoria ?? "—"}</td>
                                <td className="px-2"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SELO[l.situacao]}`}>{l.situacao}</span></td>
                                <td className="px-2">{dataBr(l.data_pagamento) || "—"}</td><td className="px-2 text-right">{l.valor_pago != null && l.situacao === "Quitada" ? brl2(l.valor_pago) : "—"}</td>
                                <td className="px-2 text-right">{l.juros_multa ? brl2(l.juros_multa) : "—"}</td><td className="px-2">{l.forma ?? "—"}</td><td className="px-2 text-xs">{l.bolsa || "—"}</td>
                                {empresa === "todas" && <td className="px-2">{NOME[l.empresa]}</td>}</tr>))}
                    </tbody>
                </table>
                {linhas.length < total && <div className="p-3 text-center"><button type="button" onClick={() => setMais((m) => m + 1)} disabled={isFetching} className="rounded-full border border-[var(--border)] px-4 py-1.5 text-sm hover:bg-[var(--bg-card-hover)] disabled:opacity-50">Mostrar mais ({linhas.length} de {total.toLocaleString("pt-BR")})</button></div>}
            </div>
            <p className="text-xs text-[var(--text-muted)]">Dados do Sponte, atualizados de hora em hora. Valor é o de tabela (sem bolsa); juros e multa são estimados como no Sponte (multa 2% + 0,033% ao dia sobre parcela vencida). Incluir, quitar, cancelar e gerar cobranças continuam no Sponte por enquanto.</p>
            {aberto && <Detalhe l={aberto} onClose={() => setAberto(null)} />}
        </div>
    )
}

function Detalhe({ l, onClose }: { l: Linha; onClose: () => void }) {
    const [aba, setAba] = useState<"plano" | "parcelas" | "aluno">("plano")
    const { data, isLoading } = useQuery({
        queryKey: ["fin-receber-det", l.empresa, l.conta_receber_id], enabled: !!l.conta_receber_id,
        queryFn: async () => {
            await supabase.auth.getSession()
            const { data, error } = await withTimeout(supabase.rpc("fin_receber_detalhe", { p_empresa: l.empresa, p_conta_receber_id: l.conta_receber_id }), 20000, "O detalhe")
            if (error) throw error
            return data as Det
        },
    })
    const Aba = ({ k, t }: { k: typeof aba; t: string }) => <button type="button" onClick={() => setAba(k)} className={`rounded-full px-4 py-1.5 text-sm font-medium ${aba === k ? "bg-primary text-white" : "bg-[var(--bg-card-hover)]"}`}>{t}</button>
    const Item = ({ t, v }: { t: string; v: React.ReactNode }) => <div><Rot>{t}</Rot><p className="rounded-lg bg-[var(--bg-input)] px-3 py-2 text-sm ring-1 ring-[var(--border-input)]">{v || "—"}</p></div>
    return (
        <Modal titulo={`Conta a receber · ${l.sacado ?? ""}`} onClose={onClose} largura="max-w-3xl" painel={false}>
            <div className="mb-4 flex gap-2"><Aba k="plano" t="Dados do plano" /><Aba k="parcelas" t={`Parcelas${data ? ` (${data.parcelas.length})` : ""}`} /><Aba k="aluno" t="Dados do aluno" /></div>
            <div className="rounded-xl bg-[var(--bg-card-hover)] p-4">
                {aba === "plano" && <div className="grid gap-x-4 sm:grid-cols-3">
                    <Item t="Empresa" v={NOME[l.empresa]} /><Item t="Sacado" v={l.sacado} /><Item t="Parcela" v={l.numero_parcela} />
                    <Item t="Valor da parcela" v={brl2(l.valor)} /><Item t="Vencimento" v={dataBr(l.vencimento)} /><Item t="Situação" v={<span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SELO[l.situacao]}`}>{l.situacao}</span>} />
                    <Item t="Categoria" v={l.categoria} /><Item t="Bolsa associada" v={l.bolsa} /><Item t="Juros e multa estimados" v={l.juros_multa ? brl2(l.juros_multa) : ""} />
                    <Item t="Forma de cobrança" v={l.forma} /><Item t="Conta a creditar" v={l.conta} /><Item t="Pago em" v={l.situacao === "Quitada" ? `${dataBr(l.data_pagamento)} · ${brl2(l.valor_pago ?? 0)}` : ""} />
                </div>}
                {aba === "parcelas" && (isLoading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : !data?.parcelas.length ? <p className="p-4 text-center text-sm text-[var(--text-muted)]">Sem outras parcelas neste plano.</p> :
                    <table className="w-full text-sm"><thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{["Parc.", "Vencimento", "Valor", "Situação", "Pago em", "Valor pago", "Forma"].map((h) => <th key={h} className="px-2 pb-2">{h}</th>)}</tr></thead>
                        <tbody className="tabular-nums">{data.parcelas.map((p) => (
                            <tr key={p.numero_parcela} className={`border-t border-[var(--border)]/50 ${p.numero_parcela === l.numero_parcela ? "font-semibold" : ""}`}>
                                <td className="px-2 py-1.5">{p.numero_parcela}</td><td className="px-2">{dataBr(p.vencimento)}</td><td className="px-2 text-right">{brl2(p.valor_parcela)}</td><td className="px-2">{p.situacao_parcela}</td>
                                <td className="px-2">{dataBr(p.data_pagamento) || "—"}</td><td className="px-2 text-right">{p.valor_pago != null && p.situacao_parcela === "Quitada" ? brl2(p.valor_pago) : "—"}</td><td className="px-2">{p.forma_cobranca ?? "—"}</td></tr>))}</tbody></table>)}
                {aba === "aluno" && (isLoading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : data?.aluno ? <div className="grid gap-x-4 sm:grid-cols-2"><Item t="Nome" v={data.aluno.nome} /><Item t="CPF" v={cpfMask(data.aluno.cpf)} /><Item t="E-mail" v={data.aluno.email} /><Item t="Celular" v={data.aluno.celular} /></div>
                    : <p className="p-4 text-center text-sm text-[var(--text-muted)]">{l.empresa === "escola" ? "O cadastro de alunos da Escola ainda não está no sistema." : "Sem cadastro de aluno ligado a esta conta."}</p>)}
            </div>
            <div className="mt-4 flex justify-end"><button type="button" onClick={onClose} className="rounded-full border border-[var(--border)] px-5 py-2 text-sm">Sair</button></div>
        </Modal>
    )
}
