import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";

interface StatTileProps {
    label: string;
    value: string | number;
    icon?: ReactNode;
    tone?: "default" | "success" | "muted";
    className?: string;
    /** Linha de apoio abaixo do valor (ex.: comparativo com o ano anterior). */
    sub?: string;
    /** Quando informado, o card vira clicável (drilldown). */
    onClick?: () => void;
    active?: boolean;
}

const TONE_CLASSES: Record<NonNullable<StatTileProps["tone"]>, string> = {
    default: "text-[var(--text-main)]",
    success: "text-[var(--success-text)]",
    muted: "text-[var(--text-muted)]",
};

/** Stat tile simples — número é a visualização; não vira gráfico. */
export function StatTile({ label, value, icon, tone = "default", className, onClick, active, sub }: StatTileProps) {
    const clicavel = onClick != null;
    return (
        <Card
            className={[
                className,
                clicavel ? "cursor-pointer transition-shadow hover:shadow-md" : "",
                active ? "ring-2 ring-[var(--primary)]" : "",
            ].join(" ")}
            onClick={onClick}
            role={clicavel ? "button" : undefined}
            tabIndex={clicavel ? 0 : undefined}
            aria-pressed={clicavel ? active : undefined}
            onKeyDown={clicavel ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick?.(); } } : undefined}
        >
            <CardContent className="flex items-center gap-4 p-5">
                {icon && (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-card-hover)] text-[var(--primary)]">
                        {icon}
                    </div>
                )}
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{label}</p>
                    <p className={`mt-0.5 text-2xl font-display font-semibold ${TONE_CLASSES[tone]}`}>{value}</p>
                    {sub && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{sub}</p>}
                </div>
            </CardContent>
        </Card>
    );
}
