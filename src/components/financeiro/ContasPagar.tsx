// Contas a Pagar próprio (referência: Contas a Pagar do Sponte). Cada conta tem plano (dados) + parcelas;
// as parcelas alimentam DRE (despesas), fluxo de caixa (saídas) e conciliação (pagamentos por conta).
import { useEffect, useMemo, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Download, Loader2, Paperclip, Plus, Settings2, Trash2, Zap } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { withTimeout } from "@/utils/withTimeout"
import { showError, showSuccess } from "@/utils/toast"
import { Modal, Rot } from "@/components/ava-admin/ui"
import { CAMPO, Inp } from "@/components/cpa/cpaUi"
import { dataBr, iso, NOME } from "./financeiroUtil"

const toast = { error: showError, success: showSuccess }
type Empresa = "faculdade" | "escola"
interface Cat { id: number; nome: string; grupo: string; ativo: boolean; tipo: "despesa" | "receita" }
interface Conta { id: number; empresa: Empresa; nome: string; ativo: boolean }
interface Forn { id: number; nome: string; ativo: boolean }
interface Anexo { path: string; nome: string }
interface Parcela { id?: number; numero: number; valor: number; vencimento: string; forma_cobranca: string; situacao: "Pendente" | "Paga" | "Cancelada"; data_pagamento: string; valor_pago: string; conta_id: string; data_referencia: string; competencia: string; numero_recibo: string; anexos: Anexo[] }
interface Plano { id?: number; empresa: Empresa; destino_tipo: "aluno" | "fornecedor" | "funcionario"; destino_nome: string; destino_ref: number | null; numero_documento: string; data_entrada: string; valor_parcela: string; num_parcelas: string; valor_total: string; primeiro_vencimento: string; categoria_id: string; complemento: string; descricao: string; data_competencia: string; forma_cobranca: string; conta_id: string; mora_diaria_pct: string; observacoes: string }
interface Linha { id: number; numero: number; valor: number; vencimento: string; situacao: string; data_pagamento: string | null; valor_pago: number | null; forma_cobranca: string | null; numero_recibo: string | null; pagar: { id: number; empresa: Empresa; destino_nome: string; num_parcelas: number; forma_cobranca: string | null; categoria: { nome: string } | null } }

export const FORMAS = ["Pix", "Boleto", "Transferência Bancária", "Dinheiro", "Cartão", "Débito automático", "Cheque"]
export const brl2 = (v: number) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
const hoje = () => iso(new Date())
export const num = (v: string | number | null | undefined) => Number(String(v ?? "").replace(",", ".")) || 0

export function addMeses(d: string, n: number) {
    const [y, m, dia] = d.split("-").map(Number)
    const alvo = new Date(y, m - 1 + n, 1)
    const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate()
    return iso(new Date(alvo.getFullYear(), alvo.getMonth(), Math.min(dia, ultimo), 12))
}
const planoVazio = (): Plano => ({ empresa: "faculdade", destino_tipo: "fornecedor", destino_nome: "", destino_ref: null, numero_documento: "", data_entrada: hoje(), valor_parcela: "", num_parcelas: "1", valor_total: "", primeiro_vencimento: hoje(), categoria_id: "", complemento: "", descricao: "", data_competencia: "", forma_cobranca: "Pix", conta_id: "", mora_diaria_pct: "0", observacoes: "" })
const situacaoDe = (p: { situacao: string; vencimento: string }) => (p.situacao === "Pendente" && p.vencimento < hoje() ? "Vencida" : p.situacao)
const SELO: Record<string, string> = { Paga: "bg-emerald-500/15 text-emerald-600", Vencida: "bg-red-500/15 text-red-600", Pendente: "bg-amber-500/15 text-amber-600", Cancelada: "bg-slate-500/15 text-slate-500" }

export function useCadastros() {
    return useQuery({
        queryKey: ["fin-cadastros"], staleTime: 60_000,
        queryFn: async () => {
            await supabase.auth.getSession()
            const [c, b, f] = await Promise.all([
                supabase.from("fin_categorias").select("*").order("grupo").order("nome"),
                supabase.from("fin_contas_bancarias").select("*").order("nome"),
                supabase.from("fin_fornecedores").select("id,nome,ativo").order("nome"),
            ])
            if (c.error) throw c.error
            return { categorias: (c.data ?? []) as Cat[], contas: (b.data ?? []) as Conta[], fornecedores: (f.data ?? []) as Forn[] }
        },
    })
}

export function ContasPagar() {
    const qc = useQueryClient()
    const [empresa, setEmpresa] = useState<"todas" | Empresa>("todas")
    const [status, setStatus] = useState<"todas" | "abertas" | "vencidas" | "pagas">("abertas")
    const [de, setDe] = useState(() => { const h = new Date(); return iso(new Date(h.getFullYear(), h.getMonth() - 1, 1)) })
    const [ate, setAte] = useState(() => { const h = new Date(); return iso(new Date(h.getFullYear(), h.getMonth() + 3, 0)) })
    const [busca, setBusca] = useState("")
    const [cat, setCat] = useState("todas")
    const [aberto, setAberto] = useState<number | "novo" | null>(null)
    const [cadastros, setCadastros] = useState(false)
    const cad = useCadastros()

    const { data: linhas = [], isFetching, error } = useQuery({
        queryKey: ["fin-pagar-lista", de, ate], staleTime: 15_000,
        queryFn: async () => {
            await supabase.auth.getSession()
            const { data, error } = await withTimeout(supabase.from("fin_pagar_parcelas")
                .select("id,numero,valor,vencimento,situacao,data_pagamento,valor_pago,forma_cobranca,numero_recibo,pagar:fin_pagar!inner(id,empresa,destino_nome,num_parcelas,forma_cobranca,categoria:fin_categorias(nome))")
                .gte("vencimento", de).lte("vencimento", ate).order("vencimento").limit(2000), 30000, "A lista de contas")
            if (error) throw error
            return (data ?? []) as unknown as Linha[]
        },
    })

    const lista = useMemo(() => linhas.filter((l) => {
        const s = situacaoDe(l)
        return (empresa === "todas" || l.pagar.empresa === empresa)
            && (status === "todas" || (status === "abertas" ? s === "Pendente" || s === "Vencida" : status === "vencidas" ? s === "Vencida" : s === "Paga"))
            && (cat === "todas" || l.pagar.categoria?.nome === cat)
            && (!busca || l.pagar.destino_nome.toLowerCase().includes(busca.toLowerCase()))
    }), [linhas, empresa, status, cat, busca])

    const k = useMemo(() => {
        const soma = (f: (l: Linha) => boolean, v: (l: Linha) => number = (l) => l.valor) => lista.filter(f).reduce((s, l) => s + v(l), 0)
        return {
            aberto: soma((l) => ["Pendente", "Vencida"].includes(situacaoDe(l))),
            vencido: soma((l) => situacaoDe(l) === "Vencida"),
            sete: soma((l) => l.situacao === "Pendente" && l.vencimento >= hoje() && l.vencimento <= iso(new Date(Date.now() + 7 * 864e5))),
            pago: soma((l) => l.situacao === "Paga", (l) => l.valor_pago ?? l.valor),
        }
    }, [lista])

    function csv() {
        const e = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`
        const txt = ["Destino;Parcela;Vencimento;Valor;Categoria;Situação;Data pgto;Valor pago;Forma;Empresa", ...lista.map((l) => [l.pagar.destino_nome, `${l.numero}/${l.pagar.num_parcelas}`, dataBr(l.vencimento), String(l.valor).replace(".", ","), l.pagar.categoria?.nome, situacaoDe(l), dataBr(l.data_pagamento), l.valor_pago ?? "", l.forma_cobranca ?? l.pagar.forma_cobranca, NOME[l.pagar.empresa]].map(e).join(";"))].join("\n")
        const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + txt], { type: "text/csv;charset=utf-8" })); a.download = "contas-a-pagar.csv"; a.click()
    }
    const recarregar = () => { qc.invalidateQueries({ queryKey: ["fin-pagar-lista"] }); qc.invalidateQueries({ queryKey: ["fin-saidas"] }) }
    const SEL = `${CAMPO} !w-auto`

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {([["Em aberto na lista", k.aberto, ""], ["Vencido", k.vencido, "text-red-500"], ["Vence em 7 dias", k.sete, "text-amber-500"], ["Pago na lista", k.pago, "text-emerald-500"]] as const).map(([t, v, c]) => (
                    <div key={t} className="glass-card p-4"><p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{t}</p><p className={`mt-1 text-xl font-bold tabular-nums ${c}`}>{brl2(v)}</p></div>))}
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--bg-card-hover)] p-3">
                <Inp placeholder="Buscar por destino (aluno, fornecedor, funcionário)" value={busca} onChange={(e) => setBusca(e.target.value)} className={`${CAMPO} !w-64`} />
                <select value={empresa} onChange={(e) => setEmpresa(e.target.value as typeof empresa)} className={SEL}><option value="todas">Todas as empresas</option><option value="faculdade">Faculdade</option><option value="escola">Escola</option></select>
                <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={SEL}><option value="abertas">Em aberto</option><option value="vencidas">Vencidas</option><option value="pagas">Pagas</option><option value="todas">Todas</option></select>
                <select value={cat} onChange={(e) => setCat(e.target.value)} className={SEL}><option value="todas">Todas as categorias</option>{cad.data?.categorias.filter((c) => c.tipo === "despesa").map((c) => <option key={c.id} value={c.nome}>{c.nome}</option>)}</select>
                <label className="flex items-center gap-1 text-xs text-[var(--text-muted)]">Vencimento de<Inp type="date" value={de} onChange={(e) => setDe(e.target.value)} className={`${CAMPO} !w-auto`} />até<Inp type="date" value={ate} onChange={(e) => setAte(e.target.value)} className={`${CAMPO} !w-auto`} /></label>
                <div className="ml-auto flex gap-2">
                    <button type="button" onClick={csv} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs hover:bg-[var(--bg-card)]"><Download className="h-3.5 w-3.5" />CSV</button>
                    <button type="button" onClick={() => setCadastros(true)} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs hover:bg-[var(--bg-card)]"><Settings2 className="h-3.5 w-3.5" />Cadastros</button>
                    <button type="button" onClick={() => setAberto("novo")} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-white"><Plus className="h-4 w-4" />Nova conta</button>
                </div>
            </div>
            <div className="glass-card overflow-x-auto p-2">
                <table className="w-full min-w-[980px] text-sm">
                    <thead><tr className="border-b border-[var(--border)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                        {["Parc.", "Destino", "Vencimento", "Valor", "Categoria", "Situação", "Pago em", "Valor pago", "Forma", "Empresa"].map((h) => <th key={h} className="px-2 py-2">{h}</th>)}</tr></thead>
                    <tbody className="tabular-nums">
                        {isFetching && !linhas.length && <tr><td colSpan={10} className="p-6 text-center text-[var(--text-muted)]"><Loader2 className="mx-auto h-4 w-4 animate-spin" /></td></tr>}
                        {error && <tr><td colSpan={10} className="p-6 text-center text-red-500">Não foi possível carregar as contas.</td></tr>}
                        {!isFetching && !error && !lista.length && <tr><td colSpan={10} className="p-6 text-center text-[var(--text-muted)]">Nenhuma conta neste filtro. Use "Nova conta" para lançar a primeira.</td></tr>}
                        {lista.map((l) => { const s = situacaoDe(l); return (
                            <tr key={l.id} onClick={() => setAberto(l.pagar.id)} className="cursor-pointer border-b border-[var(--border)]/50 hover:bg-[var(--bg-card-hover)]">
                                <td className="px-2 py-2">{l.numero}/{l.pagar.num_parcelas}</td><td className="px-2 font-medium">{l.pagar.destino_nome}</td><td className="px-2">{dataBr(l.vencimento)}</td>
                                <td className="px-2 text-right">{brl2(l.valor)}</td><td className="px-2">{l.pagar.categoria?.nome ?? "—"}</td>
                                <td className="px-2"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SELO[s]}`}>{s}</span></td>
                                <td className="px-2">{dataBr(l.data_pagamento) || "—"}</td><td className="px-2 text-right">{l.valor_pago != null ? brl2(l.valor_pago) : "—"}</td>
                                <td className="px-2">{l.forma_cobranca ?? l.pagar.forma_cobranca ?? "—"}</td><td className="px-2">{NOME[l.pagar.empresa]}</td></tr>) })}
                    </tbody>
                </table>
                {lista.length >= 2000 && <p className="p-2 text-xs text-[var(--text-muted)]">Mostrando as 2.000 primeiras: reduza o período.</p>}
            </div>
            {aberto && cad.data && <ContaForm id={aberto === "novo" ? null : aberto} cad={cad.data} onClose={() => setAberto(null)} onSaved={() => { recarregar(); setAberto(null) }} />}
            {cadastros && <Cadastros onClose={() => setCadastros(false)} />}
        </div>
    )
}

// ---------------------------------------------------------------- formulário (Dados do Plano / Parcelas / Observações)
function ContaForm({ id, cad, onClose, onSaved }: { id: number | null; cad: NonNullable<ReturnType<typeof useCadastros>["data"]>; onClose: () => void; onSaved: () => void }) {
    const [aba, setAba] = useState<"plano" | "parcelas" | "obs">("plano")
    const [p, setP] = useState<Plano>(planoVazio())
    const [parcelas, setParcelas] = useState<Parcela[]>([])
    const [carregando, setCarregando] = useState(!!id)
    const [salvando, setSalvando] = useState(false)
    const [alunos, setAlunos] = useState<{ aluno_id: number; nome: string; ra: string | null }[]>([])
    const [profs, setProfs] = useState<string[]>([])

    useEffect(() => {
        if (!id) return
        ;(async () => {
            await supabase.auth.getSession()
            const [a, b] = await Promise.all([supabase.from("fin_pagar").select("*").eq("id", id).single(), supabase.from("fin_pagar_parcelas").select("*").eq("pagar_id", id).order("numero")])
            if (a.error || !a.data) { toast.error("Não foi possível abrir a conta."); onClose(); return }
            const d = a.data as Record<string, unknown>; const s = (v: unknown) => (v == null ? "" : String(v))
            setP({ id, empresa: d.empresa as Empresa, destino_tipo: d.destino_tipo as Plano["destino_tipo"], destino_nome: s(d.destino_nome), destino_ref: (d.destino_ref as number) ?? null, numero_documento: s(d.numero_documento), data_entrada: s(d.data_entrada), valor_parcela: s(d.valor_parcela), num_parcelas: s(d.num_parcelas), valor_total: s(d.valor_total), primeiro_vencimento: s(d.primeiro_vencimento), categoria_id: s(d.categoria_id), complemento: s(d.complemento), descricao: s(d.descricao), data_competencia: s(d.data_competencia), forma_cobranca: s(d.forma_cobranca), conta_id: s(d.conta_id), mora_diaria_pct: s(d.mora_diaria_pct), observacoes: s(d.observacoes) })
            setParcelas(((b.data ?? []) as Record<string, unknown>[]).map((x) => ({ id: x.id as number, numero: x.numero as number, valor: Number(x.valor), vencimento: s(x.vencimento), forma_cobranca: s(x.forma_cobranca), situacao: x.situacao as Parcela["situacao"], data_pagamento: s(x.data_pagamento), valor_pago: s(x.valor_pago), conta_id: s(x.conta_id), data_referencia: s(x.data_referencia), competencia: s(x.competencia), numero_recibo: s(x.numero_recibo), anexos: (x.anexos as Anexo[]) ?? [] })))
            setCarregando(false)
        })()
    }, [id])
    useEffect(() => { supabase.from("ac_professores").select("nome").order("nome").then(({ data }) => setProfs((data ?? []).map((x: { nome: string }) => x.nome))) }, [])
    useEffect(() => {
        if (p.destino_tipo !== "aluno" || p.destino_nome.length < 3 || p.destino_ref) { setAlunos([]); return }
        const t = setTimeout(async () => { const { data } = await supabase.rpc("aluno_buscar", { p_q: p.destino_nome }); setAlunos((data ?? []).slice(0, 6)) }, 350)
        return () => clearTimeout(t)
    }, [p.destino_nome, p.destino_tipo, p.destino_ref])

    const set = <K extends keyof Plano>(k: K, v: Plano[K]) => setP((x) => ({ ...x, [k]: v }))
    const contasDaEmpresa = cad.contas.filter((c) => c.empresa === p.empresa && c.ativo)
    const temPaga = parcelas.some((x) => x.situacao === "Paga")

    function gerar() {
        const n = Math.max(1, Math.min(120, Math.floor(num(p.num_parcelas))))
        let vp = num(p.valor_parcela)
        if (!vp && num(p.valor_total)) vp = Math.round((num(p.valor_total) / n) * 100) / 100
        if (!vp || !p.primeiro_vencimento) { toast.error("Informe o valor e o 1º vencimento."); return }
        const base = parcelas.filter((x) => x.situacao === "Paga")
        if (base.length && !confirm("As parcelas pagas serão mantidas; as demais são refeitas. Continuar?")) return
        const novas: Parcela[] = []
        for (let i = base.length; i < n; i++) {
            const venc = addMeses(p.primeiro_vencimento, i)
            novas.push({ numero: i + 1, valor: vp, vencimento: venc, forma_cobranca: p.forma_cobranca, situacao: "Pendente", data_pagamento: "", valor_pago: "", conta_id: p.conta_id, data_referencia: "", competencia: p.data_competencia ? addMeses(p.data_competencia, i) : venc.slice(0, 8) + "01", numero_recibo: "", anexos: [] })
        }
        setParcelas([...base, ...novas].map((x, i) => ({ ...x, numero: i + 1 })))
        setP((x) => ({ ...x, valor_parcela: String(vp), valor_total: String(Math.round(vp * n * 100) / 100) }))
        setAba("parcelas")
    }
    const upd = (i: number, patch: Partial<Parcela>) => setParcelas((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)))
    const marcarPaga = (i: number) => upd(i, { situacao: "Paga", data_pagamento: hoje(), valor_pago: String(parcelas[i].valor), data_referencia: parcelas[i].data_referencia || hoje(), conta_id: parcelas[i].conta_id || p.conta_id })
    const reabrir = (i: number) => upd(i, { situacao: "Pendente", data_pagamento: "", valor_pago: "" })

    async function anexar(i: number, arq: File) {
        const x = parcelas[i]
        if (!id || !x.id) { toast.error("Salve a conta antes de anexar comprovantes."); return }
        await supabase.auth.getSession()
        const path = `${id}/${x.id}/${Date.now()}-${arq.name.replace(/[^\w.\-]+/g, "_")}`
        const { error } = await supabase.storage.from("fin-anexos").upload(path, arq)
        if (error) { toast.error("Não foi possível enviar o arquivo."); return }
        upd(i, { anexos: [...x.anexos, { path, nome: arq.name }] })
        toast.success("Anexo enviado. Clique em Salvar para registrar.")
    }
    async function abrirAnexo(a: Anexo) {
        const { data } = await supabase.storage.from("fin-anexos").createSignedUrl(a.path, 120)
        if (data?.signedUrl) window.open(data.signedUrl, "_blank")
    }

    async function salvar() {
        if (!p.destino_nome.trim()) { toast.error("Informe o destino."); setAba("plano"); return }
        if (!p.primeiro_vencimento) { toast.error("Informe o vencimento."); setAba("plano"); return }
        if (!parcelas.length) { toast.error("Gere as parcelas antes de salvar."); setAba("parcelas"); return }
        if (parcelas.some((x) => x.situacao === "Paga" && !x.data_pagamento)) { toast.error("Parcela paga precisa da data de pagamento."); setAba("parcelas"); return }
        setSalvando(true)
        try {
            await supabase.auth.getSession()
            if (p.destino_tipo === "fornecedor" && !cad.fornecedores.some((f) => f.nome.toLowerCase() === p.destino_nome.trim().toLowerCase()))
                await supabase.from("fin_fornecedores").insert({ nome: p.destino_nome.trim() })
            const plano = { ...p, valor_parcela: num(p.valor_parcela), num_parcelas: parcelas.length, valor_total: parcelas.reduce((s, x) => s + num(x.valor), 0), mora_diaria_pct: num(p.mora_diaria_pct) }
            const { error } = await withTimeout(supabase.rpc("fin_pagar_salvar", { p_plano: plano, p_parcelas: parcelas.map((x) => ({ ...x, valor: num(x.valor), valor_pago: x.situacao === "Paga" ? num(x.valor_pago || x.valor) : "" })) }), 30000, "Salvar")
            if (error) throw error
            toast.success("Conta salva.")
            onSaved()
        } catch (e) { toast.error((e as { message?: string })?.message ?? "Não foi possível salvar.") } finally { setSalvando(false) }
    }
    async function excluir() {
        if (!id || !confirm("Excluir esta conta e todas as parcelas? Não dá para desfazer.")) return
        const { error } = await supabase.rpc("fin_pagar_excluir", { p_id: id })
        if (error) { toast.error(error.message); return }
        toast.success("Conta excluída."); onSaved()
    }

    const Aba = ({ k, t }: { k: typeof aba; t: string }) => <button type="button" onClick={() => setAba(k)} className={`rounded-full px-4 py-1.5 text-sm font-medium ${aba === k ? "bg-primary text-white" : "bg-[var(--bg-card-hover)] text-[var(--text-main)]"}`}>{t}</button>
    const Cmp = ({ t, children, cls = "" }: { t: string; children: React.ReactNode; cls?: string }) => <div className={cls}><Rot>{t}</Rot>{children}</div>

    return (
        <Modal titulo={id ? `Editar conta a pagar · ${p.destino_nome || "…"}` : "Nova conta a pagar"} onClose={onClose} largura="max-w-5xl" painel={false}>
            {carregando ? <div className="p-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></div> : (<>
                <div className="mb-4 flex gap-2"><Aba k="plano" t="Dados do plano" /><Aba k="parcelas" t={`Parcelas (${parcelas.length})`} /><Aba k="obs" t="Observações" /></div>
                <div className="rounded-xl bg-[var(--bg-card-hover)] p-4">
                    {aba === "plano" && (
                        <div className="grid gap-x-4 md:grid-cols-4">
                            <Cmp t="Empresa"><select className={CAMPO} value={p.empresa} onChange={(e) => setP((x) => ({ ...x, empresa: e.target.value as Empresa, conta_id: "" }))}><option value="faculdade">Faculdade</option><option value="escola">Escola</option></select></Cmp>
                            <Cmp t="Destino" cls="md:col-span-3">
                                <div className="mb-2 flex gap-4 text-sm">{(["aluno", "fornecedor", "funcionario"] as const).map((t) => (
                                    <label key={t} className="flex items-center gap-1.5"><input type="radio" checked={p.destino_tipo === t} onChange={() => setP((x) => ({ ...x, destino_tipo: t, destino_ref: null, destino_nome: "" }))} />{t === "aluno" ? "Aluno" : t === "fornecedor" ? "Cliente/Fornecedor" : "Funcionário"}</label>))}</div>
                                <Inp list={p.destino_tipo === "fornecedor" ? "dl-forn" : p.destino_tipo === "funcionario" ? "dl-func" : undefined} placeholder={p.destino_tipo === "aluno" ? "Digite o nome do aluno para buscar" : p.destino_tipo === "funcionario" ? "Digite o nome do funcionário" : "Digite o nome do fornecedor"} value={p.destino_nome} onChange={(e) => setP((x) => ({ ...x, destino_nome: e.target.value, destino_ref: null }))} />
                                <datalist id="dl-forn">{cad.fornecedores.filter((f) => f.ativo).map((f) => <option key={f.id} value={f.nome} />)}</datalist>
                                <datalist id="dl-func">{profs.map((n) => <option key={n} value={n} />)}</datalist>
                                {alunos.length > 0 && <div className="mt-1 rounded-lg bg-[var(--bg-input)] ring-1 ring-[var(--border-input)]">{alunos.map((a) => <button key={a.aluno_id} type="button" onClick={() => setP((x) => ({ ...x, destino_nome: a.nome, destino_ref: a.aluno_id }))} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-[var(--bg-card-hover)]">{a.nome}{a.ra ? ` · RA ${a.ra}` : ""}</button>)}</div>}
                            </Cmp>
                            <Cmp t="Nº do documento"><Inp placeholder="Digite o nº da nota ou documento" value={p.numero_documento} onChange={(e) => set("numero_documento", e.target.value)} /></Cmp>
                            <Cmp t="Data de entrada"><Inp type="date" value={p.data_entrada} onChange={(e) => set("data_entrada", e.target.value)} /></Cmp>
                            <Cmp t="Valor da parcela (R$)"><Inp type="number" step="0.01" placeholder="0,00" value={p.valor_parcela} onChange={(e) => setP((x) => ({ ...x, valor_parcela: e.target.value, valor_total: e.target.value ? String(Math.round(num(e.target.value) * num(x.num_parcelas) * 100) / 100) : x.valor_total }))} /></Cmp>
                            <Cmp t="Parcelas"><Inp type="number" min={1} max={120} placeholder="1" value={p.num_parcelas} onChange={(e) => setP((x) => ({ ...x, num_parcelas: e.target.value, valor_total: x.valor_parcela ? String(Math.round(num(x.valor_parcela) * num(e.target.value) * 100) / 100) : x.valor_total }))} /></Cmp>
                            <Cmp t="Valor total (R$)"><Inp type="number" step="0.01" placeholder="0,00" value={p.valor_total} onChange={(e) => setP((x) => ({ ...x, valor_total: e.target.value, valor_parcela: e.target.value && num(x.num_parcelas) ? String(Math.round((num(e.target.value) / num(x.num_parcelas)) * 100) / 100) : x.valor_parcela }))} /></Cmp>
                            <Cmp t="1º vencimento"><Inp type="date" value={p.primeiro_vencimento} onChange={(e) => set("primeiro_vencimento", e.target.value)} /></Cmp>
                            <Cmp t="Data de competência"><Inp type="date" value={p.data_competencia} onChange={(e) => set("data_competencia", e.target.value)} /></Cmp>
                            <Cmp t="Categoria (plano de contas)"><select className={CAMPO} value={p.categoria_id} onChange={(e) => set("categoria_id", e.target.value)}><option value="">Selecione a categoria</option>{cad.categorias.filter((c) => c.ativo && c.tipo === "despesa").map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Cmp>
                            <Cmp t="Complemento"><Inp placeholder="Digite o complemento" value={p.complemento} onChange={(e) => set("complemento", e.target.value)} /></Cmp>
                            <Cmp t="Descrição" cls="md:col-span-2"><Inp placeholder="Digite a descrição" value={p.descricao} onChange={(e) => set("descricao", e.target.value)} /></Cmp>
                            <Cmp t="Forma de cobrança"><select className={CAMPO} value={p.forma_cobranca} onChange={(e) => set("forma_cobranca", e.target.value)}>{FORMAS.map((f) => <option key={f}>{f}</option>)}</select></Cmp>
                            <Cmp t="Conta a debitar"><select className={CAMPO} value={p.conta_id} onChange={(e) => set("conta_id", e.target.value)}><option value="">Selecione a conta</option>{contasDaEmpresa.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Cmp>
                            <Cmp t="Mora diária (%)"><Inp type="number" step="0.001" placeholder="0,00" value={p.mora_diaria_pct} onChange={(e) => set("mora_diaria_pct", e.target.value)} /></Cmp>
                            <div className="flex items-end"><button type="button" onClick={gerar} className="inline-flex items-center gap-1.5 rounded-full border border-primary px-4 py-2 text-sm font-medium text-primary hover:bg-primary/10"><Zap className="h-4 w-4" />{parcelas.length ? "Refazer parcelas" : "Gerar parcelas"}</button></div>
                        </div>)}
                    {aba === "parcelas" && (
                        <div className="overflow-x-auto">
                            {!parcelas.length && <p className="p-6 text-center text-sm text-[var(--text-muted)]">Nenhuma parcela. Preencha os dados do plano e clique em "Gerar parcelas".</p>}
                            {!!parcelas.length && <table className="w-full min-w-[1000px] text-sm">
                                <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{["Nº", "Valor", "Vencimento", "Forma", "Situação", "Data pgto", "Valor pago", "Conta", "Competência", "Anexos", ""].map((h) => <th key={h} className="px-1 pb-2">{h}</th>)}</tr></thead>
                                <tbody>{parcelas.map((x, i) => (
                                    <tr key={x.id ?? `n${i}`} className="align-middle">
                                        <td className="px-1 py-1 tabular-nums">{x.numero}</td>
                                        <td className="px-1"><Inp type="number" step="0.01" value={x.valor} disabled={x.situacao === "Paga"} onChange={(e) => upd(i, { valor: num(e.target.value) })} className={`${CAMPO} !w-28`} /></td>
                                        <td className="px-1"><Inp type="date" value={x.vencimento} onChange={(e) => upd(i, { vencimento: e.target.value })} className={`${CAMPO} !w-36`} /></td>
                                        <td className="px-1"><select className={`${CAMPO} !w-36`} value={x.forma_cobranca} onChange={(e) => upd(i, { forma_cobranca: e.target.value })}>{FORMAS.map((f) => <option key={f}>{f}</option>)}</select></td>
                                        <td className="px-1"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SELO[situacaoDe(x)]}`}>{situacaoDe(x)}</span></td>
                                        <td className="px-1"><Inp type="date" value={x.data_pagamento} disabled={x.situacao !== "Paga"} onChange={(e) => upd(i, { data_pagamento: e.target.value })} className={`${CAMPO} !w-36`} /></td>
                                        <td className="px-1"><Inp type="number" step="0.01" value={x.valor_pago} disabled={x.situacao !== "Paga"} onChange={(e) => upd(i, { valor_pago: e.target.value })} className={`${CAMPO} !w-28`} /></td>
                                        <td className="px-1"><select className={`${CAMPO} !w-36`} value={x.conta_id} onChange={(e) => upd(i, { conta_id: e.target.value })}><option value="">—</option>{contasDaEmpresa.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></td>
                                        <td className="px-1"><Inp type="date" value={x.competencia} onChange={(e) => upd(i, { competencia: e.target.value })} className={`${CAMPO} !w-36`} /></td>
                                        <td className="px-1 whitespace-nowrap">
                                            {x.anexos.map((a) => <button key={a.path} type="button" onClick={() => abrirAnexo(a)} title={a.nome} className="mr-1 inline-flex items-center rounded bg-[var(--bg-input)] px-1.5 py-1 text-xs text-primary ring-1 ring-[var(--border-input)]"><Paperclip className="h-3 w-3" /></button>)}
                                            <label className="inline-flex cursor-pointer items-center rounded-full border border-[var(--border)] px-2 py-1 text-xs hover:bg-[var(--bg-input)]"><Plus className="h-3 w-3" /><input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) anexar(i, f); e.target.value = "" }} /></label></td>
                                        <td className="px-1 whitespace-nowrap">{x.situacao === "Paga"
                                            ? <button type="button" onClick={() => reabrir(i)} className="rounded-full border border-[var(--border)] px-3 py-1 text-xs">Reabrir</button>
                                            : <button type="button" onClick={() => marcarPaga(i)} className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-medium text-white">Marcar paga</button>}</td>
                                    </tr>))}</tbody>
                                <tfoot><tr><td colSpan={11} className="px-1 pt-3 text-sm font-semibold tabular-nums">Total: {brl2(parcelas.reduce((s, x) => s + num(x.valor), 0))} · pago: {brl2(parcelas.filter((x) => x.situacao === "Paga").reduce((s, x) => s + num(x.valor_pago || x.valor), 0))}</td></tr></tfoot>
                            </table>}
                        </div>)}
                    {aba === "obs" && <textarea className={`${CAMPO} min-h-[200px]`} placeholder="Digite aqui as observações da conta" value={p.observacoes} onChange={(e) => set("observacoes", e.target.value)} />}
                </div>
                <div className="mt-4 flex items-center justify-between">
                    {id ? <button type="button" onClick={excluir} disabled={temPaga} title={temPaga ? "Há parcela paga" : ""} className="inline-flex items-center gap-1.5 rounded-full border border-red-500/50 px-4 py-2 text-sm text-red-500 disabled:opacity-40"><Trash2 className="h-4 w-4" />Excluir plano</button> : <span />}
                    <div className="flex gap-2"><button type="button" onClick={onClose} className="rounded-full border border-[var(--border)] px-5 py-2 text-sm">Sair</button>
                        <button type="button" onClick={salvar} disabled={salvando} className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2 text-sm font-medium text-white disabled:opacity-60">{salvando && <Loader2 className="h-4 w-4 animate-spin" />}Salvar</button></div>
                </div>
            </>)}
        </Modal>
    )
}

// ---------------------------------------------------------------- cadastros de apoio
function Cadastros({ onClose }: { onClose: () => void }) {
    const qc = useQueryClient()
    const { data } = useCadastros()
    const [aba, setAba] = useState<"cat" | "conta" | "forn">("cat")
    const [nome, setNome] = useState(""); const [grupo, setGrupo] = useState(""); const [tipo, setTipo] = useState<"despesa" | "receita">("despesa"); const [emp, setEmp] = useState<Empresa>("faculdade")
    const grupos = useMemo(() => [...new Set((data?.categorias ?? []).map((c) => c.grupo))], [data])
    async function add() {
        if (!nome.trim()) return
        await supabase.auth.getSession()
        const r = aba === "cat" ? await supabase.from("fin_categorias").insert({ nome: nome.trim(), grupo: grupo || (tipo === "receita" ? "Outras receitas" : "Outras despesas"), tipo })
            : aba === "conta" ? await supabase.from("fin_contas_bancarias").insert({ nome: nome.trim(), empresa: emp })
            : await supabase.from("fin_fornecedores").insert({ nome: nome.trim() })
        if (r.error) { toast.error(r.error.message.includes("duplicate") ? "Já existe." : "Não foi possível salvar."); return }
        setNome(""); qc.invalidateQueries({ queryKey: ["fin-cadastros"] })
    }
    async function alternar(tab: string, id: number, ativo: boolean) {
        await supabase.auth.getSession()
        await supabase.from(tab).update({ ativo: !ativo }).eq("id", id)
        qc.invalidateQueries({ queryKey: ["fin-cadastros"] })
    }
    const itens = aba === "cat" ? data?.categorias.map((c) => ({ id: c.id, t: c.nome, s: `${c.tipo === "receita" ? "Receita" : "Despesa"} · ${c.grupo}`, ativo: c.ativo, tab: "fin_categorias" }))
        : aba === "conta" ? data?.contas.map((c) => ({ id: c.id, t: c.nome, s: NOME[c.empresa], ativo: c.ativo, tab: "fin_contas_bancarias" }))
        : data?.fornecedores.map((c) => ({ id: c.id, t: c.nome, s: "", ativo: c.ativo, tab: "fin_fornecedores" }))
    return (
        <Modal titulo="Cadastros do Contas a Pagar" onClose={onClose} largura="max-w-2xl">
            <div className="mb-3 flex gap-2">{([["cat", "Categorias"], ["conta", "Contas bancárias"], ["forn", "Fornecedores"]] as const).map(([k, t]) => <button key={k} type="button" onClick={() => setAba(k)} className={`rounded-full px-3 py-1 text-sm ${aba === k ? "bg-primary text-white" : "bg-[var(--bg-input)]"}`}>{t}</button>)}</div>
            <div className="flex flex-wrap gap-2">
                <Inp placeholder={aba === "cat" ? "Digite o nome da categoria" : aba === "conta" ? "Digite o nome da conta" : "Digite o nome do fornecedor"} value={nome} onChange={(e) => setNome(e.target.value)} className={`${CAMPO} !w-64`} />
                {aba === "cat" && <select className={`${CAMPO} !w-auto`} value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}><option value="despesa">Despesa</option><option value="receita">Receita</option></select>}
                {aba === "cat" && <Inp list="dl-grupos" placeholder="Grupo da DRE" value={grupo} onChange={(e) => setGrupo(e.target.value)} className={`${CAMPO} !w-56`} />}
                <datalist id="dl-grupos">{grupos.map((g) => <option key={g} value={g} />)}</datalist>
                {aba === "conta" && <select className={`${CAMPO} !w-auto`} value={emp} onChange={(e) => setEmp(e.target.value as Empresa)}><option value="faculdade">Faculdade</option><option value="escola">Escola</option></select>}
                <button type="button" onClick={add} className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-white">Adicionar</button>
            </div>
            {aba === "cat" && <p className="mt-2 text-xs text-[var(--text-muted)]">O grupo define em qual linha de despesa a categoria aparece na DRE.</p>}
            <div className="mt-3 max-h-80 overflow-y-auto">{itens?.map((i) => (
                <div key={i.tab + i.id} className="flex items-center justify-between border-b border-[var(--border)]/50 py-1.5 text-sm"><span className={i.ativo ? "" : "text-[var(--text-muted)] line-through"}>{i.t}<span className="ml-2 text-xs text-[var(--text-muted)]">{i.s}</span></span>
                    <button type="button" onClick={() => alternar(i.tab, i.id, i.ativo)} className="text-xs text-primary">{i.ativo ? "Desativar" : "Ativar"}</button></div>))}</div>
        </Modal>
    )
}
