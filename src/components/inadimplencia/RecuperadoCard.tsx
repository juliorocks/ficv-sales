import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Download, Search } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { withTimeout } from "@/utils/withTimeout"

type Pago = {
    aluno_id: number; nome: string | null; turma: string | null; curso: string | null; vigente: boolean
    vencimento: string; pagamento: string; valor: number; pago: number; forma: string | null; categoria: string | null; regua: boolean
}
type Linha = Pago & { atraso: number }

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })
const dataBr = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("pt-BR")
const pct1 = (v: number) => `${v.toFixed(1).replace(".", ",")}%`
const dias = (a: string, b: string) => Math.round((new Date(b + "T12:00:00").getTime() - new Date(a + "T12:00:00").getTime()) / 86400000)
const FAIXAS: [string, string, (d: number) => boolean][] = [
    ["f1", "1 a 30 dias", (d) => d <= 30],
    ["f2", "31 a 60 dias", (d) => d > 30 && d <= 60],
    ["f3", "61 a 90 dias", (d) => d > 60 && d <= 90],
    ["f4", "Mais de 90 dias", (d) => d > 90],
]
type Visao = "faixa" | "mes" | "turma" | "forma" | "pagamentos"
const VISOES: [Visao, string][] = [["faixa", "Por atraso no pagamento"], ["mes", "Mês do pagamento"], ["turma", "Por turma"], ["forma", "Forma de cobrança"], ["pagamentos", "Pagamentos"]]

function agrupa(linhas: Linha[], chave: (l: Linha) => string) {
    const m = new Map<string, { nome: string; n: number; alunos: Set<number>; valor: number; pago: number }>()
    for (const l of linhas) {
        const k = chave(l)
        const x = m.get(k) ?? { nome: k, n: 0, alunos: new Set<number>(), valor: 0, pago: 0 }
        x.n++; x.alunos.add(l.aluno_id); x.valor += l.valor; x.pago += l.pago
        m.set(k, x)
    }
    return [...m.values()].map((x) => ({ ...x, alunos: x.alunos.size }))
}

function Barras({ itens, rotulo }: { itens: { nome: string; n: number; alunos: number; pago: number }[]; rotulo?: string }) {
    const max = Math.max(...itens.map((i) => i.pago), 1)
    return (
        <div className="space-y-2">
            {itens.map((i) => (
                <div key={i.nome} className="grid grid-cols-[minmax(0,12rem)_1fr_auto] items-center gap-3 text-sm">
                    <span className="truncate text-[var(--text-main)]" title={i.nome}>{i.nome}</span>
                    <div className="h-4 rounded bg-[var(--bg-card-hover)]"><div className="h-4 rounded bg-emerald-500" style={{ width: `${(i.pago / max) * 100}%` }} /></div>
                    <span className="whitespace-nowrap text-xs text-[var(--text-muted)]"><b className="text-[var(--text-main)]">{brl(i.pago)}</b> · {i.n.toLocaleString("pt-BR")} parcelas · {i.alunos.toLocaleString("pt-BR")} alunos{rotulo ?? ""}</span>
                </div>
            ))}
        </div>
    )
}

export function RecuperadoCard({ de, ate, todos, emAbertoValor, emAbertoParcelas }: {
    de: string; ate: string; todos: boolean
    // o que ainda está pendente no mesmo recorte (valor de tabela e nº de parcelas), para a taxa de recuperação
    emAbertoValor: number; emAbertoParcelas: number
}) {
    const [aberto, setAberto] = useState(false)
    const [visao, setVisao] = useState<Visao>("faixa")
    const [busca, setBusca] = useState("")
    const [soRegua, setSoRegua] = useState(false)

    const { data } = useQuery({
        queryKey: ["inadimplencia-recuperado"],
        staleTime: 5 * 60_000,
        retry: false,
        queryFn: async () => {
            const { data, error } = await withTimeout(supabase.rpc("inadimplencia_recuperado"), 20000, "A consulta do recuperado")
            if (error) throw new Error(error.message)
            return (data ?? []) as Pago[]
        },
    })

    const linhas = useMemo<Linha[]>(() => (data ?? [])
        .filter((p) => (todos || p.vigente) && (!de || p.vencimento >= de) && (!ate || p.vencimento <= ate))
        .map((p) => ({ ...p, atraso: dias(p.vencimento, p.pagamento) })), [data, todos, de, ate])

    const tot = useMemo(() => ({
        pago: linhas.reduce((s, l) => s + l.pago, 0),
        valor: linhas.reduce((s, l) => s + l.valor, 0),
        alunos: new Set(linhas.map((l) => l.aluno_id)).size,
    }), [linhas])
    const regua = useMemo(() => linhas.filter((l) => l.regua), [linhas])
    const reguaPago = regua.reduce((s, l) => s + l.pago, 0)
    const antigas = linhas.filter((l) => l.atraso > 90)
    const antigasPago = antigas.reduce((s, l) => s + l.pago, 0)
    const taxa = tot.valor + emAbertoValor ? (tot.valor / (tot.valor + emAbertoValor)) * 100 : null

    const faixas = FAIXAS.map(([k, nome, f]) => { const ls = linhas.filter((l) => f(l.atraso)); return { nome, n: ls.length, alunos: new Set(ls.map((l) => l.aluno_id)).size, pago: ls.reduce((s, l) => s + l.pago, 0), valor: ls.reduce((s, l) => s + l.valor, 0), k } })
    const porMes = agrupa(linhas, (l) => l.pagamento.slice(0, 7)).sort((a, b) => a.nome.localeCompare(b.nome)).map((x) => ({ ...x, nome: `${MESES[Number(x.nome.slice(5)) - 1]}/${x.nome.slice(2, 4)}` }))
    const porTurma = agrupa(linhas, (l) => l.turma ?? "Sem turma").sort((a, b) => b.pago - a.pago).slice(0, 25)
    const porForma = agrupa(linhas, (l) => l.forma ?? "Não informada").sort((a, b) => b.pago - a.pago)

    const lista = useMemo(() => {
        const q = busca.trim().toLowerCase()
        return linhas
            .filter((l) => !soRegua || l.regua)
            .filter((l) => !q || (l.nome ?? "").toLowerCase().includes(q) || String(l.aluno_id) === q)
            .sort((a, b) => b.pagamento.localeCompare(a.pagamento))
    }, [linhas, busca, soRegua])

    function exportar() {
        const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`
        const num = (v: number) => v.toFixed(2).replace(".", ",")
        const cab = ["Aluno", "AlunoID", "Turma", "Curso", "Categoria", "Vencimento", "Pagamento", "Dias de atraso", "Valor da parcela", "Valor pago", "Forma de cobrança", "Recebeu cobrança da régua"]
        const ls = lista.map((l) => [l.nome, l.aluno_id, l.turma, l.curso, l.categoria, dataBr(l.vencimento), dataBr(l.pagamento), l.atraso, num(l.valor), num(l.pago), l.forma, l.regua ? "sim" : "não"].map(esc).join(";"))
        const blob = new Blob(["﻿" + [cab.map(esc).join(";"), ...ls].join("\n")], { type: "text/csv;charset=utf-8" })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a"); a.href = url; a.download = `inadimplencia-recuperado-${new Date().toISOString().slice(0, 10)}.csv`; a.click()
        URL.revokeObjectURL(url)
    }

    if (!data) return null

    return (
        <>
            <button type="button" onClick={() => setAberto(true)} className="glass-card block w-full p-5 text-left transition hover:ring-1 hover:ring-emerald-500/50">
                <div className="grid gap-5 md:grid-cols-[1.3fr_1fr_1fr_1fr]">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Já recuperado (pago depois do vencimento)</p>
                        <p className="mt-2 text-4xl font-bold text-emerald-600">{brl(tot.pago)}</p>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">
                            {linhas.length.toLocaleString("pt-BR")} parcelas de {tot.alunos.toLocaleString("pt-BR")} alunos
                            {taxa !== null && <> · <b className="text-[var(--text-main)]">{pct1(taxa)}</b> do valor que ficou em atraso já foi pago ({emAbertoParcelas.toLocaleString("pt-BR")} seguem em aberto)</>}
                        </p>
                    </div>
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Atraso de mais de 90 dias</p>
                        <p className="mt-2 text-2xl font-bold text-[var(--text-main)]">{brl(antigasPago)}</p>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">{antigas.length.toLocaleString("pt-BR")} parcelas (a recuperação mais difícil)</p>
                    </div>
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Depois da cobrança da régua</p>
                        <p className="mt-2 text-2xl font-bold text-[var(--text-main)]">{brl(reguaPago)}</p>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">{regua.length.toLocaleString("pt-BR")} parcelas, pagas depois do aviso (desde 24/11)</p>
                    </div>
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Valor de tabela quitado</p>
                        <p className="mt-2 text-2xl font-bold text-[var(--text-main)]">{brl(tot.valor)}</p>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">o que entrou foi {tot.valor ? pct1((tot.pago / tot.valor) * 100) : "—"} desse valor (o resto é desconto)</p>
                    </div>
                </div>
                <p className="mt-3 text-xs text-primary">Ver detalhes →</p>
            </button>

            <Dialog open={aberto} onOpenChange={setAberto}>
                <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto">
                    <DialogHeader><DialogTitle>Recuperado: parcelas pagas depois do vencimento</DialogTitle></DialogHeader>
                    <p className="text-xs text-[var(--text-muted)]">
                        Parcelas que venceram {de ? dataBr(de) : "no início"} → {ate ? dataBr(ate) : "hoje"} e foram quitadas depois do dia do vencimento. "Valor pago" é o que entrou de fato (com desconto);
                        a cobrança da régua só conta quando o aviso foi enviado depois do vencimento e antes do pagamento, o que mostra que pagou depois do aviso, não que pagou por causa dele.
                    </p>
                    <div className="flex flex-wrap gap-2">
                        {VISOES.map(([k, nome]) => (
                            <button key={k} type="button" onClick={() => setVisao(k)}
                                className={`rounded-full px-3 py-1.5 text-sm ${visao === k ? "bg-primary text-white" : "bg-[var(--bg-card)] text-[var(--text-main)] ring-1 ring-[var(--border)] hover:bg-[var(--bg-card-hover)]"}`}>{nome}</button>
                        ))}
                    </div>

                    {visao === "faixa" && (
                        <div className="space-y-3">
                            <Barras itens={faixas} />
                            <p className="text-xs text-[var(--text-muted)]">Dias entre o vencimento e o pagamento. Pagamento com poucos dias de atraso é, em geral, esquecimento; o de mais de 90 dias é recuperação de dívida antiga.</p>
                        </div>
                    )}
                    {visao === "mes" && <Barras itens={porMes} />}
                    {visao === "turma" && <Barras itens={porTurma} />}
                    {visao === "forma" && <Barras itens={porForma} />}
                    {visao === "pagamentos" && (
                        <div className="space-y-3">
                            <div className="flex flex-wrap items-center gap-3">
                                <div className="relative">
                                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
                                    <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar aluno ou AlunoID" className="w-64 pl-8" />
                                </div>
                                <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--text-main)]">
                                    <input type="checkbox" checked={soRegua} onChange={(e) => setSoRegua(e.target.checked)} /> Só os que pagaram depois da régua
                                </label>
                                <span className="text-xs text-[var(--text-muted)]">{lista.length.toLocaleString("pt-BR")} pagamentos · {brl(lista.reduce((s, l) => s + l.pago, 0))}</span>
                                <button type="button" onClick={exportar} className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-main)] hover:bg-[var(--bg-card-hover)]"><Download className="h-4 w-4" /> CSV</button>
                            </div>
                            <div className="max-h-[50vh] overflow-auto rounded-lg border border-[var(--border)]">
                                <table className="w-full text-sm">
                                    <thead className="sticky top-0 bg-[var(--bg-card)] text-left text-xs text-[var(--text-muted)]">
                                        <tr><th className="p-2">Aluno</th><th className="p-2">Turma</th><th className="p-2">Vencimento</th><th className="p-2">Pagamento</th><th className="p-2 text-right">Atraso</th><th className="p-2 text-right">Parcela</th><th className="p-2 text-right">Pago</th><th className="p-2">Forma</th><th className="p-2">Régua</th></tr>
                                    </thead>
                                    <tbody>
                                        {lista.slice(0, 500).map((l, i) => (
                                            <tr key={`${l.aluno_id}-${l.vencimento}-${i}`} className="border-t border-[var(--border)] text-[var(--text-main)]">
                                                <td className="p-2">{l.nome ?? `Aluno ${l.aluno_id}`}</td>
                                                <td className="max-w-[14rem] truncate p-2 text-xs text-[var(--text-muted)]" title={l.turma ?? ""}>{l.turma ?? "—"}</td>
                                                <td className="whitespace-nowrap p-2">{dataBr(l.vencimento)}</td>
                                                <td className="whitespace-nowrap p-2">{dataBr(l.pagamento)}</td>
                                                <td className="p-2 text-right">{l.atraso} d</td>
                                                <td className="p-2 text-right">{brl(l.valor)}</td>
                                                <td className="p-2 text-right font-medium">{brl(l.pago)}</td>
                                                <td className="p-2 text-xs">{l.forma ?? "—"}</td>
                                                <td className="p-2 text-xs">{l.regua ? "sim" : ""}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            {lista.length > 500 && <p className="text-xs text-[var(--text-muted)]">Mostrando os 500 mais recentes; o CSV leva todos.</p>}
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </>
    )
}
