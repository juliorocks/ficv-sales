import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Link2, Loader2, Search, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

interface SponteMatch {
    aluno_id: number;
    aluno: string | null;
    nome_turma: string | null;
    situacao: string | null;
}

interface SponteMatchPickerProps {
    value: number | null;
    onChange: (alunoId: number | null) => void;
}

/**
 * Vínculo opcional entre uma linha da Lista de Espera e um aluno já
 * sincronizado do Sponte (`sponte_matriculas`). Busca só por nome — o Sponte
 * não retorna telefone em `GetMatriculas`, então não dá pra buscar por isso.
 * Só grava o `aluno_id`; nunca sobrescreve status/contato automaticamente.
 */
export function SponteMatchPicker({ value, onChange }: SponteMatchPickerProps) {
    const [search, setSearch] = useState("");
    const debouncedSearch = useDebouncedValue(search, 300);

    const { data: matches, isFetching } = useQuery({
        queryKey: ["sponte-match", debouncedSearch],
        queryFn: async () => {
            const { data, error } = await supabase
                .from("sponte_matriculas")
                .select("aluno_id, aluno, nome_turma, situacao")
                .ilike("aluno", `%${debouncedSearch}%`)
                .order("aluno")
                .limit(10);
            if (error) throw error;
            // Um aluno pode ter várias matrículas (contratos); mostra só uma vez.
            const seen = new Set<number>();
            return (data as SponteMatch[]).filter((m) => (seen.has(m.aluno_id) ? false : seen.add(m.aluno_id)));
        },
        enabled: debouncedSearch.trim().length >= 3,
    });

    const { data: linked } = useQuery({
        queryKey: ["sponte-aluno", value],
        queryFn: async () => {
            const { data, error } = await supabase
                .from("sponte_matriculas")
                .select("aluno_id, aluno, nome_turma, situacao")
                .eq("aluno_id", value!)
                .limit(1)
                .maybeSingle();
            if (error) throw error;
            return data as SponteMatch | null;
        },
        enabled: value != null,
    });

    if (value != null) {
        return (
            <div className="flex items-center justify-between rounded-md border border-input bg-[var(--bg-card-hover)] px-3 py-2 text-sm">
                <div className="flex items-center gap-2 text-[var(--text-main)]">
                    <Link2 className="h-4 w-4 text-[var(--primary)]" />
                    <span>{linked?.aluno ?? `Aluno #${value}`}</span>
                    {linked?.situacao && (
                        <span className="text-xs text-[var(--text-muted)]">({linked.situacao})</span>
                    )}
                </div>
                <Button type="button" size="icon" variant="ghost" onClick={() => onChange(null)} title="Desvincular">
                    <X className="h-4 w-4" />
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-2">
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <Input
                    className="pl-9"
                    placeholder="Buscar aluno já sincronizado do Sponte por nome..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
                {isFetching && (
                    <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[var(--text-muted)]" />
                )}
            </div>
            {matches && matches.length > 0 && (
                <div className="max-h-40 overflow-y-auto rounded-md border border-border">
                    {matches.map((m) => (
                        <button
                            key={m.aluno_id}
                            type="button"
                            onClick={() => onChange(m.aluno_id)}
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-[var(--bg-card-hover)]"
                        >
                            <span>
                                <span className="font-medium text-[var(--text-main)]">{m.aluno}</span>
                                {m.nome_turma && <span className="text-[var(--text-muted)]"> · {m.nome_turma}</span>}
                            </span>
                            <Check className="h-4 w-4 shrink-0 text-[var(--text-muted)] opacity-0 group-hover:opacity-100" />
                        </button>
                    ))}
                </div>
            )}
            {debouncedSearch.trim().length >= 3 && matches?.length === 0 && !isFetching && (
                <p className="text-xs text-[var(--text-muted)]">Nenhum aluno sincronizado encontrado com esse nome.</p>
            )}
        </div>
    );
}
