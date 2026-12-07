import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useTheme } from "@/lib/theme";
import { getStatusColors } from "@/components/charts/colors";
import { ORDEM_TURMAS } from "@/lib/lista-espera-options";
import type { ListaEsperaStatsTurma } from "@/types/database";

interface AtivosInativosPorTurmaChartProps {
    data: ListaEsperaStatsTurma[];
    ordenacao?: OrdemAtivosInativos;
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
    if (!active || !payload?.length) return null;
    return (
        <div className="rounded-md border border-border bg-[var(--bg-card)] px-3 py-2 text-xs shadow-[var(--card-shadow)]">
            <p className="mb-1 font-medium text-[var(--text-main)]">{label}</p>
            {payload.map((p) => (
                <p key={p.name} style={{ color: p.color }}>
                    {p.name}: {p.value}
                </p>
            ))}
        </div>
    );
}

function ordemTurma(serie: string | null): number {
    const i = ORDEM_TURMAS.indexOf(serie as (typeof ORDEM_TURMAS)[number]);
    return i === -1 ? ORDEM_TURMAS.length : i;
}

export type OrdemAtivosInativos = "sequencia" | "ativos" | "inativos";

export function AtivosInativosPorTurmaChart({ data, ordenacao = "sequencia" }: AtivosInativosPorTurmaChartProps) {
    const { theme } = useTheme();
    const colors = getStatusColors(theme);
    // `count(*)` no Postgres é bigint, e o PostgREST serializa bigint como string
    // no JSON — normaliza pra número aqui pra não depender só do cast na view.
    const sorted = data
        .map((r) => ({ ...r, ativos: Number(r.ativos ?? 0), inativos: Number(r.inativos ?? 0) }))
        .sort((a, b) => {
            if (ordenacao === "ativos") return b.ativos - a.ativos;
            if (ordenacao === "inativos") return b.inativos - a.inativos;
            // Sequência escolar (Infantil II → 3º Ano Médio). Turmas fora da lista vão pro fim.
            return ordemTurma(a.serie) - ordemTurma(b.serie);
        });

    return (
        <ResponsiveContainer width="100%" height={340}>
            <BarChart data={sorted} margin={{ top: 8, right: 8, left: 0, bottom: 48 }} barCategoryGap={6}>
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
                <Bar dataKey="ativos" name="Ativos" stackId="turma" fill={colors.ativos} radius={[0, 0, 0, 0]} stroke="var(--bg-card)" strokeWidth={2} />
                <Bar dataKey="inativos" name="Inativos" stackId="turma" fill={colors.inativos} radius={[4, 4, 0, 0]} stroke="var(--bg-card)" strokeWidth={2} />
            </BarChart>
        </ResponsiveContainer>
    );
}
