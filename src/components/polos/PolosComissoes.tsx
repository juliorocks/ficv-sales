// Conferência das comissões: a venda do polo gera a comissão "a conferir"; o aceite lança a conta a pagar (um lote por polo).
import { useMemo, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { CheckCircle2, Loader2, Pencil, Plus, RotateCcw, XCircle } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { withTimeout } from "@/utils/withTimeout"
import { showError, showSuccess } from "@/utils/toast"
import { Modal, Rot } from "@/components/ava-admin/ui"
import { Btn, CAMPO, Inp } from "@/components/cpa/cpaUi"
import { Comissao, Polo, STATUS_COM, brl2, dataBr, regraTexto } from "./polosUtil"

const FILTROS: [string, string][] = [["a_conferir", "A conferir"], ["aprovada", "Aprovadas (a pagar)"], ["paga", "Pagas"], ["rejeitada", "Rejeitadas"], ["todas", "Todas"]]
const nomeBase: Record<string, string> = { contrato: "contrato", mensalidades: "mensalidades", matricula: "matrícula", mensalidade: "mensalidade paga" }
const rotuloTipo = (c: { tipo?: string; parcela_numero?: number; divisao?: string | null }) => c.tipo === "mensalidade" ? `Mensalidade ${c.parcela_numero}` : c.divisao === "indicacao" ? "Matrícula · 50% (indicou)" : c.divisao === "estudo" ? "Matrícula · 50% (aluno estuda aqui)" : "Matrícula"

export function PolosComissoes() {
    const qc = useQueryClient()
    const [filtro, setFiltro] = useState("a_conferir")
    const [poloId, setPoloId] = useState("")
    const [sel, setSel] = useState<Set<string>>(new Set())
    const [venc, setVenc] = useState("")
    const [ocupado, setOcupado] = useState(false)
    const [ajuste, setAjuste] = useState<Comissao | null>(null)
    const [rejeitar, setRejeitar] = useState(false)
    const [atribuir, setAtribuir] = useState(false)

    const { data: polos } = useQuery({ queryKey: ["polos-lista"], queryFn: async () => ((await supabase.from("polos").select("*").order("nome")).data ?? []) as Polo[] })
    const { data: lista, isLoading } = useQuery({
        queryKey: ["polo-comissoes", filtro, poloId],
        queryFn: async () => {
            let q = supabase.from("polo_comissoes").select("*, polo:polos(nome), mat:mat_matriculas(numero,pago_em,forma_pagamento)").order("criado_em", { ascending: false }).limit(500)
            if (filtro !== "todas") q = q.eq("status", filtro)
            if (poloId) q = q.eq("polo_id", poloId)
            const { data, error } = await withTimeout(q, 20000, "Comissões")
            if (error) throw error
            return (data ?? []) as unknown as Comissao[]
        },
    })
    const recarrega = () => { setSel(new Set()); qc.invalidateQueries({ queryKey: ["polo-comissoes"] }); qc.invalidateQueries({ queryKey: ["polo-comissoes-pendentes"] }); qc.invalidateQueries({ queryKey: ["polos-dashboard"] }); qc.invalidateQueries({ queryKey: ["fin-pagar"] }) }
    const marcaveis = useMemo(() => (lista ?? []).filter((c) => c.status === "a_conferir"), [lista])
    const escolhidas = useMemo(() => (lista ?? []).filter((c) => sel.has(c.id)), [lista, sel])
    const totalSel = escolhidas.reduce((a, c) => a + Number(c.valor), 0)
    const porPolo = useMemo(() => { const m = new Map<string, number>(); for (const c of escolhidas) m.set(c.polo?.nome ?? "—", (m.get(c.polo?.nome ?? "—") ?? 0) + Number(c.valor)); return [...m] }, [escolhidas])

    const rpc = async (fn: string, args: Record<string, unknown>, ok: string) => {
        setOcupado(true)
        try {
            await supabase.auth.getSession()
            const { data, error } = await withTimeout(supabase.rpc(fn, args), 30000, "Salvar")
            if (error) throw error
            showSuccess(typeof data === "object" && data && "lotes" in (data as object) ? `${ok}: ${(data as { lotes: number }).lotes} lote(s) no Contas a pagar` : ok)
            recarrega()
        } catch (e) { showError((e as Error).message) } finally { setOcupado(false) }
    }
    const aprovar = () => {
        if (!escolhidas.length) return
        if (!window.confirm(`Aprovar ${escolhidas.length} comissão(ões), ${brl2(totalSel)}, e lançar no Contas a pagar?\n\n${porPolo.map(([n, v]) => `${n}: ${brl2(v)}`).join("\n")}`)) return
        rpc("polo_comissao_aprovar", { p_ids: escolhidas.map((c) => c.id), p_vencimento: venc || null }, "Aprovadas")
    }
    const todos = marcaveis.length > 0 && marcaveis.every((c) => sel.has(c.id))

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                {FILTROS.map(([k, n]) => <button key={k} type="button" onClick={() => { setFiltro(k); setSel(new Set()) }} className={`rounded-full px-3 py-1.5 text-sm ${filtro === k ? "bg-primary text-white" : "bg-[var(--bg-card)] ring-1 ring-[var(--border)] text-[var(--text-main)]"}`}>{n}</button>)}
                <select className={`${CAMPO} !w-auto`} value={poloId} onChange={(e) => setPoloId(e.target.value)}><option value="">Todos os polos</option>{(polos ?? []).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
                <Btn variant="outline" size="sm" className="ml-auto" onClick={() => setAtribuir(true)}><Plus className="mr-1 inline h-3.5 w-3.5" />Atribuir venda a um polo</Btn>
            </div>

            {filtro === "a_conferir" && (
                <div className="glass-card flex flex-wrap items-center gap-3 p-4">
                    <p className="text-sm text-[var(--text-main)]">{escolhidas.length ? <><b>{escolhidas.length}</b> selecionada(s) · <b>{brl2(totalSel)}</b></> : "Marque as comissões conferidas para aprovar."}</p>
                    <div className="ml-auto flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">Vencimento do repasse<Inp type="date" className="!w-auto" value={venc} onChange={(e) => setVenc(e.target.value)} title="Vazio: usa os dias de repasse do cadastro do polo" /></label>
                        <Btn variant="outline" size="sm" disabled={!escolhidas.length || ocupado} onClick={() => setRejeitar(true)}><XCircle className="mr-1 inline h-3.5 w-3.5" />Rejeitar</Btn>
                        <Btn size="sm" disabled={!escolhidas.length || ocupado} onClick={aprovar}><CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />Aprovar e lançar no Contas a pagar</Btn>
                    </div>
                </div>
            )}

            <div className="glass-card overflow-x-auto p-0">
                <table className="w-full text-sm">
                    <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                        <th className="w-8 p-3">{filtro === "a_conferir" && <input type="checkbox" aria-label="Marcar todas" checked={todos} onChange={(e) => setSel(e.target.checked ? new Set(marcaveis.map((c) => c.id)) : new Set())} />}</th>
                        <th className="pr-2">Matrícula</th><th className="pr-2">Polo</th><th className="pr-2">Aluno / curso</th><th className="pr-2 text-right">Base</th><th className="pr-2">Regra</th><th className="pr-2 text-right">Comissão</th><th className="pr-2">Situação</th><th /></tr></thead>
                    <tbody>
                        {isLoading && <tr><td colSpan={9} className="p-6 text-center"><Loader2 className="inline h-4 w-4 animate-spin" /></td></tr>}
                        {(lista ?? []).map((c) => (
                            <tr key={c.id} className="border-t border-[var(--border)] align-top">
                                <td className="p-3">{c.status === "a_conferir" && <input type="checkbox" checked={sel.has(c.id)} onChange={(e) => setSel((s) => { const n = new Set(s); e.target.checked ? n.add(c.id) : n.delete(c.id); return n })} />}</td>
                                <td className="pr-2 whitespace-nowrap"><b>#{c.mat?.numero}</b><div className="text-xs text-[var(--text-muted)]">{dataBr(c.mat?.pago_em ?? c.criado_em)} · {rotuloTipo(c)}</div></td>
                                <td className="pr-2">{c.polo?.nome}</td>
                                <td className="pr-2"><div className="text-[var(--text-main)]">{c.aluno_nome}</div><div className="max-w-[260px] truncate text-xs text-[var(--text-muted)]">{c.curso}</div></td>
                                <td className="pr-2 text-right whitespace-nowrap">{brl2(c.base_valor)}<div className="text-xs text-[var(--text-muted)]">{c.regra_tipo === "fixo" ? "valor fixo" : nomeBase[c.base_tipo]}</div></td>
                                <td className="pr-2 whitespace-nowrap">{regraTexto(c.regra_tipo, c.regra_valor)}</td>
                                <td className="pr-2 text-right whitespace-nowrap font-semibold">{brl2(c.valor)}{Number(c.valor) !== Number(c.valor_calculado) && <div className="text-[10px] font-normal text-amber-600" title={c.motivo ?? ""}>ajustada (calculada {brl2(c.valor_calculado)})</div>}</td>
                                <td className="pr-2"><span className={`rounded-full px-2 py-0.5 text-[11px] ${STATUS_COM[c.status].classe}`}>{STATUS_COM[c.status].nome}</span>{c.motivo && c.status === "rejeitada" && <div className="mt-1 max-w-[180px] text-xs text-[var(--text-muted)]">{c.motivo}</div>}{c.status === "aprovada" && c.pagar_id && <div className="text-xs text-[var(--text-muted)]">Conta a pagar #{c.pagar_id}</div>}{c.status === "paga" && <div className="text-xs text-[var(--text-muted)]">em {dataBr(c.pago_em)}</div>}</td>
                                <td className="pr-3 whitespace-nowrap text-right">
                                    {c.status === "a_conferir" && <button type="button" aria-label="Ajustar valor" title="Ajustar valor" className="p-1.5 text-[var(--text-muted)] hover:text-primary" onClick={() => setAjuste(c)}><Pencil className="h-4 w-4" /></button>}
                                    {c.status === "rejeitada" && <button type="button" aria-label="Reabrir" title="Voltar para conferência" className="p-1.5 text-[var(--text-muted)] hover:text-primary" onClick={() => rpc("polo_comissao_reabrir", { p_ids: [c.id] }, "Voltou para conferência")}><RotateCcw className="h-4 w-4" /></button>}
                                </td>
                            </tr>
                        ))}
                        {!isLoading && !lista?.length && <tr><td colSpan={9} className="p-8 text-center text-[var(--text-muted)]">{filtro === "a_conferir" ? "Nenhuma comissão esperando conferência. Elas aparecem aqui quando o pagamento da matrícula de um polo é confirmado." : "Nada por aqui."}</td></tr>}
                    </tbody>
                </table>
            </div>
            {ajuste && <AjusteModal c={ajuste} onClose={() => setAjuste(null)} onOk={(v, m) => { setAjuste(null); rpc("polo_comissao_ajustar", { p_id: ajuste.id, p_valor: v, p_motivo: m }, "Valor ajustado") }} />}
            {rejeitar && <MotivoModal n={escolhidas.length} onClose={() => setRejeitar(false)} onOk={(m) => { setRejeitar(false); rpc("polo_comissao_rejeitar", { p_ids: escolhidas.map((c) => c.id), p_motivo: m }, "Rejeitadas") }} />}
            {atribuir && <AtribuirModal polos={polos ?? []} onClose={() => setAtribuir(false)} onOk={() => { setAtribuir(false); recarrega() }} />}
        </div>
    )
}

function AjusteModal({ c, onClose, onOk }: { c: Comissao; onClose: () => void; onOk: (v: number, m: string) => void }) {
    const [v, setV] = useState(String(c.valor)); const [m, setM] = useState(c.motivo ?? "")
    return (
        <Modal titulo={`Ajustar comissão · #${c.mat?.numero}`} onClose={onClose}>
            <p className="text-sm text-[var(--text-muted)]">Calculada pela regra: <b>{brl2(c.valor_calculado)}</b></p>
            <Rot>Valor da comissão (R$)</Rot><Inp type="number" step="0.01" min="0" placeholder="0,00" value={v} onChange={(e) => setV(e.target.value)} />
            <Rot>Motivo do ajuste</Rot><Inp placeholder="Ex.: acordo especial com o polo" value={m} onChange={(e) => setM(e.target.value)} />
            <div className="mt-4 flex justify-end gap-2"><Btn variant="outline" onClick={onClose}>Cancelar</Btn><Btn onClick={() => onOk(Number(v.replace(",", ".")), m)}>Salvar</Btn></div>
        </Modal>
    )
}
function MotivoModal({ n, onClose, onOk }: { n: number; onClose: () => void; onOk: (m: string) => void }) {
    const [m, setM] = useState("")
    return (
        <Modal titulo={`Rejeitar ${n} comissão(ões)`} onClose={onClose}>
            <Rot>Motivo (fica registrado)</Rot><Inp placeholder="Ex.: matrícula feita fora do polo" value={m} onChange={(e) => setM(e.target.value)} />
            <div className="mt-4 flex justify-end gap-2"><Btn variant="outline" onClick={onClose}>Cancelar</Btn><Btn disabled={!m.trim()} onClick={() => onOk(m)}>Rejeitar</Btn></div>
        </Modal>
    )
}
function AtribuirModal({ polos, onClose, onOk }: { polos: Polo[]; onClose: () => void; onOk: () => void }) {
    const [q, setQ] = useState(""); const [poloId, setPoloId] = useState(""); const [mat, setMat] = useState(""); const [ocupado, setOcupado] = useState(false)
    const { data } = useQuery({
        queryKey: ["mat-sem-polo"],
        queryFn: async () => ((await supabase.from("mat_matriculas").select("id,numero,aluno,condicoes,polo_id,status").eq("status", "ativa").order("criado_em", { ascending: false }).limit(300)).data ?? []) as { id: string; numero: number; aluno: { nome: string }; condicoes: { oferta?: { curso?: string } }; polo_id: string | null }[],
    })
    const itens = (data ?? []).filter((m) => !q || `${m.numero} ${m.aluno?.nome} ${m.condicoes?.oferta?.curso}`.toLowerCase().includes(q.toLowerCase())).slice(0, 40)
    const ir = async () => {
        setOcupado(true)
        try { await supabase.auth.getSession(); const { error } = await supabase.rpc("polo_atribuir_matricula", { p_matricula: mat, p_polo: poloId || null }); if (error) throw error; showSuccess("Venda atribuída"); onOk() }
        catch (e) { showError((e as Error).message) } finally { setOcupado(false) }
    }
    return (
        <Modal titulo="Atribuir venda a um polo" onClose={onClose} largura="max-w-2xl">
            <p className="text-sm text-[var(--text-muted)]">Para a matrícula que o aluno fez sem usar o link do polo. A comissão é gerada pela regra do polo e entra em "A conferir".</p>
            <Rot>Matrícula ativa</Rot><Inp placeholder="Buscar por número, aluno ou curso" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="mt-2 max-h-52 overflow-y-auto rounded-lg bg-[var(--bg-card)]">
                {itens.map((m) => <button key={m.id} type="button" onClick={() => setMat(m.id)} className={`flex w-full justify-between gap-2 px-3 py-2 text-left text-sm ${mat === m.id ? "bg-primary/10" : "hover:bg-[var(--bg-card-hover)]"}`}><span className="truncate">#{m.numero} · {m.aluno?.nome}<span className="text-[var(--text-muted)]"> · {m.condicoes?.oferta?.curso}</span></span>{m.polo_id && <span className="shrink-0 text-xs text-amber-600">já tem polo</span>}</button>)}
                {!itens.length && <p className="p-3 text-sm text-[var(--text-muted)]">Nenhuma matrícula encontrada.</p>}
            </div>
            <Rot>Polo</Rot><select className={CAMPO} value={poloId} onChange={(e) => setPoloId(e.target.value)}><option value="">(sem polo: remove a atribuição)</option>{polos.filter((p) => p.ativo).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
            <div className="mt-4 flex justify-end gap-2"><Btn variant="outline" onClick={onClose}>Cancelar</Btn><Btn disabled={!mat || ocupado} onClick={ir}>Atribuir</Btn></div>
        </Modal>
    )
}
