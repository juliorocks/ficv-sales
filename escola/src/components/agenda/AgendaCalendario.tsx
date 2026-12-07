import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, CalendarRange, CalendarPlus, Lock, LockOpen, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { isoLocal, formatarDataLonga, formatarHora, horarioPassou, STATUS_AGENDAMENTO } from "@/lib/agenda";
import { alterarBloqueioHorario, excluirHorario, semanaDe } from "@/lib/agenda-horarios";
import { EdicaoDiasBar, SeletorPeriodo } from "@/components/agenda/EdicaoDias";
import { AgendarManualDialog, type HorarioParaAgendar } from "@/components/agenda/AgendarManualDialog";
import { CriarHorariosDialog } from "@/components/agenda/CriarHorariosDialog";
import { EditarResponsavelButton } from "@/components/responsaveis/EditarResponsavelButton";
import { IndicadorAbertura, estadoDoDia } from "@/components/agenda/IndicadorAbertura";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import type { AgendamentoStatus } from "@/types/database";

interface HorarioCalendario {
    id: string;
    data: string;
    hora_inicio: string;
    duracao_min: number;
    bloqueado: boolean;
    atendente_id: string;
    atendentes: { nome: string };
    agendamentos: { id: string; status: AgendamentoStatus; aluno_nome: string | null; responsaveis: { id: string; nome: string } }[];
}

const DIAS_SEMANA = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

/** Cores dos cards do dia: verde livre, vermelho fechado, azul marcado (fundo suave, funciona no modo escuro). */
const TOM_CARD = {
    livre: { borda: "rgba(22, 163, 74, 0.45)", fundo: "rgba(22, 163, 74, 0.10)" },
    fechado: { borda: "rgba(220, 38, 38, 0.45)", fundo: "rgba(220, 38, 38, 0.10)" },
    marcado: { borda: "rgba(37, 99, 235, 0.5)", fundo: "rgba(37, 99, 235, 0.10)" },
} as const;

interface AgendaCalendarioProps {
    atendenteId: string | null;
    /** Filtros extras (ex.: atendente) exibidos na mesma linha do período. */
    filtros?: React.ReactNode;
}

/** Visão mensal. Clicar no dia abre os horários dele e seleciona o dia para edição em lote. */
export function AgendaCalendario({ atendenteId, filtros }: AgendaCalendarioProps) {
    const queryClient = useQueryClient();
    const [mes, setMes] = useState(() => {
        const d = new Date();
        return new Date(d.getFullYear(), d.getMonth(), 1);
    });
    const [diaDetalhe, setDiaDetalhe] = useState<string | null>(() => isoLocal(new Date()));
    const [selecionados, setSelecionados] = useState<string[]>([]);
    const [paraAgendar, setParaAgendar] = useState<HorarioParaAgendar | null>(null);
    const [criarEm, setCriarEm] = useState<string[] | null>(null);

    const primeiro = isoLocal(mes);
    const ultimo = isoLocal(new Date(mes.getFullYear(), mes.getMonth() + 1, 0));

    const { data, isLoading } = useQuery({
        queryKey: ["agenda-calendario", primeiro, ultimo],
        queryFn: async () => {
            const { data: rows, error } = await supabase
                .from("agenda_horarios")
                .select("id, data, hora_inicio, duracao_min, bloqueado, atendente_id, atendentes(nome), agendamentos(id, status, aluno_nome, responsaveis(id, nome))")
                .gte("data", primeiro)
                .lte("data", ultimo)
                .order("hora_inicio", { ascending: true });
            if (error) throw error;
            return rows as unknown as HorarioCalendario[];
        },
    });

    const horarios = useMemo(
        () => (data ?? []).filter((h) => atendenteId == null || h.atendente_id === atendenteId),
        [data, atendenteId],
    );

    // Por dia: quantos estão marcados, fechados e livres.
    const resumoPorDia = useMemo(() => {
        const mapa = new Map<string, { total: number; marcados: number; fechados: number }>();
        for (const h of horarios) {
            const dia = mapa.get(h.data) ?? { total: 0, marcados: 0, fechados: 0 };
            dia.total += 1;
            if (h.agendamentos.some((a) => a.status === "agendado")) dia.marcados += 1;
            else if (h.bloqueado) dia.fechados += 1;
            mapa.set(h.data, dia);
        }
        return mapa;
    }, [horarios]);

    const celulas = useMemo(() => {
        const inicioSemana = (mes.getDay() + 6) % 7; // segunda = 0
        const diasNoMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
        const lista: (string | null)[] = Array.from({ length: inicioSemana }, () => null);
        for (let d = 1; d <= diasNoMes; d++) lista.push(isoLocal(new Date(mes.getFullYear(), mes.getMonth(), d)));
        while (lista.length % 7 !== 0) lista.push(null);
        return lista;
    }, [mes]);

    const hoje = isoLocal(new Date());
    const horariosDoDia = horarios.filter((h) => h.data === diaDetalhe);

    function alternarSelecionado(dia: string) {
        setSelecionados((atual) => (atual.includes(dia) ? atual.filter((d) => d !== dia) : [...atual, dia]));
    }

    function clicarDia(dia: string) {
        setDiaDetalhe(dia);
        alternarSelecionado(dia);
    }

    function atualizar() {
        queryClient.invalidateQueries({ queryKey: ["agenda-calendario"] });
        queryClient.invalidateQueries({ queryKey: ["agenda-horarios-proximos"] });
        queryClient.invalidateQueries({ queryKey: ["agenda-lista"] });
        queryClient.invalidateQueries({ queryKey: ["portal-horarios"] });
    }

    async function alternarBloqueio(h: HorarioCalendario) {
        try {
            await alterarBloqueioHorario(h.id, !h.bloqueado);
            atualizar();
        } catch (err) {
            toast.error("Não foi possível alterar", { description: (err as Error).message });
        }
    }

    async function excluir(h: HorarioCalendario) {
        if (!window.confirm("Excluir este horário?")) return;
        try {
            await excluirHorario(h.id);
            atualizar();
        } catch (err) {
            toast.error("Não foi possível excluir", { description: (err as Error).message });
        }
    }

    async function cancelar(agendamentoId: string) {
        if (!window.confirm("Cancelar este agendamento? O horário volta a ficar livre.")) return;
        const { error } = await supabase.from("agendamentos").update({ status: "cancelado" }).eq("id", agendamentoId);
        if (error) {
            toast.error("Não foi possível cancelar", { description: error.message });
            return;
        }
        toast.success("Agendamento cancelado");
        atualizar();
    }

    return (
        <div className="space-y-4">
            <AgendarManualDialog horario={paraAgendar} aberto={paraAgendar != null} onOpenChange={(o) => !o && setParaAgendar(null)} />
            <CriarHorariosDialog datas={criarEm} onOpenChange={(o) => !o && setCriarEm(null)} />
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-wrap items-end gap-3">
                    <SeletorPeriodo onAdicionar={(datas) => setSelecionados((s) => [...new Set([...s, ...datas])].sort())} />
                    {filtros}
                </div>
                <div className="flex gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        className="rounded-full"
                        disabled={!diaDetalhe}
                        onClick={() => diaDetalhe && setSelecionados((s) => [...new Set([...s, ...semanaDe(diaDetalhe)])].sort())}
                    >
                        <CalendarRange className="h-4 w-4" /> Selecionar semana
                    </Button>
                </div>
            </div>

            {selecionados.length > 0 && (
                <EdicaoDiasBar datas={selecionados} atendenteId={atendenteId} onLimpar={() => setSelecionados([])} />
            )}

            <div className="grid gap-6 lg:grid-cols-[1fr_480px]">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4">
                    <div className="mb-4 flex items-center justify-between">
                        <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))}>
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <p className="font-display text-lg font-semibold capitalize">
                            {mes.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
                        </p>
                        <Button variant="ghost" size="icon" aria-label="Próximo mês" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))}>
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>

                    {isLoading ? (
                        <Skeleton className="h-72 w-full" />
                    ) : (
                        <div className="grid grid-cols-7 gap-1.5">
                            {DIAS_SEMANA.map((d) => (
                                <p key={d} className="pb-1 text-center text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{d}</p>
                            ))}
                            {celulas.map((dia, i) => {
                                if (!dia) return <div key={`vazio-${i}`} />;
                                const resumo = resumoPorDia.get(dia);
                                const livres = resumo ? resumo.total - resumo.marcados - resumo.fechados : 0;
                                const detalhe = dia === diaDetalhe;
                                const marcadoNaSelecao = selecionados.includes(dia);
                                const temMarcado = (resumo?.marcados ?? 0) > 0;
                                return (
                                    <button
                                        key={dia}
                                        type="button"
                                        onClick={() => clicarDia(dia)}
                                        className={cn(
                                            "flex min-h-[78px] flex-col rounded-lg border p-2 text-left transition-colors",
                                            !temMarcado && (detalhe ? "border-[var(--primary)] bg-[var(--bg-card-hover)]" : "border-[var(--border)] hover:bg-[var(--bg-card-hover)]"),
                                            temMarcado && (detalhe ? "border-2 border-[var(--primary)]" : "border-[rgba(37,99,235,0.5)] hover:brightness-95"),
                                            marcadoNaSelecao && "ring-2 ring-[var(--primary)]",
                                        )}
                                        style={temMarcado ? { backgroundColor: "rgba(37, 99, 235, 0.12)" } : undefined}
                                    >
                                        <span className="flex items-center justify-between">
                                            <span className={cn("text-sm font-medium", dia === hoje && "text-[var(--primary)]")}>
                                                {Number(dia.slice(8))}
                                            </span>
                                            {resumo && <IndicadorAbertura estado={estadoDoDia(resumo.total, resumo.fechados)} />}
                                        </span>
                                        {resumo && (
                                            <span className="mt-auto space-y-0.5 text-[11px] leading-tight text-[var(--text-muted)]">
                                                <span className={cn("block", temMarcado && "font-semibold text-[var(--text-main)]")}>{resumo.marcados} marcado(s)</span>
                                                <span className="block">{livres} livre(s)</span>
                                                {resumo.fechados > 0 && <span className="block text-[#92400E]">{resumo.fechados} fechado(s)</span>}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold capitalize text-[var(--text-main)]">
                            {diaDetalhe ? formatarDataLonga(diaDetalhe) : "Selecione um dia"}
                        </p>
                        {diaDetalhe && selecionados.includes(diaDetalhe) && (
                            <Button variant="ghost" size="icon" aria-label="Tirar do grupo" onClick={() => alternarSelecionado(diaDetalhe)}>
                                <X className="h-4 w-4" />
                            </Button>
                        )}
                    </div>
                    {diaDetalhe && (
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <p className="text-xs text-[var(--text-muted)]">
                                {horariosDoDia.length === 0 ? "Nenhum horário cadastrado neste dia." : `${horariosDoDia.length} horário(s) cadastrado(s).`}
                            </p>
                            <Button size="sm" variant="outline" className="h-7 rounded-full px-2.5 text-xs" onClick={() => setCriarEm([diaDetalhe])}>
                                <CalendarPlus className="h-3.5 w-3.5" /> Criar horários
                            </Button>
                        </div>
                    )}
                    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {horariosDoDia.map((h) => {
                            const ativo = h.agendamentos.find((a) => a.status === "agendado");
                            const temHistorico = h.agendamentos.length > 0;
                            const situacao: "marcado" | "fechado" | "livre" = ativo ? "marcado" : h.bloqueado ? "fechado" : "livre";
                            const tom = TOM_CARD[situacao];
                            return (
                                <li
                                    key={h.id}
                                    className="rounded-lg border-2 p-2.5 text-sm transition-colors"
                                    style={{ borderColor: tom.borda, backgroundColor: tom.fundo }}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="flex items-center gap-1.5 text-sm font-semibold">
                                            <IndicadorAbertura estado={situacao === "fechado" ? "fechado" : "aberto"} />
                                            {formatarHora(h.hora_inicio)} · {h.duracao_min} min
                                        </span>
                                        <span className="truncate text-[11px] text-[var(--text-muted)]">{h.atendentes.nome}</span>
                                    </div>
                                    {ativo ? (
                                        <div className="mt-1.5 space-y-1">
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="text-xs font-medium">{ativo.responsaveis.nome}</p>
                                                <EditarResponsavelButton responsavelId={ativo.responsaveis.id} nome={ativo.responsaveis.nome} />
                                            </div>
                                            {ativo.aluno_nome && <p className="text-[11px] text-[var(--text-muted)]">Aluno: {ativo.aluno_nome}</p>}
                                            <div className="flex items-center justify-between">
                                                <Badge variant="default" className="text-[10px]">{STATUS_AGENDAMENTO[ativo.status].label}</Badge>
                                                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => cancelar(ativo.id)}>Cancelar</Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="mt-1.5 flex items-center justify-between gap-1">
                                            <Badge variant={h.bloqueado ? "outline" : "secondary"} className="text-[10px]">{h.bloqueado ? "Fechado" : "Livre"}</Badge>
                                            <div className="flex items-center gap-0.5">
                                                {!h.bloqueado && !horarioPassou(h.data, h.hora_inicio) && (
                                                    <Button size="sm" className="h-7 rounded-full px-2.5 text-xs" onClick={() => setParaAgendar({ id: h.id, data: h.data, hora_inicio: h.hora_inicio, atendente: h.atendentes.nome })}>
                                                        <CalendarPlus className="h-3.5 w-3.5" /> Agendar
                                                    </Button>
                                                )}
                                                <Button variant="ghost" size="icon" aria-label={h.bloqueado ? "Abrir horário" : "Fechar horário"} onClick={() => alternarBloqueio(h)}>
                                                    {h.bloqueado ? <LockOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    aria-label="Excluir horário"
                                                    disabled={temHistorico}
                                                    title={temHistorico ? "Este horário já teve agendamento" : "Excluir horário"}
                                                    onClick={() => excluir(h)}
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </div>
        </div>
    );
}
