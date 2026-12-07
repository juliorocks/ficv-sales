import { Fragment, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { situacaoMatriculaVariant } from "@/lib/sponte-situacao";
import type { MatriculadoRow } from "@/types/database";

interface MatriculadosTableProps {
    data: MatriculadoRow[];
    selectedDay: string | null;
    onClearDay: () => void;
}

function formatDate(d: string) {
    return new Date(d + "T12:00:00").toLocaleDateString("pt-BR");
}

export function MatriculadosTable({ data, selectedDay, onClearDay }: MatriculadosTableProps) {
    const [expanded, setExpanded] = useState<Set<number>>(new Set());

    // Um aluno pode ter mais de um contrato (turma) no mesmo período — agrupa
    // por aluno_id (não pelo nome, pra não juntar homônimos) e deixa expandir.
    const grouped = useMemo(() => {
        const byAluno = new Map<number, MatriculadoRow[]>();
        for (const row of data) {
            const list = byAluno.get(row.aluno_id) ?? [];
            list.push(row);
            byAluno.set(row.aluno_id, list);
        }
        return [...byAluno.entries()].map(([aluno_id, rows]) => ({ aluno_id, aluno: rows[0].aluno, rows }));
    }, [data]);

    function toggle(alunoId: number) {
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(alunoId)) next.delete(alunoId);
            else next.add(alunoId);
            return next;
        });
    }

    return (
        <div className="space-y-2">
            {selectedDay && (
                <div className="flex items-center gap-2 text-sm">
                    <span className="text-[var(--text-muted)]">
                        Mostrando só {formatDate(selectedDay)}
                    </span>
                    <Button size="sm" variant="ghost" className="h-6 px-2" onClick={onClearDay}>
                        <X className="h-3.5 w-3.5" />
                        Limpar
                    </Button>
                </div>
            )}
            <div className="max-h-96 overflow-y-auto rounded-md border border-border">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-8" />
                            <TableHead>Aluno</TableHead>
                            <TableHead>Turma</TableHead>
                            <TableHead>Turno</TableHead>
                            <TableHead>Situação</TableHead>
                            <TableHead>Data</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {grouped.map(({ aluno_id, aluno, rows }) => {
                            const isMulti = rows.length > 1;
                            const isOpen = expanded.has(aluno_id);
                            const first = rows[0];
                            return (
                                <Fragment key={aluno_id}>
                                    <TableRow className={isMulti ? "cursor-pointer" : undefined} onClick={() => isMulti && toggle(aluno_id)}>
                                        <TableCell className="w-8">
                                            {isMulti && (isOpen ? (
                                                <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
                                            ) : (
                                                <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                                            ))}
                                        </TableCell>
                                        <TableCell className="text-sm font-medium text-[var(--text-main)]">{aluno}</TableCell>
                                        {isMulti ? (
                                            <>
                                                <TableCell className="text-sm text-[var(--text-muted)]" colSpan={3}>
                                                    {rows.length} matrículas nesse período
                                                </TableCell>
                                                <TableCell />
                                            </>
                                        ) : (
                                            <>
                                                <TableCell className="text-sm text-[var(--text-muted)]">{first.nome_turma ?? first.nome_curso}</TableCell>
                                                <TableCell className="text-sm">{first.turno}</TableCell>
                                                <TableCell>
                                                    <Badge variant={situacaoMatriculaVariant(first.situacao)}>{first.situacao}</Badge>
                                                </TableCell>
                                                <TableCell className="text-sm text-[var(--text-muted)]">{formatDate(first.data_matricula)}</TableCell>
                                            </>
                                        )}
                                    </TableRow>
                                    {isMulti && isOpen && rows.map((r, i) => (
                                        <TableRow key={`${aluno_id}-${i}`} className="bg-[var(--bg-card-hover)]">
                                            <TableCell />
                                            <TableCell />
                                            <TableCell className="text-sm text-[var(--text-muted)]">{r.nome_turma ?? r.nome_curso}</TableCell>
                                            <TableCell className="text-sm">{r.turno}</TableCell>
                                            <TableCell>
                                                <Badge variant={situacaoMatriculaVariant(r.situacao)}>{r.situacao}</Badge>
                                            </TableCell>
                                            <TableCell className="text-sm text-[var(--text-muted)]">{formatDate(r.data_matricula)}</TableCell>
                                        </TableRow>
                                    ))}
                                </Fragment>
                            );
                        })}
                        {grouped.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={6} className="py-8 text-center text-sm text-[var(--text-muted)]">
                                    Nenhuma matrícula encontrada pra esse período/filtro.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
        </div>
    );
}
