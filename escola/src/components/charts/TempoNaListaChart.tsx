import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TEMPO_NA_LISTA_BUCKETS, TEMPO_NA_LISTA_RAMP } from "@/components/charts/colors";

export interface TempoNaListaRow {
    serie: string;
    bucket: string;
    total: number;
}

interface TempoNaListaChartProps {
    data: TempoNaListaRow[];
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
    if (!active || !payload?.length) return null;
    return (
        <div className="rounded-md border border-border bg-[var(--bg-card)] px-3 py-2 text-xs shadow-[var(--card-shadow)]">
            <p className="mb-1 font-medium text-[var(--text-main)]">{label}</p>
            {payload.filter((p) => p.value > 0).map((p) => (
                <p key={p.name} style={{ color: p.color }}>
                    {p.name}: {p.value}
                </p>
            ))}
        </div>
    );
}

/** Pivotа `get_lista_espera_tempo_na_lista` (serie, bucket, total) numa linha por turma. */
export function TempoNaListaChart({ data }: TempoNaListaChartProps) {
    const series = [...new Set(data.map((d) => d.serie))];
    const pivoted = series
        .map((serie) => {
            const row: Record<string, string | number> = { serie };
            for (const bucket of TEMPO_NA_LISTA_BUCKETS) {
                row[bucket] = data.find((d) => d.serie === serie && d.bucket === bucket)?.total ?? 0;
            }
            return row;
        })
        .sort((rowA, rowB) => {
            const totalA = TEMPO_NA_LISTA_BUCKETS.reduce((sum, bucket) => sum + (rowA[bucket] as number), 0);
            const totalB = TEMPO_NA_LISTA_BUCKETS.reduce((sum, bucket) => sum + (rowB[bucket] as number), 0);
            return totalB - totalA;
        });

    return (
        <ResponsiveContainer width="100%" height={340}>
            <BarChart data={pivoted} margin={{ top: 8, right: 8, left: 0, bottom: 48 }} barCategoryGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                    dataKey="serie"
                    tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                    angle={-40}
                    textAnchor="end"
                    interval={0}
                    height={70}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                />
                <YAxis tick={{ fontSize: 11, fill: "var(--text-muted)" }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--bg-card-hover)" }} />
                <Legend wrapperStyle={{ fontSize: 12, color: "var(--text-muted)" }} />
                {TEMPO_NA_LISTA_BUCKETS.map((bucket, i) => (
                    <Bar
                        key={bucket}
                        dataKey={bucket}
                        name={bucket}
                        stackId="tempo"
                        fill={TEMPO_NA_LISTA_RAMP[i]}
                        stroke="var(--bg-card)"
                        strokeWidth={2}
                        radius={i === TEMPO_NA_LISTA_BUCKETS.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                    />
                ))}
            </BarChart>
        </ResponsiveContainer>
    );
}
