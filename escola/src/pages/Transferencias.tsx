import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { canDeleteRecords } from "@/lib/roles";
import { InlineSelect } from "@/components/ui/inline-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TransferenciaDialog } from "@/components/transferencias/TransferenciaDialog";
import { MotivosDialog } from "@/components/transferencias/MotivosDialog";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { TRANSFERENCIA_STATUS, TRANSFERENCIA_RESULTADO, transferenciaStatusTom, transferenciaResultadoTom } from "@/lib/transferencias-options";
import type { Transferencia } from "@/types/database";

const PAGE_SIZE = 25;
const ALL = "__all__";

export default function Transferencias() {
    const { profile } = useAuth();
    const queryClient = useQueryClient();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [anoLetivo, setAnoLetivo] = useState<string>(ALL);
    const [status, setStatus] = useState<string>(ALL);
    const [resultado, setResultado] = useState<string>(ALL);
    const debouncedSearch = useDebouncedValue(search, 300);

    const { data: anosLetivos } = useQuery({
        queryKey: ["transferencias-anos"],
        queryFn: async () => {
            const { data, error } = await supabase.from("transferencias").select("ano_letivo");
            if (error) throw error;
            return [...new Set(data.map((r) => r.ano_letivo))].sort((a, b) => a - b);
        },
    });

    const { data, isLoading } = useQuery({
        queryKey: ["transferencias", page, debouncedSearch, anoLetivo, status, resultado],
        queryFn: async () => {
            let query = supabase
                .from("transferencias")
                .select("*", { count: "exact" })
                .order("data_solicitacao", { ascending: false })
                .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

            if (anoLetivo !== ALL) query = query.eq("ano_letivo", Number(anoLetivo));
            if (status !== ALL) query = query.eq("status", status);
            if (resultado === "Em aberto") query = query.is("resultado", null);
            else if (resultado !== ALL) query = query.eq("resultado", resultado);
            if (debouncedSearch.trim()) query = query.ilike("aluno_nome", `%${debouncedSearch.trim()}%`);

            const { data: rows, error, count } = await query;
            if (error) throw error;
            return { rows: rows as Transferencia[], count: count ?? 0 };
        },
    });

    const invalidate = () => {
        queryClient.invalidateQueries({ queryKey: ["transferencias"] });
        queryClient.invalidateQueries({ queryKey: ["transferencias-anos"] });
    };

    function resetFilters(setter: (v: string) => void) {
        return (v: string) => {
            setter(v);
            setPage(1);
        };
    }

    // Edição direta na tabela (Status / Resultado), sem abrir o dialog.
    async function updateCampo(row: Transferencia, patch: Partial<Pick<Transferencia, "status" | "resultado">>) {
        const { error } = await supabase.from("transferencias").update(patch).eq("id", row.id);
        if (error) {
            toast.error("Não foi possível atualizar", { description: error.message });
            return;
        }
        invalidate();
    }

    async function handleDelete(row: Transferencia) {
        if (!confirm(`Remover a transferência de "${row.aluno_nome}"?`)) return;
        const { error } = await supabase.from("transferencias").delete().eq("id", row.id);
        if (error) {
            toast.error("Não foi possível remover", { description: error.message });
            return;
        }
        toast.success("Removido");
        invalidate();
    }

    return (
        <div className="mx-auto max-w-6xl space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">Matrículas</p>
                    <h1 className="mt-1 text-2xl">Transferências</h1>
                    <p className="mt-1 text-sm text-[var(--text-muted)]">
                        Solicitações de transferência/saída de alunos e status do histórico escolar.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <MotivosDialog />
                    <TransferenciaDialog onSaved={invalidate} />
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                    <Input
                        className="pl-9"
                        placeholder="Buscar por nome do aluno..."
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(1);
                        }}
                    />
                </div>
                <Select value={anoLetivo} onValueChange={resetFilters(setAnoLetivo)}>
                    <SelectTrigger className="w-36"><SelectValue placeholder="Ano letivo" /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value={ALL}>Todos os anos</SelectItem>
                        {anosLetivos?.map((a) => (
                            <SelectItem key={a} value={String(a)}>{a}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Select value={status} onValueChange={resetFilters(setStatus)}>
                    <SelectTrigger className="w-44"><SelectValue placeholder="Status" /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value={ALL}>Status</SelectItem>
                        {TRANSFERENCIA_STATUS.map((s) => (
                            <SelectItem key={s} value={s}>{s}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Select value={resultado} onValueChange={resetFilters(setResultado)}>
                    <SelectTrigger className="w-36"><SelectValue placeholder="Resultado" /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value={ALL}>Resultado</SelectItem>
                        <SelectItem value="Em aberto">Em aberto</SelectItem>
                        {TRANSFERENCIA_RESULTADO.map((r) => (
                            <SelectItem key={r} value={r}>{r}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {isLoading && <Skeleton className="h-96 w-full rounded-[var(--card-radius)]" />}

            {data && (
                <div className="overflow-hidden rounded-[var(--card-radius)] bg-card shadow-[var(--card-shadow)]">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Aluno</TableHead>
                                <TableHead>Última turma</TableHead>
                                <TableHead>Motivo</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Resultado</TableHead>
                                <TableHead>Solicitação</TableHead>
                                <TableHead className="text-right">Ações</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {data.rows.map((row) => (
                                <TableRow key={row.id}>
                                    <TableCell>
                                        <p className="font-medium text-[var(--text-main)]">{row.aluno_nome}</p>
                                        <p className="text-xs text-[var(--text-muted)]">
                                            {row.ano_letivo} {row.ra && `· RA ${row.ra}`}
                                        </p>
                                    </TableCell>
                                    <TableCell className="text-sm text-[var(--text-muted)]">{row.ultima_turma || "—"}</TableCell>
                                    <TableCell className="text-sm text-[var(--text-muted)]">{row.motivo || "—"}</TableCell>
                                    <TableCell>
                                        <InlineSelect
                                            value={row.status}
                                            options={TRANSFERENCIA_STATUS}
                                            tom={transferenciaStatusTom}
                                            onChange={(v) => v && updateCampo(row, { status: v })}
                                            className="w-40"
                                        />
                                    </TableCell>
                                    <TableCell>
                                        <InlineSelect
                                            value={row.resultado}
                                            options={TRANSFERENCIA_RESULTADO}
                                            emptyLabel="Em aberto"
                                            tom={transferenciaResultadoTom}
                                            onChange={(v) => updateCampo(row, { resultado: v })}
                                            className="w-36"
                                        />
                                    </TableCell>
                                    <TableCell className="text-sm text-[var(--text-muted)]">
                                        {new Date(row.data_solicitacao + "T12:00:00").toLocaleDateString("pt-BR")}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex justify-end gap-1">
                                            <TransferenciaDialog entry={row} onSaved={invalidate} />
                                            {canDeleteRecords(profile?.role) && (
                                                <Button size="icon" variant="ghost" title="Remover" onClick={() => handleDelete(row)}>
                                                    <Trash2 className="h-4 w-4 text-destructive" />
                                                </Button>
                                            )}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                            {data.rows.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={7} className="py-8 text-center text-sm text-[var(--text-muted)]">
                                        Nenhuma transferência encontrada.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                    <Pagination page={page} pageSize={PAGE_SIZE} total={data.count} onPageChange={setPage} />
                </div>
            )}
        </div>
    );
}
