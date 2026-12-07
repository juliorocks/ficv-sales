import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const VAZIO = "__vazio__";

export type Tom = "success" | "warning" | "destructive" | "neutral";

const TOM_CLASSES: Record<Tom, string> = {
    success: "border-[#86efac] bg-[#DCFCE7] text-[#166534] font-medium",
    warning: "border-[#fcd34d] bg-[#FEF3C7] text-[#92400E] font-medium",
    destructive: "border-[#fca5a5] bg-[#FEE2E2] text-[#991b1b] font-medium",
    neutral: "",
};

interface InlineSelectProps<T extends string> {
    value: T | null;
    options: readonly T[];
    onChange: (value: T | null) => void;
    /** Quando informado, aparece como opção "sem valor" (grava null). Ex.: "Em aberto". */
    emptyLabel?: string;
    className?: string;
    /** Cor do valor escolhido (verde, amarelo, vermelho). */
    tom?: (value: T | null) => Tom;
}

/**
 * Dropdown para editar um campo direto na tabela. Usado em todo campo de
 * opções fixas (Status, Contato, Resultado...) para o mecanismo ficar igual.
 */
export function InlineSelect<T extends string>({ value, options, onChange, emptyLabel, className, tom }: InlineSelectProps<T>) {
    const tone = tom ? TOM_CLASSES[tom(value)] : "";
    return (
        <Select
            value={value ?? (emptyLabel ? VAZIO : undefined)}
            onValueChange={(v) => onChange(v === VAZIO ? null : (v as T))}
        >
            <SelectTrigger className={cn("h-8 text-xs", tone, className)}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {emptyLabel && <SelectItem value={VAZIO}>{emptyLabel}</SelectItem>}
                {options.map((o) => (
                    <SelectItem key={o} value={o}>
                        {o}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}
