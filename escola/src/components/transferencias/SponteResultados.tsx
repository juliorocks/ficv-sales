import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

export interface SponteAluno {
    aluno_id: number;
    nome: string;
    ra: string;
    situacao: string;
    responsavel_nome: string;
    telefone: string;
}

/** Última matrícula em turma regular (ignora tutoria, oficina, aula de campo etc.). */
export async function ultimaTurmaRegular(alunoId: number): Promise<string | null> {
    const { data } = await supabase
        .from("sponte_matriculas")
        .select("nome_turma, nome_curso")
        .eq("aluno_id", alunoId)
        .order("data_matricula", { ascending: false })
        .limit(20);
    const regular = (data ?? []).find((m) => /^(INFANTIL|\d+º\s*(ANO|SÉRIE))/i.test(m.nome_curso ?? ""));
    return regular?.nome_turma ?? null;
}

/** Texto só com números é RA (busca exata, precisa do número completo). Senão, nome (3+ letras). */
function ehRa(texto: string): boolean {
    return /^\d+$/.test(texto);
}

/** Lista de alunos encontrados no Sponte para o termo digitado (nome ou RA). */
export function SponteResultados({ termo, onPick }: { termo: string; onPick: (a: SponteAluno) => void }) {
    const debounced = useDebouncedValue(termo, 400);
    const busca = debounced.trim();
    const porRa = ehRa(busca);
    const valido = porRa ? busca.length >= 5 : busca.length >= 3;

    const { data: alunos, isFetching, error } = useQuery({
        queryKey: ["sponte-busca-aluno", busca],
        queryFn: async () => {
            const body = porRa ? { ra: busca } : { nome: busca };
            const { data, error } = await supabase.functions.invoke("sponte-buscar-aluno", { body });
            if (error || !data?.ok) throw new Error(data?.error ?? error?.message ?? "Falha na busca");
            return data.alunos as SponteAluno[];
        },
        enabled: valido,
    });

    if (!valido) return null;

    return (
        <div className="space-y-2">
            {isFetching && <p className="text-xs text-[var(--text-muted)]">Buscando no Sponte…</p>}
            {error && <p className="text-xs text-destructive">{(error as Error).message}</p>}
            {alunos && alunos.length > 0 && (
                <div className="max-h-60 space-y-1.5 overflow-y-auto">
                    {alunos.map((a) => (
                        <button
                            key={a.aluno_id}
                            type="button"
                            onClick={() => onPick(a)}
                            className="flex w-full items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 py-2 text-left hover:border-[var(--primary)]"
                        >
                            <span>
                                <span className="block text-sm font-medium text-[var(--text-main)]">{a.nome}</span>
                                <span className="block text-xs text-[var(--text-muted)]">
                                    RA {a.ra || "—"} · {a.responsavel_nome || "sem responsável"}
                                </span>
                            </span>
                            <span className="shrink-0 text-xs text-[var(--text-muted)]">{a.situacao}</span>
                        </button>
                    ))}
                </div>
            )}
            {alunos && alunos.length === 0 && !isFetching && (
                <p className="text-xs text-[var(--text-muted)]">Nenhum aluno encontrado no Sponte com esse {porRa ? "RA" : "nome"}.</p>
            )}
        </div>
    );
}
