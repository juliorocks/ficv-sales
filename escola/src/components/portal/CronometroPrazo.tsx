import { Timer } from "lucide-react";
import { useAgora } from "@/hooks/useAgora";
import { formatarContagem, formatarDataHora } from "@/lib/agenda";

interface CronometroPrazoProps {
    /** Momento em que o link começou a valer. */
    inicioEm: string;
    /** Momento em que o link expira. */
    expiraEm: string;
    /** Texto ao lado do cronômetro. */
    titulo?: string;
    className?: string;
}

/**
 * Cor da fração de tempo que sobra: verde (muito tempo) → amarelo → vermelho (perto de expirar).
 * Matiz de 140 (verde) a 0 (vermelho), interpolado de forma contínua.
 */
export function corDoPrazo(fracaoRestante: number) {
    const f = Math.min(1, Math.max(0, fracaoRestante));
    const matiz = Math.round(140 * f);
    return `hsl(${matiz} 72% 42%)`;
}

/** Cronômetro do prazo com barra que encolhe e fica vermelha conforme o tempo acaba. */
export function CronometroPrazo({ inicioEm, expiraEm, titulo = "Tempo para escolher", className }: CronometroPrazoProps) {
    const agora = useAgora();
    const fim = new Date(expiraEm).getTime();
    const inicio = new Date(inicioEm).getTime();
    const total = Math.max(1, fim - inicio);
    const restante = Math.max(0, fim - agora);
    const fracao = restante / total;
    const cor = corDoPrazo(fracao);

    return (
        <div className={className}>
            <div className="flex items-end justify-between gap-4">
                <div className="flex items-center gap-3">
                    <Timer className="h-6 w-6" style={{ color: cor }} />
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{titulo}</p>
                        <p
                            className="font-mono text-4xl font-semibold tabular-nums leading-none transition-colors"
                            style={{ color: cor }}
                        >
                            {formatarContagem(restante)}
                        </p>
                    </div>
                </div>
                <p className="text-right text-xs text-[var(--text-muted)]">
                    Expira em
                    <br />
                    {formatarDataHora(expiraEm)}
                </p>
            </div>
            <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[var(--bg-card-hover)]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fracao * 100)}>
                <div
                    className="h-full rounded-full transition-[width,background-color] duration-1000 ease-linear"
                    style={{ width: `${fracao * 100}%`, backgroundColor: cor }}
                />
            </div>
        </div>
    );
}
