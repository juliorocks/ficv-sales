import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useTheme } from "@/lib/theme";
import { getStatusColors } from "@/components/charts/colors";
import type { ListaEsperaStatsTurma } from "@/types/database";

interface RankingTurmasChartProps {
    data: ListaEsperaStatsTurma[];
    /** Altura fixa opcional — por padrão escala com o nº de turmas. Útil pra
     * bater com a altura de um card vizinho no mesmo grid. */
    height?: number;
}

interface TooltipPayloadItem {
    payload: { serie: string; ativos: number; total: number };
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: TooltipPayloadItem[] }) {
    if (!active || !payload?.length) return null;
    const { serie, ativos, total } = payload[0].payload;
    return (
        <div className="rounded-md border border-border bg-[var(--bg-card)] px-3 py-2 text-xs shadow-[var(--card-shadow)]">
            <p className="mb-1 font-medium text-[var(--text-main)]">{serie}</p>
            <p className="text-[var(--text-muted)]">
                <span className="font-medium text-[var(--text-main)]">{ativos}</span> ativos de {total} no total
            </p>
        </div>
    );
}

/** Ranking de turmas por alunos ativos — barras horizontais, mesma cor "Ativos"
 * do gráfico de Ativos/Inativos acima (a entidade é a mesma, a cor se mantém). */
export function RankingTurmasChart({ data, height }: RankingTurmasChartProps) {
    const { theme } = useTheme();
    const colors = getStatusColors(theme);

    const sorted = data
        .map((r) => ({ serie: r.serie ?? "", ativos: Number(r.ativos ?? 0), total: Number(r.total ?? 0) }))
        .sort((a, b) => b.ativos - a.ativos);

    const resolvedHeight = height ?? Math.max(220, sorted.length * 34 + 20);

    return (
        <ResponsiveContainer width="100%" height={resolvedHeight}>
            <BarChart data={sorted} layout="vertical" margin={{ top: 4, right: 36, left: 4, bottom: 4 }} barCategoryGap="22%">
                <XAxis type="number" hide />
                <YAxis
                    type="category"
                    dataKey="serie"
                    width={132}
                    tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--bg-card-hover)" }} />
                <Bar dataKey="ativos" radius={[0, 4, 4, 0]} maxBarSize={20}>
                    {sorted.map((row) => (
                        <Cell key={row.serie} fill={colors.ativos} />
                    ))}
                    <LabelList
                        dataKey="ativos"
                        position="right"
                        style={{ fill: "var(--text-main)", fontSize: 12, fontWeight: 600 }}
                    />
                </Bar>
            </BarChart>
        </ResponsiveContainer>
    );
}
