import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Settings2, List, CalendarDays } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { isoLocal, STATUS_AGENDAMENTO, STATUS_AGENDAMENTO_LISTA } from "@/lib/agenda";
import { AgendaLista } from "@/components/agenda/AgendaLista";
import { AgendaCalendario } from "@/components/agenda/AgendaCalendario";
import { KanbanConversas } from "@/components/conversas/KanbanConversas";
import { AgendarManualDialog } from "@/components/agenda/AgendarManualDialog";
import { MessageSquare, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const ALL = "__all__";

export default function Agenda() {
    const [visao, setVisao] = useState<"lista" | "calendario" | "conversas">("lista");
    const [de, setDe] = useState(() => isoLocal(new Date()));
    const [ate, setAte] = useState(() => {
        const d = new Date();
        d.setDate(d.getDate() + 30);
        return isoLocal(d);
    });
    const [atendente, setAtendente] = useState<string>(ALL);
    const [status, setStatus] = useState<string>("agendado");
    const [novoAberto, setNovoAberto] = useState(false);

    const { data: atendentes } = useQuery({
        queryKey: ["atendentes-todos"],
        queryFn: async () => {
            const { data, error } = await supabase.from("atendentes").select("id, nome, ativo").order("nome");
            if (error) throw error;
            return data;
        },
    });

    const filtroAtendente = (
        <div className="space-y-1">
            <p className="text-xs text-[var(--text-muted)]">Atendente</p>
            <Select value={atendente} onValueChange={setAtendente}>
                <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
                <SelectContent>
                    <SelectItem value={ALL}>Todos os atendentes</SelectItem>
                    {(atendentes ?? []).map((a) => (
                        <SelectItem key={a.id} value={a.id}>{a.nome}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">Agenda</p>
                    <h1 className="font-display text-2xl font-semibold text-[var(--text-main)]">Agendamentos</h1>
                    <p className="text-sm text-[var(--text-muted)]">Visitas e reuniões marcadas pelos responsáveis.</p>
                </div>
                <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-full border border-[var(--border)] p-1">
                        <button
                            type="button"
                            onClick={() => setVisao("lista")}
                            className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm", visao === "lista" && "bg-[var(--primary)] text-white")}
                        >
                            <List className="h-4 w-4" /> Lista
                        </button>
                        <button
                            type="button"
                            onClick={() => setVisao("calendario")}
                            className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm", visao === "calendario" && "bg-[var(--primary)] text-white")}
                        >
                            <CalendarDays className="h-4 w-4" /> Calendário
                        </button>
                        <button
                            type="button"
                            onClick={() => setVisao("conversas")}
                            className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm", visao === "conversas" && "bg-[var(--primary)] text-white")}
                        >
                            <MessageSquare className="h-4 w-4" /> Conversas
                        </button>
                    </div>
                    <Button className="rounded-full" onClick={() => setNovoAberto(true)}>
                        <Plus className="h-4 w-4" /> Novo agendamento
                    </Button>
                    <Button asChild variant="outline" className="rounded-full">
                        <Link to="/agenda/configuracao"><Settings2 className="h-4 w-4" /> Horários</Link>
                    </Button>
                </div>
            </div>

            {visao === "lista" ? (
                <div className="flex flex-wrap items-end gap-3">
                    <div className="space-y-1">
                        <p className="text-xs text-[var(--text-muted)]">De</p>
                        <Input type="date" className="w-40" value={de} onChange={(e) => setDe(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                        <p className="text-xs text-[var(--text-muted)]">Até</p>
                        <Input type="date" className="w-40" value={ate} onChange={(e) => setAte(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                        <p className="text-xs text-[var(--text-muted)]">Situação</p>
                        <Select value={status} onValueChange={setStatus}>
                            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value={ALL}>Todas</SelectItem>
                                {STATUS_AGENDAMENTO_LISTA.map((s) => (
                                    <SelectItem key={s} value={s}>{STATUS_AGENDAMENTO[s].label}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    {filtroAtendente}
                </div>
            ) : null}

            <AgendarManualDialog horario={null} aberto={novoAberto} onOpenChange={setNovoAberto} />

            {visao === "conversas" ? (
                <KanbanConversas />
            ) : visao === "lista" ? (
                <AgendaLista
                    de={de}
                    ate={ate}
                    atendenteId={atendente === ALL ? null : atendente}
                    status={status === ALL ? null : status}
                />
            ) : (
                <AgendaCalendario atendenteId={atendente === ALL ? null : atendente} filtros={filtroAtendente} />
            )}
        </div>
    );
}
