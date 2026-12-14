// Contas a Receber (referência: tela do Sponte). Hoje lê as parcelas espelhadas do Sponte (Faculdade e Escola);
// lançar, quitar e cancelar continuam no Sponte até o financeiro passar a ser nosso.
import { useEffect, useMemo, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Download, Loader2, Plus, Trash2, Zap } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { withTimeout } from "@/utils/withTimeout"
import { Modal, Rot } from "@/components/ava-admin/ui"
import { CAMPO, Inp } from "@/components/cpa/cpaUi"
import { showError, showSuccess } from "@/utils/toast"
import { dataBr, iso, NOME } from "./financeiroUtil"
import { addMeses, brl2 as brlx, FORMAS, num, useCadastros } from "./ContasPagar"
const toast = { error: showError, success: showSuccess }

type Empresa = "faculdade" | "escola"
interface Linha { empresa: Empresa; id: string; origem: "sponte" | "sistema"; plano_id: number | null; parcela_id: number | null; conta_receber_id: number | null; numero_parcela: string | null; aluno_id: number | null; sacado: string | null; vencimento: string; valor: number; categoria: string | null; situacao: "Pendente" | "Vencida" | "Quitada" | "Cancelada"; data_pagamento: string | null; valor_pago: number | null; juros_multa: number; forma: string | null; bolsa: string | null; conta: string | null; total: number; soma_valor: number; soma_juros: number }
interface Det { parcelas: { numero_parcela: string; vencimento: string; valor_parcela: number; situacao_parcela: string; data_pagamento: string | null; valor_pago: number | null; forma_cobranca: string | null; categoria: string | null; sacado: string | null; conta_creditar: string | null; bolsa_associada: string | null }[]; aluno?: { nome: string; email: string | null; celular: string | null; cpf: string | null } | null }

const PAGINA = 500
const brl2 = brlx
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
    const [form, setForm] = useState<number | "novo" | null>(null)
    const qc = useQueryClient()
    const cad = useCadastros()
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
                <div className="ml-auto flex gap-2"><button type="button" onClick={csv} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs hover:bg-[var(--bg-card)]"><Download className="h-3.5 w-3.5" />CSV</button>
                <button type="button" onClick={() => setForm("novo")} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-white"><Plus className="h-4 w-4" />Incluir</button></div>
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
                            <tr key={`${l.empresa}${l.id}`} onClick={() => (l.origem === "sistema" && l.plano_id ? setForm(l.plano_id) : setAberto(l))} className="cursor-pointer border-b border-[var(--border)]/50 hover:bg-[var(--bg-card-hover)]">
                                <td className="px-2 py-2">{l.numero_parcela ?? "—"}{l.origem === "sistema" && <span className="ml-1 rounded bg-primary/15 px-1 text-[10px] text-primary">Sistema</span>}</td><td className="px-2 font-medium">{l.sacado ?? "—"}</td><td className="px-2">{dataBr(l.vencimento)}</td>
                                <td className="px-2 text-right">{brl2(l.valor)}</td><td className="px-2">{l.categoria ?? "—"}</td>
                                <td className="px-2"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SELO[l.situacao]}`}>{l.situacao}</span></td>
                                <td className="px-2">{dataBr(l.data_pagamento) || "—"}</td><td className="px-2 text-right">{l.valor_pago != null && l.situacao === "Quitada" ? brl2(l.valor_pago) : "—"}</td>
                                <td className="px-2 text-right">{l.juros_multa ? brl2(l.juros_multa) : "—"}</td><td className="px-2">{l.forma ?? "—"}</td><td className="px-2 text-xs">{l.bolsa || "—"}</td>
                                {empresa === "todas" && <td className="px-2">{NOME[l.empresa]}</td>}</tr>))}
                    </tbody>
                </table>
                {linhas.length < total && <div className="p-3 text-center"><button type="button" onClick={() => setMais((m) => m + 1)} disabled={isFetching} className="rounded-full border border-[var(--border)] px-4 py-1.5 text-sm hover:bg-[var(--bg-card-hover)] disabled:opacity-50">Mostrar mais ({linhas.length} de {total.toLocaleString("pt-BR")})</button></div>}
            </div>
            <p className="text-xs text-[var(--text-muted)]">Dados do Sponte, atualizados de hora em hora. Valor é o de tabela (sem bolsa); juros e multa são estimados como no Sponte (multa 2% + 0,033% ao dia sobre parcela vencida). Parcelas marcadas como "Sistema" na lista são lançadas aqui e podem ser quitadas, canceladas e estornadas; as do Sponte continuam sendo quitadas e canceladas no Sponte.</p>
            {aberto && <Detalhe l={aberto} onClose={() => setAberto(null)} />}
            {form && cad.data && <ReceberForm id={form === "novo" ? null : form} cad={cad.data} onClose={() => setForm(null)} onChanged={() => { qc.invalidateQueries({ queryKey: ["fin-receber"] }); qc.invalidateQueries({ queryKey: ["fin-saidas"] }) }} />}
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

// ---------------------------------------------------------------- lançamento e quitação próprios
interface PlanoR { id?: number; empresa: Empresa; sacado_tipo: "aluno" | "cliente" | "funcionario"; sacado_nome: string; sacado_ref: number | null; numero_documento: string; data_entrada: string; valor_parcela: string; num_parcelas: string; valor_total: string; primeiro_vencimento: string; categoria_id: string; complemento: string; data_competencia: string; bolsa_pct: string; bolsa_motivo: string; forma_cobranca: string; conta_id: string; observacoes: string }
interface ParcR { id?: number; numero: number; valor: number; vencimento: string; forma_cobranca: string; situacao: "Pendente" | "Quitada" | "Cancelada"; data_pagamento: string; valor_pago: string; tipo_recebimento: string; conta_id: string; competencia: string }
const hojeR = () => iso(new Date())
const vazioR = (): PlanoR => ({ empresa: "faculdade", sacado_tipo: "aluno", sacado_nome: "", sacado_ref: null, numero_documento: "", data_entrada: hojeR(), valor_parcela: "", num_parcelas: "1", valor_total: "", primeiro_vencimento: hojeR(), categoria_id: "", complemento: "", data_competencia: "", bolsa_pct: "0", bolsa_motivo: "", forma_cobranca: "Pix", conta_id: "", observacoes: "" })
const sitR = (p: { situacao: string; vencimento: string }) => (p.situacao === "Pendente" && p.vencimento < hojeR() ? "Vencida" : p.situacao)
const devido = (valor: number, bolsa: number) => Math.round(valor * (1 - bolsa / 100) * 100) / 100
function comEncargos(valor: number, bolsa: number, venc: string, data: string) {
    const base = devido(valor, bolsa); const dias = Math.max(0, Math.round((new Date(data).getTime() - new Date(venc).getTime()) / 864e5))
    return dias > 0 ? Math.round(base * (1 + 0.02 + 0.00033 * dias) * 100) / 100 : base
}

function ReceberForm({ id, cad, onClose, onChanged }: { id: number | null; cad: NonNullable<ReturnType<typeof useCadastros>["data"]>; onClose: () => void; onChanged: () => void }) {
    const [aba, setAba] = useState<"plano" | "parcelas" | "obs">("plano")
    const [p, setP] = useState<PlanoR>(vazioR())
    const [planoId, setPlanoId] = useState<number | null>(id)
    const [parcelas, setParcelas] = useState<ParcR[]>([])
    const [carregando, setCarregando] = useState(!!id)
    const [salvando, setSalvando] = useState(false)
    const [alunos, setAlunos] = useState<{ aluno_id: number; nome: string; ra: string | null }[]>([])
    const [profs, setProfs] = useState<string[]>([])
    const [quitando, setQuitando] = useState<number | null>(null)
    const [q, setQ] = useState({ data: hojeR(), valor: "", tipo: "Pix", conta: "" })

    async function carregar(pid: number) {
        await supabase.auth.getSession()
        const [a, b] = await Promise.all([supabase.from("fin_receber").select("*").eq("id", pid).single(), supabase.from("fin_receber_parcelas").select("*").eq("receber_id", pid).order("numero")])
        if (a.error || !a.data) { toast.error("Não foi possível abrir a conta."); onClose(); return }
        const d = a.data as Record<string, unknown>; const s = (v: unknown) => (v == null ? "" : String(v))
        setP({ id: pid, empresa: d.empresa as Empresa, sacado_tipo: d.sacado_tipo as PlanoR["sacado_tipo"], sacado_nome: s(d.sacado_nome), sacado_ref: (d.sacado_ref as number) ?? null, numero_documento: s(d.numero_documento), data_entrada: s(d.data_entrada), valor_parcela: s(d.valor_parcela), num_parcelas: s(d.num_parcelas), valor_total: s(d.valor_total), primeiro_vencimento: s(d.primeiro_vencimento), categoria_id: s(d.categoria_id), complemento: s(d.complemento), data_competencia: s(d.data_competencia), bolsa_pct: s(d.bolsa_pct), bolsa_motivo: s(d.bolsa_motivo), forma_cobranca: s(d.forma_cobranca), conta_id: s(d.conta_id), observacoes: s(d.observacoes) })
        setParcelas(((b.data ?? []) as Record<string, unknown>[]).map((x) => ({ id: x.id as number, numero: x.numero as number, valor: Number(x.valor), vencimento: s(x.vencimento), forma_cobranca: s(x.forma_cobranca), situacao: x.situacao as ParcR["situacao"], data_pagamento: s(x.data_pagamento), valor_pago: s(x.valor_pago), tipo_recebimento: s(x.tipo_recebimento), conta_id: s(x.conta_id), competencia: s(x.competencia) })))
        setCarregando(false)
    }
    useEffect(() => { if (id) carregar(id) }, [id])
    useEffect(() => { supabase.from("ac_professores").select("nome").order("nome").then(({ data }) => setProfs((data ?? []).map((x: { nome: string }) => x.nome))) }, [])
    useEffect(() => {
        if (p.sacado_tipo !== "aluno" || p.sacado_nome.length < 3 || p.sacado_ref) { setAlunos([]); return }
        const t = setTimeout(async () => { const { data } = await supabase.rpc("aluno_buscar", { p_q: p.sacado_nome }); setAlunos((data ?? []).slice(0, 6)) }, 350)
        return () => clearTimeout(t)
    }, [p.sacado_nome, p.sacado_tipo, p.sacado_ref])

    const set = <K extends keyof PlanoR>(k: K, v: PlanoR[K]) => setP((x) => ({ ...x, [k]: v }))
    const bolsa = num(p.bolsa_pct)
    const contas = cad.contas.filter((c) => c.empresa === p.empresa && c.ativo)
    const upd = (i: number, patch: Partial<ParcR>) => setParcelas((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)))
    const temQuitada = parcelas.some((x) => x.situacao === "Quitada")

    function gerar() {
        const n = Math.max(1, Math.min(120, Math.floor(num(p.num_parcelas))))
        let vp = num(p.valor_parcela)
        if (!vp && num(p.valor_total)) vp = Math.round((num(p.valor_total) / n) * 100) / 100
        if (!vp || !p.primeiro_vencimento) { toast.error("Informe o valor e o 1º vencimento."); return }
        const mantidas = parcelas.filter((x) => x.situacao === "Quitada")
        if (mantidas.length && !confirm("As parcelas quitadas serão mantidas; as demais são refeitas. Continuar?")) return
        const novas: ParcR[] = []
        for (let i = mantidas.length; i < n; i++) {
            const venc = addMeses(p.primeiro_vencimento, i)
            novas.push({ numero: i + 1, valor: vp, vencimento: venc, forma_cobranca: p.forma_cobranca, situacao: "Pendente", data_pagamento: "", valor_pago: "", tipo_recebimento: "", conta_id: p.conta_id, competencia: p.data_competencia ? addMeses(p.data_competencia, i) : venc.slice(0, 8) + "01" })
        }
        setParcelas([...mantidas, ...novas].map((x, i) => ({ ...x, numero: i + 1 })))
        setP((x) => ({ ...x, valor_parcela: String(vp), valor_total: String(Math.round(vp * n * 100) / 100) }))
        setAba("parcelas")
    }

    async function salvar(fechar: boolean) {
        if (!p.sacado_nome.trim()) { toast.error("Informe o sacado."); setAba("plano"); return }
        if (!p.categoria_id) { toast.error("Escolha a categoria."); setAba("plano"); return }
        if (!parcelas.length) { toast.error("Gere as parcelas antes de salvar."); setAba("parcelas"); return }
        setSalvando(true)
        try {
            await supabase.auth.getSession()
            const plano = { ...p, valor_parcela: num(p.valor_parcela), num_parcelas: parcelas.length, valor_total: parcelas.reduce((s, x) => s + num(x.valor), 0), bolsa_pct: bolsa }
            const { data, error } = await withTimeout(supabase.rpc("fin_receber_salvar", { p_plano: plano, p_parcelas: parcelas.map((x) => ({ ...x, valor: num(x.valor) })) }), 30000, "Salvar")
            if (error) throw error
            toast.success("Conta salva."); onChanged()
            if (fechar) onClose(); else { setPlanoId(data as number); await carregar(data as number) }
        } catch (e) { toast.error((e as { message?: string })?.message ?? "Não foi possível salvar.") } finally { setSalvando(false) }
    }
    async function agir(i: number, acao: "cancelar" | "reabrir" | "estornar") {
        const x = parcelas[i]; if (!x.id || !planoId) return
        if (acao === "estornar" && !confirm("Estornar o recebimento desta parcela? Ela volta para pendente.")) return
        const { error } = await supabase.rpc("fin_receber_desfazer", { p_parcela_id: x.id, p_acao: acao })
        if (error) { toast.error(error.message); return }
        toast.success(acao === "cancelar" ? "Parcela cancelada." : acao === "estornar" ? "Recebimento estornado." : "Parcela reaberta."); onChanged(); await carregar(planoId)
    }
    function abrirQuitar(i: number) {
        const x = parcelas[i]
        setQ({ data: hojeR(), valor: String(comEncargos(x.valor, bolsa, x.vencimento, hojeR())), tipo: x.forma_cobranca || "Pix", conta: x.conta_id || p.conta_id })
        setQuitando(i)
    }
    async function quitar() {
        if (quitando == null) return; const x = parcelas[quitando]; if (!x.id || !planoId) return
        const { error } = await supabase.rpc("fin_receber_quitar", { p_parcela_id: x.id, p_data: q.data, p_valor: num(q.valor), p_tipo: q.tipo, p_conta: q.conta ? Number(q.conta) : null })
        if (error) { toast.error(error.message); return }
        toast.success("Parcela quitada."); setQuitando(null); onChanged(); await carregar(planoId)
    }
    async function excluir() {
        if (!planoId || !confirm("Excluir esta conta e todas as parcelas? Não dá para desfazer.")) return
        const { error } = await supabase.rpc("fin_receber_excluir", { p_id: planoId })
        if (error) { toast.error(error.message); return }
        toast.success("Conta excluída."); onChanged(); onClose()
    }

    const Aba = ({ k, t }: { k: typeof aba; t: string }) => <button type="button" onClick={() => setAba(k)} className={`rounded-full px-4 py-1.5 text-sm font-medium ${aba === k ? "bg-primary text-white" : "bg-[var(--bg-card-hover)]"}`}>{t}</button>
    const Cmp = ({ t, children, cls = "" }: { t: string; children: React.ReactNode; cls?: string }) => <div className={cls}><Rot>{t}</Rot>{children}</div>
    const recebido = parcelas.filter((x) => x.situacao === "Quitada").reduce((s, x) => s + num(x.valor_pago), 0)

    return (
        <Modal titulo={planoId ? `Editar conta a receber · ${p.sacado_nome || "…"}` : "Nova conta a receber"} onClose={onClose} largura="max-w-5xl" painel={false}>
            {carregando ? <div className="p-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></div> : (<>
                <div className="mb-4 flex gap-2"><Aba k="plano" t="Dados do plano" /><Aba k="parcelas" t={`Parcelas (${parcelas.length})`} /><Aba k="obs" t="Observações" /></div>
                <div className="rounded-xl bg-[var(--bg-card-hover)] p-4">
                    {aba === "plano" && (
                        <div className="grid gap-x-4 md:grid-cols-4">
                            <Cmp t="Empresa"><select className={CAMPO} value={p.empresa} disabled={temQuitada} onChange={(e) => setP((x) => ({ ...x, empresa: e.target.value as Empresa, conta_id: "" }))}><option value="faculdade">Faculdade</option><option value="escola">Escola</option></select></Cmp>
                            <Cmp t="Sacado" cls="md:col-span-3">
                                <div className="mb-2 flex gap-4 text-sm">{(["aluno", "cliente", "funcionario"] as const).map((t) => (
                                    <label key={t} className="flex items-center gap-1.5"><input type="radio" checked={p.sacado_tipo === t} onChange={() => setP((x) => ({ ...x, sacado_tipo: t, sacado_ref: null, sacado_nome: "" }))} />{t === "aluno" ? "Aluno" : t === "cliente" ? "Cliente/Empresa" : "Funcionário"}</label>))}</div>
                                <Inp list={p.sacado_tipo === "funcionario" ? "dl-func-r" : undefined} placeholder={p.sacado_tipo === "aluno" ? "Digite o nome do aluno para buscar" : p.sacado_tipo === "funcionario" ? "Digite o nome do funcionário" : "Digite o nome do cliente ou da empresa"} value={p.sacado_nome} onChange={(e) => setP((x) => ({ ...x, sacado_nome: e.target.value, sacado_ref: null }))} />
                                <datalist id="dl-func-r">{profs.map((n) => <option key={n} value={n} />)}</datalist>
                                {alunos.length > 0 && <div className="mt-1 rounded-lg bg-[var(--bg-input)] ring-1 ring-[var(--border-input)]">{alunos.map((a) => <button key={a.aluno_id} type="button" onClick={() => setP((x) => ({ ...x, sacado_nome: a.nome, sacado_ref: a.aluno_id }))} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-[var(--bg-card-hover)]">{a.nome}{a.ra ? ` · RA ${a.ra}` : ""}</button>)}</div>}
                            </Cmp>
                            <Cmp t="Valor da parcela (R$)"><Inp type="number" step="0.01" placeholder="0,00" value={p.valor_parcela} onChange={(e) => setP((x) => ({ ...x, valor_parcela: e.target.value, valor_total: e.target.value ? String(Math.round(num(e.target.value) * num(x.num_parcelas) * 100) / 100) : x.valor_total }))} /></Cmp>
                            <Cmp t="Parcelas"><Inp type="number" min={1} max={120} placeholder="1" value={p.num_parcelas} onChange={(e) => setP((x) => ({ ...x, num_parcelas: e.target.value, valor_total: x.valor_parcela ? String(Math.round(num(x.valor_parcela) * num(e.target.value) * 100) / 100) : x.valor_total }))} /></Cmp>
                            <Cmp t="Valor total (R$)"><Inp type="number" step="0.01" placeholder="0,00" value={p.valor_total} onChange={(e) => setP((x) => ({ ...x, valor_total: e.target.value, valor_parcela: e.target.value && num(x.num_parcelas) ? String(Math.round((num(e.target.value) / num(x.num_parcelas)) * 100) / 100) : x.valor_parcela }))} /></Cmp>
                            <Cmp t="1º vencimento"><Inp type="date" value={p.primeiro_vencimento} onChange={(e) => set("primeiro_vencimento", e.target.value)} /></Cmp>
                            <Cmp t="Bolsa / desconto (%)"><Inp type="number" step="0.01" min={0} max={100} placeholder="0" value={p.bolsa_pct} onChange={(e) => set("bolsa_pct", e.target.value)} /></Cmp>
                            <Cmp t="Motivo do desconto" cls="md:col-span-2"><Inp placeholder="Digite o motivo do desconto manual" value={p.bolsa_motivo} onChange={(e) => set("bolsa_motivo", e.target.value)} /></Cmp>
                            <Cmp t="Data de competência"><Inp type="date" value={p.data_competencia} onChange={(e) => set("data_competencia", e.target.value)} /></Cmp>
                            <Cmp t="Categoria (plano de contas)"><select className={CAMPO} value={p.categoria_id} onChange={(e) => set("categoria_id", e.target.value)}><option value="">Selecione a categoria</option>{cad.categorias.filter((c) => c.ativo && c.tipo === "receita").map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Cmp>
                            <Cmp t="Complemento" cls="md:col-span-2"><Inp placeholder="Digite o complemento (ex.: Reposição de disciplina)" value={p.complemento} onChange={(e) => set("complemento", e.target.value)} /></Cmp>
                            <Cmp t="Nº do documento"><Inp placeholder="Digite o nº do documento" value={p.numero_documento} onChange={(e) => set("numero_documento", e.target.value)} /></Cmp>
                            <Cmp t="Forma de cobrança"><select className={CAMPO} value={p.forma_cobranca} onChange={(e) => set("forma_cobranca", e.target.value)}>{FORMAS.map((f) => <option key={f}>{f}</option>)}</select></Cmp>
                            <Cmp t="Conta a creditar"><select className={CAMPO} value={p.conta_id} onChange={(e) => set("conta_id", e.target.value)}><option value="">Selecione a conta</option>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Cmp>
                            <div className="flex items-end"><button type="button" onClick={gerar} className="inline-flex items-center gap-1.5 rounded-full border border-primary px-4 py-2 text-sm font-medium text-primary hover:bg-primary/10"><Zap className="h-4 w-4" />{parcelas.length ? "Refazer parcelas" : "Gerar parcelas"}</button></div>
                        </div>)}
                    {aba === "parcelas" && (
                        <div className="overflow-x-auto">
                            {!parcelas.length && <p className="p-6 text-center text-sm text-[var(--text-muted)]">Nenhuma parcela. Preencha os dados do plano e clique em "Gerar parcelas".</p>}
                            {!!parcelas.length && <table className="w-full min-w-[960px] text-sm">
                                <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{["Nº", "Valor (tabela)", "A cobrar", "Vencimento", "Forma", "Situação", "Pago em", "Valor pago", ""].map((h) => <th key={h} className="px-1 pb-2">{h}</th>)}</tr></thead>
                                <tbody>{parcelas.map((x, i) => { const fixa = x.situacao === "Quitada"; return (
                                    <tr key={x.id ?? `n${i}`} className="align-middle">
                                        <td className="px-1 py-1 tabular-nums">{x.numero}</td>
                                        <td className="px-1"><Inp type="number" step="0.01" value={x.valor} disabled={fixa} onChange={(e) => upd(i, { valor: num(e.target.value) })} className={`${CAMPO} !w-28`} /></td>
                                        <td className="px-1 tabular-nums">{brl2(devido(x.valor, bolsa))}</td>
                                        <td className="px-1"><Inp type="date" value={x.vencimento} disabled={fixa} onChange={(e) => upd(i, { vencimento: e.target.value })} className={`${CAMPO} !w-36`} /></td>
                                        <td className="px-1"><select className={`${CAMPO} !w-36`} value={x.forma_cobranca} onChange={(e) => upd(i, { forma_cobranca: e.target.value })}>{FORMAS.map((f) => <option key={f}>{f}</option>)}</select></td>
                                        <td className="px-1"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SELO[sitR(x)]}`}>{sitR(x)}</span></td>
                                        <td className="px-1">{dataBr(x.data_pagamento) || "—"}</td><td className="px-1 tabular-nums">{x.valor_pago ? brl2(num(x.valor_pago)) : "—"}</td>
                                        <td className="whitespace-nowrap px-1">
                                            {x.situacao === "Pendente" && x.id && <><button type="button" onClick={() => abrirQuitar(i)} className="mr-1 rounded-full bg-emerald-600 px-3 py-1 text-xs font-medium text-white">Quitar</button><button type="button" onClick={() => agir(i, "cancelar")} className="mr-1 rounded-full border border-[var(--border)] px-3 py-1 text-xs">Cancelar</button></>}
                                            {x.situacao === "Quitada" && <button type="button" onClick={() => agir(i, "estornar")} className="rounded-full border border-[var(--border)] px-3 py-1 text-xs">Estornar</button>}
                                            {x.situacao === "Cancelada" && x.id && <button type="button" onClick={() => agir(i, "reabrir")} className="rounded-full border border-[var(--border)] px-3 py-1 text-xs">Reabrir</button>}
                                            {!x.id && <button type="button" onClick={() => setParcelas((l) => l.filter((_, j) => j !== i).map((y, k) => ({ ...y, numero: k + 1 })))} title="Remover" className="text-red-500"><Trash2 className="h-4 w-4" /></button>}
                                        </td></tr>) })}</tbody>
                                <tfoot><tr><td colSpan={9} className="px-1 pt-3 text-sm font-semibold tabular-nums">Total de tabela: {brl2(parcelas.reduce((s, x) => s + num(x.valor), 0))} · a cobrar: {brl2(parcelas.filter((x) => x.situacao !== "Cancelada").reduce((s, x) => s + devido(num(x.valor), bolsa), 0))} · recebido: {brl2(recebido)}</td></tr></tfoot>
                            </table>}
                            {parcelas.some((x) => !x.id) && <p className="mt-2 text-xs text-[var(--text-muted)]">Salve a conta para poder quitar ou cancelar as parcelas novas.</p>}
                        </div>)}
                    {aba === "obs" && <textarea className={`${CAMPO} min-h-[200px]`} placeholder="Digite aqui as observações da conta" value={p.observacoes} onChange={(e) => set("observacoes", e.target.value)} />}
                </div>
                <div className="mt-4 flex items-center justify-between">
                    {planoId ? <button type="button" onClick={excluir} disabled={temQuitada} title={temQuitada ? "Há parcela quitada" : ""} className="inline-flex items-center gap-1.5 rounded-full border border-red-500/50 px-4 py-2 text-sm text-red-500 disabled:opacity-40"><Trash2 className="h-4 w-4" />Excluir plano</button> : <span />}
                    <div className="flex gap-2"><button type="button" onClick={onClose} className="rounded-full border border-[var(--border)] px-5 py-2 text-sm">Sair</button>
                        <button type="button" onClick={() => salvar(false)} disabled={salvando} className="rounded-full border border-primary px-5 py-2 text-sm font-medium text-primary disabled:opacity-60">Salvar</button>
                        <button type="button" onClick={() => salvar(true)} disabled={salvando} className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2 text-sm font-medium text-white disabled:opacity-60">{salvando && <Loader2 className="h-4 w-4 animate-spin" />}Salvar e fechar</button></div>
                </div>
                {quitando != null && (
                    <Modal titulo={`Quitar parcela ${parcelas[quitando].numero}`} onClose={() => setQuitando(null)} largura="max-w-md">
                        <p className="text-sm text-[var(--text-muted)]">A cobrar: {brl2(devido(parcelas[quitando].valor, bolsa))}. Vencida: o valor sugerido inclui multa de 2% e 0,033% ao dia.</p>
                        <Rot>Data do recebimento</Rot><Inp type="date" value={q.data} onChange={(e) => setQ((x) => ({ ...x, data: e.target.value, valor: String(comEncargos(parcelas[quitando].valor, bolsa, parcelas[quitando].vencimento, e.target.value)) }))} />
                        <Rot>Valor recebido (R$)</Rot><Inp type="number" step="0.01" placeholder="0,00" value={q.valor} onChange={(e) => setQ((x) => ({ ...x, valor: e.target.value }))} />
                        <Rot>Tipo de recebimento</Rot><select className={CAMPO} value={q.tipo} onChange={(e) => setQ((x) => ({ ...x, tipo: e.target.value }))}>{FORMAS.map((f) => <option key={f}>{f}</option>)}</select>
                        <Rot>Conta creditada</Rot><select className={CAMPO} value={q.conta} onChange={(e) => setQ((x) => ({ ...x, conta: e.target.value }))}><option value="">Selecione a conta</option>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
                        <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setQuitando(null)} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm">Cancelar</button><button type="button" onClick={quitar} className="rounded-full bg-emerald-600 px-5 py-2 text-sm font-medium text-white">Confirmar quitação</button></div>
                    </Modal>)}
            </>)}
        </Modal>
    )
}
