import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Timer, AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { CronometroPrazo } from "@/components/portal/CronometroPrazo";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAgora } from "@/hooks/useAgora";
import { formatarDataLonga, formatarHora, isoLocal } from "@/lib/agenda";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { HorarioDisponivel, LinkAgendamento } from "@/types/database";

/** Escolha do horário pelo link de 36h. O cronômetro mostra quanto tempo ainda resta. */
export default function PortalAgendar() {
    const { token } = useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const agora = useAgora();

    const [escolhido, setEscolhido] = useState<HorarioDisponivel | null>(null);
    const [alunoNome, setAlunoNome] = useState("");
    const [motivo, setMotivo] = useState("");
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const [semanaOffset, setSemanaOffset] = useState(0);
    const [diaAtivo, setDiaAtivo] = useState<string | null>(null);

    const { data: link, isLoading: carregandoLink } = useQuery({
        queryKey: ["portal-link", token],
        enabled: !!token,
        queryFn: async () => {
            const { data, error } = await supabase.from("links_agendamento").select("*").eq("token", token!).maybeSingle();
            if (error) throw error;
            return data as LinkAgendamento | null;
        },
    });

    const linkAtivo = !!link && !link.usado_em && new Date(link.expira_em).getTime() > agora;

    const { data: horarios, isLoading: carregandoHorarios } = useQuery({
        queryKey: ["portal-horarios"],
        enabled: linkAtivo,
        // Rede de segurança: cancelamentos de outras famílias não chegam pelo Realtime (RLS).
        refetchInterval: 30_000,
        queryFn: async () => {
            const { data, error } = await supabase.rpc("portal_horarios_disponiveis");
            if (error) throw error;
            return data as HorarioDisponivel[];
        },
    });

    // Mudanças feitas pela escola (fechar, abrir, excluir, novos horários) aparecem na hora.
    useEffect(() => {
        if (!linkAtivo) return;
        const atualizar = () => queryClient.invalidateQueries({ queryKey: ["portal-horarios"] });
        const canal = supabase
            .channel("portal-horarios")
            .on("postgres_changes", { event: "*", schema: "escola", table: "agenda_horarios" }, atualizar)
            .on("postgres_changes", { event: "*", schema: "escola", table: "agendamentos" }, atualizar)
            .subscribe();
        return () => {
            supabase.removeChannel(canal);
        };
    }, [linkAtivo, queryClient]);

    const hojeIso = isoLocal(new Date());

    // Semana exibida: começa na segunda da semana atual (ou de semanas seguintes).
    const diasDaSemana = useMemo(() => {
        const segunda = new Date(`${hojeIso}T12:00:00`);
        segunda.setDate(segunda.getDate() - ((segunda.getDay() + 6) % 7) + semanaOffset * 7);
        return Array.from({ length: 7 }, (_, i) => {
            const d = new Date(segunda);
            d.setDate(segunda.getDate() + i);
            return isoLocal(d);
        });
    }, [hojeIso, semanaOffset]);

    const horariosPorDia = useMemo(() => {
        const mapa = new Map<string, HorarioDisponivel[]>();
        for (const h of horarios ?? []) {
            const lista = mapa.get(h.data) ?? [];
            lista.push(h);
            mapa.set(h.data, lista);
        }
        return mapa;
    }, [horarios]);

    // Dia mostrado: o escolhido, ou o primeiro da semana que tem horário livre.
    const diaExibido = diaAtivo && diasDaSemana.includes(diaAtivo)
        ? diaAtivo
        : diasDaSemana.find((d) => horariosPorDia.has(d)) ?? diasDaSemana[0];

    // Linhas da grade: uma por horário de início, com os atendentes disponíveis naquele horário.
    const linhasDoDia = useMemo(() => {
        const mapa = new Map<string, HorarioDisponivel[]>();
        for (const h of horariosPorDia.get(diaExibido) ?? []) {
            const lista = mapa.get(h.hora_inicio) ?? [];
            lista.push(h);
            mapa.set(h.hora_inicio, lista);
        }
        return [...mapa.entries()].sort(([a], [b]) => a.localeCompare(b));
    }, [horariosPorDia, diaExibido]);

    const rotuloSemana = useMemo(() => {
        const inicio = new Date(`${diasDaSemana[0]}T12:00:00`);
        const fim = new Date(`${diasDaSemana[6]}T12:00:00`);
        const mes = fim.toLocaleDateString("pt-BR", { month: "long" });
        return `${inicio.getDate()} a ${fim.getDate()} de ${mes}`;
    }, [diasDaSemana]);

    async function confirmar(e: FormEvent) {
        e.preventDefault();
        if (!escolhido || !token) return;
        setErro(null);
        setEnviando(true);
        const { error } = await supabase.rpc("portal_agendar", {
            p_token: token,
            p_horario_id: escolhido.horario_id,
            p_aluno_nome: alunoNome,
            p_motivo: motivo,
        });
        setEnviando(false);
        if (error) {
            setErro(error.message);
            queryClient.invalidateQueries({ queryKey: ["portal-horarios"] });
            return;
        }
        toast.success("Visita agendada", { description: `${formatarDataLonga(escolhido.data)} às ${formatarHora(escolhido.hora_inicio)}` });
        queryClient.invalidateQueries({ queryKey: ["portal-visitas"] });
        queryClient.invalidateQueries({ queryKey: ["portal-links"] });
        navigate("/portal", { replace: true });
    }

    if (carregandoLink) return <Skeleton className="h-40 w-full" />;

    if (!link) {
        return (
            <Card>
                <CardContent className="space-y-3 py-10 text-center">
                    <AlertTriangle className="mx-auto h-6 w-6 text-[var(--text-muted)]" />
                    <p className="text-sm text-[var(--text-muted)]">Este link não existe ou não está vinculado à sua conta.</p>
                    <Button asChild variant="outline" className="rounded-full"><Link to="/portal">Voltar</Link></Button>
                </CardContent>
            </Card>
        );
    }

    if (link.usado_em) {
        return (
            <Card>
                <CardContent className="space-y-3 py-10 text-center">
                    <p className="text-sm text-[var(--text-muted)]">Este link já foi usado para uma visita.</p>
                    <Button asChild variant="outline" className="rounded-full"><Link to="/portal">Ver minhas visitas</Link></Button>
                </CardContent>
            </Card>
        );
    }

    if (!linkAtivo) {
        return (
            <Card>
                <CardContent className="space-y-3 py-10 text-center">
                    <Timer className="mx-auto h-6 w-6 text-[var(--text-muted)]" />
                    <p className="font-medium">O prazo para agendar encerrou.</p>
                    <p className="text-sm text-[var(--text-muted)]">
                        A vaga foi liberada para a fila. Peça um novo link à escola.
                    </p>
                    <Button asChild variant="outline" className="rounded-full"><Link to="/portal">Voltar</Link></Button>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="space-y-6">
            <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">Agendar visita</p>
                <h1 className="font-display text-2xl font-semibold text-[var(--text-main)]">Escolha um horário</h1>
            </div>

            <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-5">
                <CronometroPrazo inicioEm={link.created_at} expiraEm={link.expira_em} />
                <p className="text-xs text-[var(--text-muted)]">
                    Depois desse prazo o link expira e a vaga é repassada para outra família.
                </p>
            </div>

            {carregandoHorarios && <Skeleton className="h-40 w-full" />}

            {!carregandoHorarios && (
                <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4">
                    <div className="flex items-center justify-between gap-2">
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Semana anterior"
                            disabled={semanaOffset === 0}
                            onClick={() => { setSemanaOffset((o) => o - 1); setDiaAtivo(null); }}
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <p className="text-sm font-semibold capitalize text-[var(--text-main)]">{rotuloSemana}</p>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Próxima semana"
                            onClick={() => { setSemanaOffset((o) => o + 1); setDiaAtivo(null); }}
                        >
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>

                    <div className="grid grid-cols-7 gap-1.5">
                        {diasDaSemana.map((d) => {
                            const livres = horariosPorDia.get(d)?.length ?? 0;
                            const selecionado = d === diaExibido;
                            const passado = d < hojeIso;
                            const rotulo = new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
                            return (
                                <button
                                    key={d}
                                    type="button"
                                    disabled={livres === 0}
                                    onClick={() => setDiaAtivo(d)}
                                    className={cn(
                                        "flex flex-col items-center rounded-lg border px-1 py-2 text-center transition-colors disabled:opacity-40",
                                        selecionado ? "border-[var(--primary)] bg-[var(--primary)] text-white" : "border-[var(--border)] hover:bg-[var(--bg-card-hover)]",
                                        passado && !selecionado && "opacity-60",
                                    )}
                                >
                                    <span className="text-[11px] font-semibold uppercase">{rotulo}</span>
                                    <span className="text-lg font-semibold leading-tight">{Number(d.slice(8))}</span>
                                    <span className={cn("text-[10px]", selecionado ? "text-white/80" : "text-[var(--text-muted)]")}>
                                        {livres > 0 ? `${livres} livre(s)` : "—"}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    <p className="text-sm font-medium capitalize text-[var(--text-main)]">{formatarDataLonga(diaExibido)}</p>

                    <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
                        {linhasDoDia.length === 0 && (
                            <p className="p-4 text-sm text-[var(--text-muted)]">Nenhum horário livre neste dia.</p>
                        )}
                        {linhasDoDia.map(([hora, lista]) => (
                            <div key={hora} className="flex items-start gap-4 px-3 py-3">
                                <p className="w-14 shrink-0 pt-1 font-mono text-sm font-semibold text-[var(--text-main)]">{formatarHora(hora)}</p>
                                <div className="flex flex-wrap gap-2">
                                    {lista.map((h) => (
                                        <Button
                                            key={h.horario_id}
                                            variant="outline"
                                            size="sm"
                                            className="rounded-full"
                                            onClick={() => {
                                                setEscolhido(h);
                                                setErro(null);
                                            }}
                                        >
                                            {h.atendente}
                                        </Button>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <Dialog open={escolhido != null} onOpenChange={(o) => !o && setEscolhido(null)}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Confirmar visita</DialogTitle>
                        <DialogDescription>
                            {escolhido && `${formatarDataLonga(escolhido.data)} às ${formatarHora(escolhido.hora_inicio)} com ${escolhido.atendente}.`}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={confirmar} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="pa-aluno">Nome do aluno</Label>
                            <Input id="pa-aluno" required value={alunoNome} onChange={(e) => setAlunoNome(e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="pa-motivo">Motivo da visita</Label>
                            <Textarea id="pa-motivo" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: conversar sobre a turma, reunião de matrícula" />
                        </div>
                        {erro && <p className="text-sm text-destructive">{erro}</p>}
                        <DialogFooter>
                            <Button type="button" variant="ghost" onClick={() => setEscolhido(null)}>Voltar</Button>
                            <Button type="submit" disabled={enviando}>
                                {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
                                Confirmar agendamento
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
