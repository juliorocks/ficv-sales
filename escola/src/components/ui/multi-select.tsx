import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

interface MultiSelectProps {
    /** Texto do filtro quando nada está marcado (ex.: "Turno"). */
    label: string;
    options: readonly string[];
    value: string[];
    onChange: (value: string[]) => void;
    className?: string;
}

/** Filtro com várias opções marcadas ao mesmo tempo. O menu fica aberto enquanto se marca. */
export function MultiSelect({ label, options, value, onChange, className }: MultiSelectProps) {
    const texto = value.length === 0 ? label : value.length === 1 ? value[0] : `${label} (${value.length})`;

    function alternar(opcao: string) {
        onChange(value.includes(opcao) ? value.filter((v) => v !== opcao) : [...value, opcao]);
    }

    return (
        <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger
                className={cn(
                    "flex h-10 items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
                    value.length > 0 && "border-[var(--primary)]",
                    className,
                )}
            >
                <span className="line-clamp-1 text-left">{texto}</span>
                <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content
                    align="start"
                    sideOffset={4}
                    className="z-50 max-h-80 min-w-[12rem] overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
                >
                    {value.length > 0 && (
                        <DropdownMenu.Item
                            onSelect={(e) => {
                                e.preventDefault();
                                onChange([]);
                            }}
                            className="cursor-pointer rounded-sm px-2 py-1.5 text-xs text-[var(--text-muted)] outline-none focus:bg-accent"
                        >
                            Limpar seleção
                        </DropdownMenu.Item>
                    )}
                    {options.map((opcao) => {
                        const marcado = value.includes(opcao);
                        return (
                            <DropdownMenu.Item
                                key={opcao}
                                role="menuitemcheckbox"
                                aria-checked={marcado}
                                // preventDefault mantém o menu aberto para marcar várias opções.
                                onSelect={(e) => {
                                    e.preventDefault();
                                    alternar(opcao);
                                }}
                                className="flex cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none focus:bg-accent focus:text-accent-foreground"
                            >
                                <span
                                    className={cn(
                                        "flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border",
                                        marcado ? "border-[var(--primary)] bg-[var(--primary)] text-white" : "border-input bg-background",
                                    )}
                                >
                                    {marcado && <Check className="h-3 w-3" strokeWidth={3} />}
                                </span>
                                {opcao}
                            </DropdownMenu.Item>
                        );
                    })}
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}
