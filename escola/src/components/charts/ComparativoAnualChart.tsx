import { useMemo } from "react";
import { Legend, Line, LineChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useTheme } from "@/lib/theme";
import { getYearColor } from "@/components/charts/colors";
import type { MatriculaDiaSequencial } from "@/types/database";

interface ComparativoAnualChartProps {
    data: MatriculaDiaSequencial[];
}

interface TooltipPayloadItem {
    dataKey: string;
    value: number;
    color: string;
    payload: Record<string, number>;
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: TooltipPayloadItem[]; label?: number }) {
    if (!active || !payload?.length) return null;
    return (
        <div className="rounded-md border border-border bg-[var(--bg-card)] px-3 py-2 text-xs shadow-[var(--card-shadow)]">
            <p className="mb-1 font-medium text-[var(--text-main)]">Dia útil {label}</p>
            {payload
                .filter((p) => p.value != null)
                .map((p) => {
                    const ano = p.dataKey.replace("total_", "");
                    const novatos = p.payload[`novatos_${ano}`];
                    return (
                        <p key={p.dataKey} style={{ color: p.color }}>
                            {ano}: <span className="font-medium">{p.value}</span> matrícula(s)
                            {novatos != null && <span className="text-[var(--text-muted)]"> ({novatos} novato(s))</span>}
                        </p>
                    );
                })}
        </div>
    );
}

/** Compara o ritmo de matrículas de anos letivos diferentes, alinhados pelo
 * "dia útil desde a abertura" de cada campanha (não pela data de calendário,
 * que nunca bate entre anos). */
export function ComparativoAnualChart({ data }: ComparativoAnualChartProps) {
    const { theme } = useTheme();

    const anos = useMemo(() => [...new Set(data.map((d) => d.ano_letivo))].sort((a, b) => a - b), [data]);

    const pivoted = useMemo(() => {
        const byDia = new Map<number, Record<string, number>>();
        for (const row of data) {
            const entry = byDia.get(row.dia_sequencial) ?? { dia_sequencial: row.dia_sequencial };
            entry[`total_${row.ano_letivo}`] = row.total;
            entry[`novatos_${row.ano_letivo}`] = row.novatos;
            byDia.set(row.dia_sequencial, entry);
        }
        return [...byDia.values()].sort((a, b) => a.dia_sequencial - b.dia_sequencial);
    }, [data]);

    return (
        <ResponsiveContainer width="100%" height={300}>
            <LineChart data={pivoted} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                    dataKey="dia_sequencial"
                    tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                    label={{ value: "Dia útil desde a abertura", position: "insideBottom", offset: -4, fontSize: 11, fill: "var(--text-muted)" }}
                />
                <YAxis tick={{ fontSize: 11, fill: "var(--text-muted)" }} axisLine={false} tickLine={false} allowDecimals={false} width={28} />
                <Tooltip content={<ChartTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12, color: "var(--text-muted)" }} />
                {anos.map((ano, i) => (
                    <Line
                        key={ano}
                        type="monotone"
                        dataKey={`total_${ano}`}
                        name={String(ano)}
                        stroke={getYearColor(i, theme)}
                        strokeWidth={2}
                        dot={{ r: 3, fill: getYearColor(i, theme), strokeWidth: 0 }}
                        connectNulls
                    />
                ))}
            </LineChart>
        </ResponsiveContainer>
    );
}
