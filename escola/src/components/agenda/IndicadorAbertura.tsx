import { Lock, LockOpen } from "lucide-react";
import { cn } from "@/lib/utils";

export type EstadoAbertura = "aberto" | "fechado" | "parcial";

export const ESTILO: Record<EstadoAbertura, { label: string; cor: string }> = {
    aberto: { label: "Aberto", cor: "#16a34a" },
    fechado: { label: "Fechado", cor: "#dc2626" },
    parcial: { label: "Parcial", cor: "#d97706" },
};

interface IndicadorAberturaProps {
    estado: EstadoAbertura;
    mostrarTexto?: boolean;
    className?: string;
    /** Quando informado, o ícone vira botão que alterna aberto/fechado. */
    onAlternar?: () => void;
}

/** Ícone verde (aberto), vermelho (fechado) ou amarelo (parcial). Pode ser clicado para alternar. */
export function IndicadorAbertura({ estado, mostrarTexto = false, className, onAlternar }: IndicadorAberturaProps) {
    const { label, cor } = ESTILO[estado];
    const Icone = estado === "fechado" ? Lock : LockOpen;
    const conteudo = (
        <>
            <Icone className="h-4 w-4" aria-hidden />
            {mostrarTexto && label}
            <span className="sr-only">{label}</span>
        </>
    );
    if (onAlternar) {
        return (
            <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onAlternar(); }}
                className={cn("inline-flex items-center gap-1.5 rounded-md px-1 text-xs font-medium hover:bg-[var(--bg-card-hover)]", className)}
                style={{ color: cor }}
                title={`${label} — clique para ${estado === "fechado" ? "abrir" : "fechar"}`}
                aria-label={`${label}. Clique para ${estado === "fechado" ? "abrir" : "fechar"}`}
            >
                {conteudo}
            </button>
        );
    }
    return (
        <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", className)} style={{ color: cor }} title={label}>
            {conteudo}
        </span>
    );
}

/** Estado de um dia a partir de quantos horários estão fechados. */
export function estadoDoDia(total: number, fechados: number): EstadoAbertura {
    if (total > 0 && fechados === total) return "fechado";
    if (fechados === 0) return "aberto";
    return "parcial";
}
