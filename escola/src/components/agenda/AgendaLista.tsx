import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { EditarResponsavelButton } from "@/components/responsaveis/EditarResponsavelButton";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { canDeleteRecords } from "@/lib/roles";
import { CORES_STATUS_AGENDAMENTO, STATUS_AGENDAMENTO, STATUS_AGENDAMENTO_LISTA, formatarDataCurta, formatarHora } from "@/lib/agenda";
import { useRealtimeTabela } from "@/hooks/useRealtimeTabela";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AgendamentoStatus } from "@/types/database";

/** Agendamento com o horário e o responsável embutidos (uma linha por visita). */
export interface AgendamentoLista {
    id: string;
    status: AgendamentoStatus;
    aluno_nome: string | null;
    motivo: string | null;
    responsaveis: { id: string; nome: string; telefone: string | null };
    agenda_horarios: { data: string; hora_inicio: string; duracao_min: number; atendentes: { nome: string } };
}

interface AgendaListaProps {
    de: string;
    ate: string;
    atendenteId: string | null;
    status: string | null;
}

export function AgendaLista({ de, ate, atendenteId, status }: AgendaListaProps) {
    const { profile } = useAuth();
    const queryClient = useQueryClient();

    // Mudanças feitas em outra tela ou aba aparecem aqui na hora.
    useRealtimeTabela("agenda-lista", [
        { tabela: "agendamentos", queryKey: ["agenda-lista"] },
        { tabela: "agenda_horarios", queryKey: ["agenda-lista"] },
    ]);

    const { data, isLoading } = useQuery({
        queryKey: ["agenda-lista", de, ate, atendenteId, status],
        queryFn: async () => {
            let query = supabase
                .from("agendamentos")
                .select(
                    "id, status, aluno_nome, motivo, responsaveis(id, nome, telefone), agenda_horarios!inner(data, hora_inicio, duracao_min, atendente_id, atendentes(nome))",
                )
                .gte("agenda_horarios.data", de)
                .lte("agenda_horarios.data", ate)
                .order("data", { referencedTable: "agenda_horarios", ascending: true })
                .order("hora_inicio", { referencedTable: "agenda_horarios", ascending: true });

            if (atendenteId) query = query.eq("agenda_horarios.atendente_id", atendenteId);
            if (status) query = query.eq("status", status);

            const { data: rows, error } = await query;
            if (error) throw error;
            return rows as unknown as AgendamentoLista[];
        },
    });

    async function alterarStatus(id: string, novo: AgendamentoStatus) {
        const { error } = await supabase.from("agendamentos").update({ status: novo }).eq("id", id);
        if (error) {
            toast.error("Não foi possível atualizar", { description: error.message });
            return;
        }
        queryClient.invalidateQueries({ queryKey: ["agenda-lista"] });
        queryClient.invalidateQueries({ queryKey: ["agenda-calendario"] });
    }

    async function excluir(id: string) {
        if (!window.confirm("Excluir este agendamento? O horário volta a ficar livre.")) return;
        const { error } = await supabase.from("agendamentos").delete().eq("id", id);
        if (error) {
            toast.error("Não foi possível excluir", { description: error.message });
            return;
        }
        toast.success("Agendamento excluído");
        queryClient.invalidateQueries({ queryKey: ["agenda-lista"] });
        queryClient.invalidateQueries({ queryKey: ["agenda-calendario"] });
    }

    const rows = data ?? [];

    return (
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-card)]">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Data e hora</TableHead>
                        <TableHead>Atendente</TableHead>
                        <TableHead>Responsável</TableHead>
                        <TableHead>Aluno / motivo</TableHead>
                        <TableHead>Situação</TableHead>
                        <TableHead className="w-12 text-right" />
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {isLoading &&
                        Array.from({ length: 5 }).map((_, i) => (
                            <TableRow key={i}>
                                <TableCell colSpan={6}><Skeleton className="h-6 w-full" /></TableCell>
                            </TableRow>
                        ))}
                    {!isLoading && rows.length === 0 && (
                        <TableRow>
                            <TableCell colSpan={6} className="py-10 text-center text-[var(--text-muted)]">
                                Nenhum agendamento neste período.
                            </TableCell>
                        </TableRow>
                    )}
                    {rows.map((a) => {
                        const h = a.agenda_horarios;
                        return (
                            <TableRow key={a.id}>
                                <TableCell className="whitespace-nowrap">
                                    <p className="font-medium capitalize">{formatarDataCurta(h.data)}</p>
                                    <p className="text-xs text-[var(--text-muted)]">
                                        {formatarHora(h.hora_inicio)} · {h.duracao_min} min
                                    </p>
                                </TableCell>
                                <TableCell>{h.atendentes.nome}</TableCell>
                                <TableCell>
                                    <p>{a.responsaveis.nome}</p>
                                    <EditarResponsavelButton responsavelId={a.responsaveis.id} nome={a.responsaveis.nome} />
                                    <p className="text-xs text-[var(--text-muted)]">{a.responsaveis.telefone ?? "—"}</p>
                                </TableCell>
                                <TableCell className="max-w-[260px]">
                                    <p className="text-sm">{a.aluno_nome ?? "—"}</p>
                                    {a.motivo && <p className="text-xs text-[var(--text-muted)]">{a.motivo}</p>}
                                </TableCell>
                                <TableCell>
                                    <div className="flex items-center gap-2">
                                        <Select value={a.status} onValueChange={(v) => alterarStatus(a.id, v as AgendamentoStatus)}>
                                            <SelectTrigger
                                                className="h-8 w-40 font-medium"
                                                style={{
                                                    backgroundColor: CORES_STATUS_AGENDAMENTO[a.status].fundo,
                                                    color: CORES_STATUS_AGENDAMENTO[a.status].texto,
                                                    borderColor: CORES_STATUS_AGENDAMENTO[a.status].borda,
                                                }}
                                            >
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {STATUS_AGENDAMENTO_LISTA.map((s) => (
                                                    <SelectItem key={s} value={s}>{STATUS_AGENDAMENTO[s].label}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </TableCell>
                                <TableCell className="text-right">
                                    {canDeleteRecords(profile?.role) && (
                                        <Button variant="ghost" size="icon" aria-label="Excluir agendamento" onClick={() => excluir(a.id)}>
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    )}
                                </TableCell>
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </div>
    );
}
