// Cores dos gráficos no padrão da escola: azul-marinho e o amarelo do logo.
// No modo escuro o azul-marinho fica mais claro para continuar legível.
const NAVY = { light: "#2d4f8a", dark: "#8fb0e6" } as const;
const GOLD = "#f5b031";

export interface StatusColors {
    ativos: string;
    inativos: string;
}

/** Ativos/Inativos — par categórico validado (slots 1/2 da paleta de referência, ΔE CVD 9.1+). */
export function getStatusColors(theme: "light" | "dark"): StatusColors {
    return theme === "dark"
        ? { ativos: NAVY.dark, inativos: GOLD }
        : { ativos: NAVY.light, inativos: GOLD };
}

/**
 * "Tempo na lista" — ramp ordinal de um hue só (azul), do mais recente ao mais
 * antigo. Recortada em [step 250, step 600] pra continuar legível tanto no
 * fundo claro quanto no escuro (regra da skill pra ramp ordinal perto da borda).
 */
export const TEMPO_NA_LISTA_RAMP = ["#c9d6ee", "#9bb3dc", "#6a8cc6", "#4a6fb0", "#2d4f8a"] as const;

export const TEMPO_NA_LISTA_BUCKETS = ["Até 30 dias", "31-90 dias", "91-180 dias", "181-365 dias", "Mais de 365 dias"] as const;

/**
 * Paleta categórica pra séries por ano letivo (comparativo de matrículas) —
 * slots 1-4 da paleta de referência (blue/orange/aqua/yellow), ordem fixa,
 * validada pra lines/bars no gate adjacente (não precisa do cap de 3 do
 * all-pairs, que é só pra scatter/bubble/small-multiples).
 */
const YEAR_COLORS = {
    light: [NAVY.light, GOLD, "#5a74a6", "#8a6d1f"],
    dark: [NAVY.dark, GOLD, "#9db3d9", "#c9a24a"],
} as const;

export function getYearColor(index: number, theme: "light" | "dark"): string {
    const palette = YEAR_COLORS[theme];
    return palette[index % palette.length];
}
