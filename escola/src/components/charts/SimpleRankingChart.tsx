import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useTheme } from "@/lib/theme";
import { getStatusColors } from "@/components/charts/colors";

interface RankingRow {
    label: string;
    total: number;
}

interface SimpleRankingChartProps {
    data: RankingRow[];
    /** Quantas barras mostrar (o resto é descartado, já ordenado por total desc). */
    limit?: number;
    /** Clique na barra (drilldown). Recebe o rótulo da barra. */
    onSelect?: (label: string) => void;
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: { payload: RankingRow }[] }) {
    if (!active || !payload?.length) return null;
    const { label, total } = payload[0].payload;
    return (
        <div className="rounded-md border border-border bg-[var(--bg-card)] px-3 py-2 text-xs shadow-[var(--card-shadow)]">
            <p className="font-medium text-[var(--text-main)]">{label}</p>
            <p className="text-[var(--text-muted)]">
                <span className="font-medium text-[var(--text-main)]">{total}</span> registro(s)
            </p>
        </div>
    );
}

/** Ranking horizontal genérico — mesmo tratamento visual do ranking de turmas
 * (barra curta, ponta arredondada, rótulo direto), reaproveitado pra qualquer
 * dimensão categórica ordenada por magnitude. */
export function SimpleRankingChart({ data, limit = 8, onSelect }: SimpleRankingChartProps) {
    const { theme } = useTheme();
    const colors = getStatusColors(theme);

    const sorted = [...data].sort((a, b) => b.total - a.total).slice(0, limit);
    const height = Math.max(160, sorted.length * 34 + 20);

    if (sorted.length === 0) {
        return (
            <p className="py-8 text-center text-sm text-[var(--text-muted)]">Nenhum registro preenchido ainda.</p>
        );
    }

    return (
        <ResponsiveContainer width="100%" height={height}>
            <BarChart data={sorted} layout="vertical" margin={{ top: 4, right: 36, left: 4, bottom: 4 }} barCategoryGap="22%">
                <XAxis type="number" hide />
                <YAxis
                    type="category"
                    dataKey="label"
                    width={160}
                    tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--bg-card-hover)" }} />
                <Bar
                    dataKey="total"
                    radius={[0, 4, 4, 0]}
                    maxBarSize={20}
                    fill={colors.ativos}
                    className={onSelect ? "cursor-pointer" : undefined}
                    onClick={(item) => {
                        const row = (item as unknown as { payload?: RankingRow }).payload;
                        if (row && onSelect) onSelect(row.label);
                    }}
                >
                    <LabelList dataKey="total" position="right" style={{ fill: "var(--text-main)", fontSize: 12, fontWeight: 600 }} />
                </Bar>
            </BarChart>
        </ResponsiveContainer>
    );
}
