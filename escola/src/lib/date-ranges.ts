// Presets de período pra filtros de data (calendário, não ano letivo) —
// usado no drilldown de "Matrículas por dia" do dashboard.

export const PERIOD_PRESETS = [
    "Hoje",
    "Ontem",
    "Esta semana",
    "Semana passada",
    "Este mês",
    "Este semestre",
    "Este ano",
    "Personalizado",
] as const;

export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

function toISODate(d: Date): string {
    return d.toISOString().slice(0, 10);
}

function startOfWeek(d: Date): Date {
    // Semana começando na segunda-feira (padrão BR).
    const day = d.getDay(); // 0 = domingo
    const diff = day === 0 ? -6 : 1 - day;
    const out = new Date(d);
    out.setDate(out.getDate() + diff);
    return out;
}

/** Calcula [início, fim] (ISO, inclusive) pra um preset, relativo a `today`. */
export function getPresetRange(preset: PeriodPreset, today = new Date()): { start: string; end: string } {
    const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    switch (preset) {
        case "Hoje":
            return { start: toISODate(base), end: toISODate(base) };
        case "Ontem": {
            const d = new Date(base);
            d.setDate(d.getDate() - 1);
            return { start: toISODate(d), end: toISODate(d) };
        }
        case "Esta semana": {
            const start = startOfWeek(base);
            const end = new Date(start);
            end.setDate(end.getDate() + 6);
            return { start: toISODate(start), end: toISODate(end) };
        }
        case "Semana passada": {
            const start = startOfWeek(base);
            start.setDate(start.getDate() - 7);
            const end = new Date(start);
            end.setDate(end.getDate() + 6);
            return { start: toISODate(start), end: toISODate(end) };
        }
        case "Este mês": {
            const start = new Date(base.getFullYear(), base.getMonth(), 1);
            const end = new Date(base.getFullYear(), base.getMonth() + 1, 0);
            return { start: toISODate(start), end: toISODate(end) };
        }
        case "Este semestre": {
            const firstHalf = base.getMonth() < 6; // jan-jun vs jul-dez
            const start = new Date(base.getFullYear(), firstHalf ? 0 : 6, 1);
            const end = new Date(base.getFullYear(), firstHalf ? 6 : 12, 0);
            return { start: toISODate(start), end: toISODate(end) };
        }
        case "Este ano": {
            const start = new Date(base.getFullYear(), 0, 1);
            const end = new Date(base.getFullYear(), 11, 31);
            return { start: toISODate(start), end: toISODate(end) };
        }
        case "Personalizado":
            return { start: toISODate(base), end: toISODate(base) };
    }
}
