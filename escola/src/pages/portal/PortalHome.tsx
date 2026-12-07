import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus } from "lucide-react";
import { MinhasConversas } from "@/components/conversas/MinhasConversas";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useAgora } from "@/hooks/useAgora";
import { CronometroPrazo } from "@/components/portal/CronometroPrazo";
import { STATUS_AGENDAMENTO, caminhoLinkAgendamento, formatarDataCurta, formatarHora, isoLocal } from "@/lib/agenda";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { AgendamentoStatus, LinkAgendamento } from "@/types/database";

interface MinhaVisita {
    id: string;
    status: AgendamentoStatus;
    aluno_nome: string | null;
    motivo: string | null;
    agenda_horarios: { data: string; hora_inicio: string; duracao_min: number; atendentes: { nome: string } | null };
}

export default function PortalHome() {
    const { profile } = useAuth();
    const queryClient = useQueryClient();
    const agora = useAgora();
    const [cancelando, setCancelando] = useState<string | null>(null);

    const { data: links, isLoading: carregandoLinks } = useQuery({
        queryKey: ["portal-links"],
        queryFn: async () => {
            const { data, error } = await supabase
                .from("links_agendamento")
                .select("*")
                .order("created_at", { ascending: false })
                .limit(10);
            if (error) throw error;
            return data as LinkAgendamento[];
        },
    });

    const { data: visitas, isLoading: carregandoVisitas } = useQuery({
        queryKey: ["portal-visitas"],
        queryFn: async () => {
            const { data, error } = await supabase
                .from("agendamentos")
                .select("id, status, aluno_nome, motivo, agenda_horarios(data, hora_inicio, duracao_min, atendentes(nome))")
                .order("created_at", { ascending: false });
            if (error) throw error;
            return data as unknown as MinhaVisita[];
        },
    });

    async function cancelar(id: string) {
        if (!window.confirm("Cancelar esta visita? O horário volta a ficar livre para outras famílias.")) return;
        setCancelando(id);
        const { error } = await supabase.rpc("portal_cancelar", { p_agendamento_id: id });
        setCancelando(null);
        if (error) {
            toast.error("Não foi possível cancelar", { description: error.message });
            return;
        }
        toast.success("Visita cancelada");
        queryClient.invalidateQueries({ queryKey: ["portal-visitas"] });
    }

    const hoje = isoLocal(new Date());
    const linksAtivos = (links ?? []).filter((l) => !l.usado_em && new Date(l.expira_em).getTime() > agora);

    return (
        <div className="space-y-6">
            <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">Portal do responsável</p>
                <h1 className="font-display text-2xl font-semibold text-[var(--text-main)]">
                    Olá{profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}
                </h1>
                <p className="text-sm text-[var(--text-muted)]">Acompanhe e marque visitas e reuniões com a escola.</p>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Agendar uma visita</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                    {carregandoLinks && <Skeleton className="h-16 w-full" />}
                    {!carregandoLinks && linksAtivos.length === 0 && (
                        <p className="text-sm text-[var(--text-muted)]">
                            Nenhum link de agendamento disponível agora. A escola envia um link quando você puder marcar.
                        </p>
                    )}
                    {linksAtivos.map((l) => (
                        <div key={l.id} className="space-y-4 rounded-lg border border-[var(--border)] p-4">
                            <CronometroPrazo inicioEm={l.created_at} expiraEm={l.expira_em} titulo="Tempo para escolher" />
                            <div className="flex justify-end">
                                <Button asChild className="rounded-full">
                                    <Link to={caminhoLinkAgendamento(l.token)}>
                                        <CalendarPlus className="h-4 w-4" /> Escolher horário
                                    </Link>
                                </Button>
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>

            <MinhasConversas />

            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Minhas visitas</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                    {carregandoVisitas && <Skeleton className="h-16 w-full" />}
                    {!carregandoVisitas && (visitas ?? []).length === 0 && (
                        <p className="text-sm text-[var(--text-muted)]">Você ainda não tem visitas marcadas.</p>
                    )}
                    {(visitas ?? []).map((v) => {
                        const h = v.agenda_horarios;
                        const futura = h.data >= hoje;
                        return (
                            <div key={v.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-4">
                                <div>
                                    <p className="font-medium capitalize">
                                        {formatarDataCurta(h.data)} · {formatarHora(h.hora_inicio)}
                                    </p>
                                    <p className="text-sm text-[var(--text-muted)]">
                                        Atendimento com {h.atendentes?.nome ?? "a escola"}
                                        {v.aluno_nome ? ` · ${v.aluno_nome}` : ""}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Badge variant={v.status === "agendado" ? "default" : "secondary"}>{STATUS_AGENDAMENTO[v.status]?.label ?? v.status}</Badge>
                                    {v.status === "agendado" && futura && (
                                        <Button variant="ghost" size="sm" disabled={cancelando === v.id} onClick={() => cancelar(v.id)}>
                                            Cancelar
                                        </Button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </CardContent>
            </Card>
        </div>
    );
}
