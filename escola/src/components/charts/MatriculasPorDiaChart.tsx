import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MouseHandlerDataParam } from "recharts/types/synchronisation/types";
import type { MatriculasStatusPorDia } from "@/types/database";
import { useTheme } from "@/lib/theme";
import { getStatusColors } from "@/components/charts/colors";

interface MatriculasPorDiaChartProps {
    data: MatriculasStatusPorDia[];
    onDayClick?: (dia: string) => void;
    selectedDay?: string | null;
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { dataKey?: string; value: number }[]; label?: string }) {
    if (!active || !payload?.length) return null;
    const date = label ? new Date(label + "T12:00:00").toLocaleDateString("pt-BR") : "";
    const efetivadas = payload.find((p) => p.dataKey === "efetivadas")?.value ?? 0;
    const pre = payload.find((p) => p.dataKey === "pre_matriculas")?.value ?? 0;
    const total = payload.find((p) => p.dataKey === "total")?.value ?? efetivadas + pre;
    return (
        <div className="rounded-md border border-border bg-[var(--bg-card)] px-3 py-2 text-xs shadow-[var(--card-shadow)]">
            <p className="mb-1 font-medium text-[var(--text-main)]">{date}</p>
            <p className="text-[var(--text-muted)]">
                <span className="font-medium text-[var(--text-main)]">{total}</span> matrícula(s) no total
            </p>
            <p className="text-[var(--text-muted)]">
                <span className="font-medium text-[var(--text-main)]">{efetivadas}</span> efetivada(s)
            </p>
            <p className="text-[var(--text-muted)]">
                <span className="font-medium text-[var(--text-main)]">{pre}</span> pré-matrícula(s)
            </p>
            <p className="mt-1 text-[10px] text-[var(--text-muted)]">Clique pra ver quem matriculou</p>
        </div>
    );
}

/** Duas séries no mesmo eixo: efetivadas (área) e pré-matrícula (linha tracejada). O total aparece só no tooltip.
 * Clicável: cada ponto abre o drilldown de quem matriculou naquele dia. */
export function MatriculasPorDiaChart({ data, onDayClick, selectedDay }: MatriculasPorDiaChartProps) {
    const { theme } = useTheme();
    const cores = getStatusColors(theme);
    const sorted = [...data]
        .sort((a, b) => a.dia.localeCompare(b.dia))
        .map((r) => ({ ...r, total: Number(r.efetivadas) + Number(r.pre_matriculas) }));

    return (
        <ResponsiveContainer width="100%" height={240}>
            <AreaChart
                data={sorted}
                margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
                onClick={(state: MouseHandlerDataParam) => {
                    if (state?.activeLabel && onDayClick) onDayClick(String(state.activeLabel));
                }}
                className={onDayClick ? "cursor-pointer" : undefined}
            >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                    dataKey="dia"
                    tickFormatter={(d: string) => new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                    tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                />
                <YAxis tick={{ fontSize: 11, fill: "var(--text-muted)" }} axisLine={false} tickLine={false} allowDecimals={false} width={28} />
                <Tooltip content={<ChartTooltip />} />
                <Legend
                    verticalAlign="top"
                    align="right"
                    iconType="plainline"
                    wrapperStyle={{ fontSize: 11, color: "var(--text-muted)", paddingBottom: 4 }}
                    formatter={(value: string) => (value === "efetivadas" ? "Efetivadas" : "Pré-matrícula")}
                />
                <Area
                    type="monotone"
                    dataKey="efetivadas"
                    stroke={cores.ativos}
                    strokeWidth={2}
                    fill={cores.ativos}
                    fillOpacity={0.1}
                    dot={(props: { cx?: number; cy?: number; payload?: MatriculasStatusPorDia }) => {
                        const isSelected = selectedDay && props.payload?.dia === selectedDay;
                        return (
                            <circle
                                key={`dot-${props.payload?.dia}`}
                                cx={props.cx}
                                cy={props.cy}
                                r={isSelected ? 5 : 3}
                                fill={cores.ativos}
                                stroke={isSelected ? "var(--bg-card)" : "none"}
                                strokeWidth={isSelected ? 2 : 0}
                            />
                        );
                    }}
                    activeDot={{ r: 5, fill: cores.ativos }}
                />
                <Area
                    type="monotone"
                    dataKey="pre_matriculas"
                    stroke={cores.inativos}
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    fill="none"
                    dot={{ r: 3, fill: cores.inativos, stroke: "none" }}
                    activeDot={{ r: 5, fill: cores.inativos }}
                />
            </AreaChart>
        </ResponsiveContainer>
    );
}
