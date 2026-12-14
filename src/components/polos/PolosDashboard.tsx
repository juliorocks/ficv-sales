import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { AlertCircle, Loader2, Trophy } from "lucide-react"
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { supabase } from "@/lib/supabase"
import { withTimeout } from "@/utils/withTimeout"
import { TT, TICK, COR_GRAFICO } from "@/components/cpa/cpaUi"
import { brl2, dataBr } from "./polosUtil"

interface Rank { id: string; nome: string; codigo: string; cidade: string | null; uf: string | null; ativo: boolean; meta_mensal: number | null; iniciadas: number; assinadas: number; ativas: number; receita: number; comissao: number }
interface Dash {
    kpis: { polos_ativos: number; polos_vendendo: number; iniciadas: number; assinadas: number; ativas: number; receita: number
        a_conferir: { qtd: number; valor: number; mais_antiga: string | null }; aprovada: { qtd: number; valor: number }; paga: { qtd: number; valor: number } }
    ranking: Rank[]; por_curso: { curso: string; ativas: number; receita: number }[]; por_nivel: { nivel: string; ativas: number; receita: number }[]
    por_uf: { uf: string; polos: number; ativas: number; receita: number }[]; mensal: { mes: string; ativas: number; receita: number }[]
    sem_venda: { id: string; nome: string; cidade: string | null; uf: string | null; ultima: string | null }[]
}
const iso = (d: Date) => d.toISOString().slice(0, 10)
const PERIODOS: [string, string][] = [["mes", "Este mês"], ["passado", "Mês passado"], ["90", "90 dias"], ["ano", "Este ano"], ["12", "12 meses"]]
function intervalo(k: string): [string, string, number] {
    const h = new Date(), y = h.getFullYear(), m = h.getMonth()
    if (k === "mes") return [iso(new Date(y, m, 1, 12)), iso(h), 1]
    if (k === "passado") return [iso(new Date(y, m - 1, 1, 12)), iso(new Date(y, m, 0, 12)), 1]
    if (k === "90") return [iso(new Date(Date.now() - 90 * 864e5)), iso(h), 3]
    if (k === "ano") return [`${y}-01-01`, iso(h), m + 1]
    return [iso(new Date(y, m - 11, 1, 12)), iso(h), 12]
}
const NIVEL: Record<string, string> = { graduacao: "Graduação", pos: "Pós-graduação", livre: "Curso livre", outro: "Outro" }
const mesLabel = (m: string) => { const [a, n] = m.split("-"); return `${["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][+n - 1]}/${a.slice(2)}` }
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—")

function Kpi({ rotulo, valor, sub, onClick, destaque }: { rotulo: string; valor: string; sub?: string; onClick?: () => void; destaque?: boolean }) {
    const C = onClick ? "button" : "div"
    return (
        <C type={onClick ? "button" : undefined} onClick={onClick} className={`glass-card p-4 text-left ${onClick ? "hover:ring-2 hover:ring-primary/30" : ""} ${destaque ? "ring-2 ring-amber-400/60" : ""}`}>
            <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">{rotulo}</p>
            <p className="mt-1 text-2xl font-semibold text-[var(--text-main)]">{valor}</p>
            {sub && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{sub}</p>}
        </C>
    )
}
function Barras({ itens, vazio }: { itens: { nome: string; n: number; sub?: string }[]; vazio: string }) {
    const max = Math.max(1, ...itens.map((i) => i.n))
    if (!itens.length) return <p className="py-6 text-center text-sm text-[var(--text-muted)]">{vazio}</p>
    return (
        <ul className="space-y-2">
            {itens.map((i) => (
                <li key={i.nome}>
                    <div className="flex justify-between gap-2 text-sm"><span className="truncate text-[var(--text-main)]">{i.nome}</span><span className="shrink-0 text-[var(--text-muted)]">{i.sub ?? i.n}</span></div>
                    <div className="mt-1 h-2 rounded-full bg-[var(--bg-card-hover)]"><div className="h-2 rounded-full bg-primary" style={{ width: `${(i.n / max) * 100}%` }} /></div>
                </li>
            ))}
        </ul>
    )
}

export function PolosDashboard({ irParaComissoes, irParaPolos }: { irParaComissoes: () => void; irParaPolos: () => void }) {
    const [per, setPer] = useState("mes")
    const [de, ate, meses] = useMemo(() => intervalo(per), [per])
    const { data, error, isLoading } = useQuery({
        queryKey: ["polos-dashboard", de, ate],
        queryFn: async () => {
            const { data, error } = await withTimeout(supabase.rpc("polos_dashboard", { p_inicio: de, p_fim: ate }), 30000, "O painel dos polos")
            if (error) throw error
            return data as Dash
        },
    })
    if (error) return <div className="glass-card flex items-center gap-2 p-6 text-sm"><AlertCircle className="h-4 w-4 text-red-500" /> {(error as Error).message}</div>
    if (isLoading || !data) return <div className="glass-card flex items-center gap-2 p-6 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>
    const k = data.kpis
    const semPolos = k.polos_ativos === 0
    return (
        <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
                {PERIODOS.map(([id, nome]) => (
                    <button key={id} type="button" onClick={() => setPer(id)}
                        className={`rounded-full px-3 py-1.5 text-sm ${per === id ? "bg-primary text-white" : "bg-[var(--bg-card)] text-[var(--text-main)] ring-1 ring-[var(--border)] hover:bg-[var(--bg-card-hover)]"}`}>{nome}</button>
                ))}
            </div>
            {semPolos && (
                <div className="glass-card p-6 text-sm text-[var(--text-muted)]">
                    Ainda não há polos cadastrados. <button type="button" onClick={irParaPolos} className="font-semibold text-primary underline">Cadastre o primeiro polo</button> para gerar o link de matrícula dele.
                </div>
            )}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Kpi rotulo="Matrículas dos polos" valor={String(k.ativas)} sub={`${k.polos_vendendo} de ${k.polos_ativos} polos venderam`} />
                <Kpi rotulo="Receita contratada" valor={brl2(k.receita)} sub={k.ativas ? `ticket médio ${brl2(k.receita / k.ativas)}` : undefined} />
                <Kpi rotulo="Conversão" valor={pct(k.ativas, k.iniciadas)} sub={`${k.iniciadas} iniciadas · ${k.assinadas} assinaram · ${k.ativas} pagaram`} />
                <Kpi rotulo="Comissão paga no período" valor={brl2(k.paga.valor)} sub={`${k.paga.qtd} comissão(ões)`} />
                <Kpi destaque={k.a_conferir.qtd > 0} onClick={irParaComissoes} rotulo="A conferir" valor={brl2(k.a_conferir.valor)}
                    sub={k.a_conferir.qtd ? `${k.a_conferir.qtd} comissão(ões)${k.a_conferir.mais_antiga ? ` · a mais antiga de ${dataBr(k.a_conferir.mais_antiga)}` : ""}` : "nada esperando"} />
                <Kpi onClick={irParaComissoes} rotulo="Aprovadas, a pagar" valor={brl2(k.aprovada.valor)} sub={`${k.aprovada.qtd} no Contas a pagar`} />
                <Kpi rotulo="Polos ativos" valor={String(k.polos_ativos)} sub={`${data.sem_venda.length} sem venda há 60 dias`} />
                <Kpi rotulo="Nível mais vendido" valor={data.por_nivel[0] ? NIVEL[data.por_nivel[0].nivel] ?? data.por_nivel[0].nivel : "—"} sub={data.por_nivel[0] ? `${data.por_nivel[0].ativas} matrícula(s)` : undefined} />
            </div>

            <div className="glass-card p-5">
                <div className="mb-3 flex items-center gap-2"><Trophy className="h-4 w-4 text-amber-500" /><h3 className="text-sm font-semibold text-[var(--text-main)]">Ranking dos polos</h3></div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                            <th className="py-2 pr-2">#</th><th className="pr-2">Polo</th><th className="pr-2 text-right">Iniciadas</th><th className="pr-2 text-right">Assinaram</th><th className="pr-2 text-right">Matrículas</th>
                            <th className="pr-2 text-right">Conversão</th><th className="pr-2 text-right">Receita</th><th className="pr-2 text-right">Comissão</th><th>Meta</th></tr></thead>
                        <tbody>
                            {data.ranking.map((r, i) => {
                                const meta = r.meta_mensal ? r.meta_mensal * meses : null
                                return (
                                    <tr key={r.id} className="border-t border-[var(--border)]">
                                        <td className="py-2 pr-2 text-[var(--text-muted)]">{i + 1}</td>
                                        <td className="pr-2"><span className="font-medium text-[var(--text-main)]">{r.nome}</span>{!r.ativo && <span className="ml-1 text-[10px] text-[var(--text-muted)]">(inativo)</span>}<div className="text-xs text-[var(--text-muted)]">{[r.cidade, r.uf].filter(Boolean).join(" / ")}</div></td>
                                        <td className="pr-2 text-right">{r.iniciadas}</td><td className="pr-2 text-right">{r.assinadas}</td><td className="pr-2 text-right font-semibold">{r.ativas}</td>
                                        <td className="pr-2 text-right">{pct(r.ativas, r.iniciadas)}</td><td className="pr-2 text-right">{brl2(r.receita)}</td><td className="pr-2 text-right">{brl2(r.comissao)}</td>
                                        <td className="min-w-[110px]">{meta ? (<><div className="h-2 rounded-full bg-[var(--bg-card-hover)]"><div className={`h-2 rounded-full ${r.ativas >= meta ? "bg-emerald-500" : "bg-primary"}`} style={{ width: `${Math.min(100, (r.ativas / meta) * 100)}%` }} /></div><div className="text-[10px] text-[var(--text-muted)]">{r.ativas}/{meta}</div></>) : <span className="text-xs text-[var(--text-muted)]">sem meta</span>}</td>
                                    </tr>
                                )
                            })}
                            {!data.ranking.length && <tr><td colSpan={9} className="py-6 text-center text-[var(--text-muted)]">Sem polos para mostrar.</td></tr>}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                <div className="glass-card p-5">
                    <h3 className="mb-3 text-sm font-semibold text-[var(--text-main)]">Matrículas por mês</h3>
                    {data.mensal.length ? (
                        <div className="h-56"><ResponsiveContainer><BarChart data={data.mensal.map((m) => ({ ...m, nome: mesLabel(m.mes) }))}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" /><XAxis dataKey="nome" tick={TICK} /><YAxis allowDecimals={false} tick={TICK} width={30} />
                            <Tooltip {...TT} formatter={(v, n) => (n === "receita" ? brl2(Number(v)) : v)} /><Bar dataKey="ativas" name="Matrículas" fill={COR_GRAFICO} radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>
                    ) : <p className="py-10 text-center text-sm text-[var(--text-muted)]">Sem matrículas no período.</p>}
                </div>
                <div className="glass-card p-5">
                    <h3 className="mb-3 text-sm font-semibold text-[var(--text-main)]">Matrículas por curso</h3>
                    <Barras vazio="Sem matrículas no período." itens={data.por_curso.slice(0, 8).map((c) => ({ nome: c.curso, n: c.ativas, sub: `${c.ativas} · ${brl2(c.receita)}` }))} />
                </div>
                <div className="glass-card p-5">
                    <h3 className="mb-3 text-sm font-semibold text-[var(--text-main)]">Por estado</h3>
                    <Barras vazio="Sem polos cadastrados." itens={data.por_uf.map((u) => ({ nome: `${u.uf} · ${u.polos} polo(s)`, n: u.ativas, sub: `${u.ativas} matrícula(s)` }))} />
                </div>
                <div className="glass-card p-5">
                    <h3 className="mb-1 text-sm font-semibold text-[var(--text-main)]">Polos para reativar</h3>
                    <p className="mb-3 text-xs text-[var(--text-muted)]">Ativos, mas sem matrícula nos últimos 60 dias.</p>
                    {data.sem_venda.length ? (
                        <ul className="space-y-1.5 text-sm">{data.sem_venda.slice(0, 12).map((p) => (
                            <li key={p.id} className="flex justify-between gap-2"><span className="truncate text-[var(--text-main)]">{p.nome}<span className="text-[var(--text-muted)]"> · {[p.cidade, p.uf].filter(Boolean).join("/")}</span></span><span className="shrink-0 text-xs text-[var(--text-muted)]">{p.ultima ? `última ${dataBr(p.ultima)}` : "nunca vendeu"}</span></li>
                        ))}</ul>
                    ) : <p className="py-6 text-center text-sm text-[var(--text-muted)]">Todos os polos ativos venderam recentemente.</p>}
                </div>
            </div>
        </div>
    )
}
