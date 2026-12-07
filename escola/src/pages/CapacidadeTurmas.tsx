import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LayoutGrid, Users, UserCheck, DoorOpen } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatTile } from "@/components/charts/StatTile";
import { CapacidadeLegalCell } from "@/components/capacidade/CapacidadeLegalCell";
import type { SponteTurma, TurmaCapacidadeLegal } from "@/types/database";

const ALL = "__all__";

export default function CapacidadeTurmas() {
    const { data: anosLetivos } = useQuery({
        queryKey: ["capacidade-anos"],
        queryFn: async () => {
            const { data, error } = await supabase.from("sponte_turmas").select("ano_letivo").not("ano_letivo", "is", null);
            if (error) throw error;
            return [...new Set(data.map((r) => r.ano_letivo as number))].sort((a, b) => a - b);
        },
    });

    const [anoLetivo, setAnoLetivo] = useState<number | null>(null);
    const activeAno = anoLetivo ?? anosLetivos?.[0] ?? null;
    const [turno, setTurno] = useState<string>(ALL);

    const { data: turmas, isLoading } = useQuery({
        queryKey: ["capacidade-turmas", activeAno],
        queryFn: async () => {
            const [turmasRes, legalRes] = await Promise.all([
                supabase.from("sponte_turmas").select("*").eq("ano_letivo", activeAno!).order("curso").order("turno"),
                supabase.from("turma_capacidade_legal").select("*"),
            ]);
            if (turmasRes.error) throw turmasRes.error;
            if (legalRes.error) throw legalRes.error;

            const legalByTurma = new Map((legalRes.data as TurmaCapacidadeLegal[]).map((l) => [l.turma_id, l.capacidade_legal]));
            return (turmasRes.data as SponteTurma[]).map((t) => ({
                ...t,
                capacidade_legal: legalByTurma.get(t.turma_id) ?? null,
            }));
        },
        enabled: activeAno != null,
    });

    const turnos = useMemo(() => [...new Set((turmas ?? []).map((t) => t.turno).filter(Boolean))] as string[], [turmas]);
    const filtered = useMemo(
        () => (turmas ?? []).filter((t) => turno === ALL || t.turno === turno),
        [turmas, turno],
    );

    const totals = useMemo(() => {
        return {
            turmas: filtered.length,
            capacidadeLegal: filtered.reduce((s, t) => s + (t.capacidade_legal ?? 0), 0),
            efetivadas: filtered.reduce((s, t) => s + (t.vagas_ocupadas ?? 0), 0),
            restantes: filtered.reduce((s, t) => s + Math.max(0, (t.max_alunos ?? 0) - (t.vagas_ocupadas ?? 0)), 0),
        };
    }, [filtered]);

    return (
        <div className="mx-auto max-w-6xl space-y-6">
            <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">Matrículas</p>
                <h1 className="mt-1 text-2xl">Capacidade de Turmas</h1>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                    Vagas e capacidade por turma, sincronizadas do Sponte — capacidade legal é definida por vocês.
                </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <Select value={activeAno != null ? String(activeAno) : undefined} onValueChange={(v) => setAnoLetivo(Number(v))}>
                    <SelectTrigger className="w-36"><SelectValue placeholder="Ano letivo" /></SelectTrigger>
                    <SelectContent>
                        {anosLetivos?.map((a) => (
                            <SelectItem key={a} value={String(a)}>{a}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Select value={turno} onValueChange={setTurno}>
                    <SelectTrigger className="w-32"><SelectValue placeholder="Turno" /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value={ALL}>Turno</SelectItem>
                        {turnos.map((t) => (
                            <SelectItem key={t} value={t}>{t}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {isLoading && <Skeleton className="h-96 w-full rounded-[var(--card-radius)]" />}

            {!isLoading && (
                <>
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                        <StatTile label="Turmas" value={totals.turmas} icon={<LayoutGrid className="h-5 w-5" />} />
                        <StatTile label="Capacidade legal" value={totals.capacidadeLegal} icon={<Users className="h-5 w-5" />} />
                        <StatTile label="Efetivadas" value={totals.efetivadas} icon={<UserCheck className="h-5 w-5" />} tone="success" />
                        <StatTile label="Vagas restantes" value={totals.restantes} icon={<DoorOpen className="h-5 w-5" />} tone="muted" />
                    </div>

                    <div className="overflow-hidden rounded-[var(--card-radius)] bg-card shadow-[var(--card-shadow)]">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Turma</TableHead>
                                    <TableHead>Turno</TableHead>
                                    <TableHead>Situação</TableHead>
                                    <TableHead className="text-right">Capacidade legal</TableHead>
                                    <TableHead className="text-right">Capacidade da turma</TableHead>
                                    <TableHead className="text-right">Efetivadas</TableHead>
                                    <TableHead className="text-right">Vagas restantes</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filtered.map((t) => {
                                    const restantes = Math.max(0, (t.max_alunos ?? 0) - (t.vagas_ocupadas ?? 0));
                                    return (
                                        <TableRow key={t.turma_id}>
                                            <TableCell>
                                                <p className="text-sm font-medium text-[var(--text-main)]">{t.curso}</p>
                                                <p className="text-xs text-[var(--text-muted)]">{t.nome}</p>
                                            </TableCell>
                                            <TableCell className="text-sm">{t.turno}</TableCell>
                                            <TableCell>
                                                <Badge variant="secondary">{t.situacao}</Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex justify-end">
                                                    <CapacidadeLegalCell turmaId={t.turma_id} value={t.capacidade_legal} />
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right text-sm">{t.max_alunos}</TableCell>
                                            <TableCell className="text-right text-sm font-medium">{t.vagas_ocupadas}</TableCell>
                                            <TableCell className="text-right text-sm">
                                                <Badge variant={restantes === 0 ? "outline" : "success"}>{restantes}</Badge>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                                {filtered.length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={7} className="py-8 text-center text-sm text-[var(--text-muted)]">
                                            Nenhuma turma encontrada — rode a sincronização do Sponte (Integrações) pra esse ano letivo.
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </>
            )}
        </div>
    );
}
