import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Lock, LockOpen, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { isoLocal, formatarDataLonga, formatarHora } from "@/lib/agenda";
import {
    alterarBloqueioDias,
    alterarBloqueioHorario,
    alterarBloqueioHorariosPorId,
    contarAgendamentosAtivosPorHorario,
    excluirHorario,
    excluirHorariosLivresPorId,
} from "@/lib/agenda-horarios";
import { SeletorPeriodo } from "@/components/agenda/EdicaoDias";
import { ESTILO, IndicadorAbertura, estadoDoDia } from "@/components/agenda/IndicadorAbertura";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

interface HorarioProximo {
    id: string;
    data: string;
    hora_inicio: string;
    duracao_min: number;
    bloqueado: boolean;
    atendentes: { nome: string };
    agendamentos: { id: string; status: string }[];
}

type Situacao = "marcado" | "fechado" | "livre";
type EstadoCaixa = "todos" | "nenhum" | "parcial";

function situacaoDo(h: HorarioProximo): Situacao {
    if (h.agendamentos.some((a) => a.status === "agendado")) return "marcado";
    if (h.bloqueado) return "fechado";
    return "livre";
}

const SITUACAO_BADGE: Record<Situacao, { label: string; variant: "default" | "secondary" | "outline" }> = {
    marcado: { label: "Marcado", variant: "default" },
    fechado: { label: "Fechado", variant: "outline" },
    livre: { label: "Livre", variant: "secondary" },
};

function estadoDaSelecao(ids: string[], marcados: Set<string>): EstadoCaixa {
    const n = ids.filter((id) => marcados.has(id)).length;
    if (n === 0) return "nenhum";
    if (n === ids.length) return "todos";
    return "parcial";
}

/** Checkbox com estado intermediário (quando só parte dos horários está marcada). */
function Caixa({ estado, onChange, label }: { estado: EstadoCaixa; onChange: () => void; label: string }) {
    const ref = useRef<HTMLInputElement>(null);
    useEffect(() => {
        if (ref.current) ref.current.indeterminate = estado === "parcial";
    }, [estado]);
    return (
        <input
            ref={ref}
            type="checkbox"
            aria-label={label}
            checked={estado === "todos"}
            onChange={onChange}
            onClick={(e) => e.stopPropagation()}
            className="h-4 w-4 accent-[var(--primary)]"
        />
    );
}

/**
 * Próximos horários agrupados por dia. A seleção é feita sobre os próprios horários:
 * tudo (cabeçalho), um dia, um período, ou um horário em todos os dias (ex.: 12:00).
 * A ação em lote (fechar, abrir, excluir livres) vale para a seleção.
 */
export function ProximosHorarios() {
    const queryClient = useQueryClient();
    const [expandidos, setExpandidos] = useState<Set<string>>(new Set());
    const [marcados, setMarcados] = useState<Set<string>>(new Set());
    const [ocupado, setOcupado] = useState(false);

    const { data, isLoading } = useQuery({
        queryKey: ["agenda-horarios-proximos"],
        queryFn: async () => {
            const { data: rows, error } = await supabase
                .from("agenda_horarios")
                .select("id, data, hora_inicio, duracao_min, bloqueado, atendentes(nome), agendamentos(id, status)")
                .gte("data", isoLocal(new Date()))
                .order("data", { ascending: true })
                .order("hora_inicio", { ascending: true })
                .limit(1000);
            if (error) throw error;
            return rows as unknown as HorarioProximo[];
        },
    });

    const todos = data ?? [];

    const dias = useMemo(() => {
        const mapa = new Map<string, HorarioProximo[]>();
        for (const h of todos) {
            const lista = mapa.get(h.data) ?? [];
            lista.push(h);
            mapa.set(h.data, lista);
        }
        return [...mapa.entries()].map(([data, horarios]) => {
            const marcadosDia = horarios.filter((h) => situacaoDo(h) === "marcado").length;
            const fechados = horarios.filter((h) => situacaoDo(h) === "fechado").length;
            return { data, horarios, marcados: marcadosDia, fechados, livres: horarios.length - marcadosDia - fechados };
        });
    }, [todos]);

    const horas = useMemo(() => [...new Set(todos.map((h) => h.hora_inicio))].sort(), [todos]);
    const todosIds = useMemo(() => todos.map((h) => h.id), [todos]);
    const diaDoHorario = useMemo(() => new Map(todos.map((h) => [h.id, h.data])), [todos]);

    const diasSelecionados = useMemo(() => {
        const set = new Set<string>();
        for (const id of marcados) {
            const d = diaDoHorario.get(id);
            if (d) set.add(d);
        }
        return set.size;
    }, [marcados, diaDoHorario]);

    function alternarExpandido(dia: string) {
        setExpandidos((atual) => {
            const novo = new Set(atual);
            if (novo.has(dia)) novo.delete(dia);
            else novo.add(dia);
            return novo;
        });
    }

    /** Liga ou desliga um conjunto de horários de uma vez. */
    function selecionarIds(ids: string[], ligar: boolean) {
        setMarcados((atual) => {
            const novo = new Set(atual);
            for (const id of ids) {
                if (ligar) novo.add(id);
                else novo.delete(id);
            }
            return novo;
        });
    }

    function alternarIds(ids: string[]) {
        selecionarIds(ids, estadoDaSelecao(ids, marcados) !== "todos");
    }

    function atualizar() {
        queryClient.invalidateQueries({ queryKey: ["agenda-horarios-proximos"] });
        queryClient.invalidateQueries({ queryKey: ["agenda-calendario"] });
        queryClient.invalidateQueries({ queryKey: ["portal-horarios"] });
    }

    async function alternarBloqueio(h: HorarioProximo) {
        try {
            await alterarBloqueioHorario(h.id, !h.bloqueado);
            atualizar();
        } catch (err) {
            toast.error("Não foi possível alterar", { description: (err as Error).message });
        }
    }

    /** Dia inteiro: se algum horário estiver aberto, fecha todos; se todos estiverem fechados, abre todos. */
    async function alternarDia(dia: { data: string; horarios: HorarioProximo[]; fechados: number }) {
        const abrir = dia.fechados === dia.horarios.length;
        try {
            if (!abrir) {
                const comVisita = await contarAgendamentosAtivosPorHorario(dia.horarios.map((h) => h.id));
                const aviso = comVisita > 0 ? `\n\n${comVisita} agendamento(s) já marcado(s) continuam valendo.` : "";
                if (!window.confirm(`Fechar todos os horários de ${formatarDataLonga(dia.data)}?${aviso}`)) return;
            }
            const total = await alterarBloqueioDias({ datas: [dia.data], atendenteId: null, bloqueado: !abrir });
            toast.success(`${total} horário(s) ${abrir ? "aberto(s)" : "fechado(s)"}`);
            atualizar();
        } catch (err) {
            toast.error("Não foi possível alterar", { description: (err as Error).message });
        }
    }

    async function excluir(h: HorarioProximo) {
        if (!window.confirm("Excluir este horário?")) return;
        try {
            await excluirHorario(h.id);
            atualizar();
        } catch (err) {
            toast.error("Não foi possível excluir", { description: (err as Error).message });
        }
    }

    async function fecharOuAbrirSelecionados(bloqueado: boolean) {
        const ids = [...marcados];
        setOcupado(true);
        try {
            if (bloqueado) {
                const comVisita = await contarAgendamentosAtivosPorHorario(ids);
                const aviso = comVisita > 0 ? `\n\n${comVisita} agendamento(s) já marcado(s) continuam valendo.` : "";
                if (!window.confirm(`Fechar ${ids.length} horário(s)?${aviso}`)) return;
            }
            const total = await alterarBloqueioHorariosPorId(ids, bloqueado);
            toast.success(`${total} horário(s) ${bloqueado ? "fechado(s)" : "aberto(s)"}`);
            setMarcados(new Set());
            atualizar();
        } catch (err) {
            toast.error("Não foi possível alterar", { description: (err as Error).message });
        } finally {
            setOcupado(false);
        }
    }

    async function excluirSelecionadosLivres() {
        const ids = [...marcados];
        if (!window.confirm(`Excluir os horários livres entre os ${ids.length} selecionados? Os que têm agendamento são mantidos.`)) return;
        setOcupado(true);
        try {
            const total = await excluirHorariosLivresPorId(ids);
            toast.success(`${total} horário(s) excluído(s)`);
            setMarcados(new Set());
            atualizar();
        } catch (err) {
            toast.error("Não foi possível excluir", { description: (err as Error).message });
        } finally {
            setOcupado(false);
        }
    }

    /** Período (De/Até): marca todos os horários desses dias. */
    function selecionarPeriodo(datas: string[]) {
        const conjunto = new Set(datas);
        selecionarIds(todos.filter((h) => conjunto.has(h.data)).map((h) => h.id), true);
    }

    const estadoGeral = estadoDaSelecao(todosIds, marcados);

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-base">Próximos horários</CardTitle>
                <CardDescription>
                    Marque horários, dias ou um horário de todos os dias (ex.: 12:00) e aplique fechar, abrir ou excluir em lote.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <SeletorPeriodo onAdicionar={selecionarPeriodo} />
                    <div className="space-y-1.5">
                        <p className="text-xs text-[var(--text-muted)]">
                            Horário em todos os dias. A cor mostra a situação (<span style={{ color: ESTILO.aberto.cor }}>aberto</span>,{" "}
                            <span style={{ color: ESTILO.fechado.cor }}>fechado</span>,{" "}
                            <span style={{ color: ESTILO.parcial.cor }}>misto</span>). Clique para selecionar.
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                            {horas.map((hora) => {
                                const ids = todos.filter((h) => h.hora_inicio === hora).map((h) => h.id);
                                const selecao = estadoDaSelecao(ids, marcados);
                                const fechados = todos.filter((h) => h.hora_inicio === hora && h.bloqueado).length;
                                const cor = ESTILO[estadoDoDia(ids.length, fechados)].cor;
                                const selecionado = selecao !== "nenhum";
                                return (
                                    <button
                                        key={hora}
                                        type="button"
                                        onClick={() => alternarIds(ids)}
                                        title={`${formatarHora(hora)}: ${ESTILO[estadoDoDia(ids.length, fechados)].label}. Clique para ${selecao === "todos" ? "tirar da seleção" : "selecionar"}.`}
                                        className="rounded-full border-2 px-2.5 py-1 font-mono text-xs font-semibold transition-colors"
                                        style={{
                                            borderColor: cor,
                                            color: selecionado ? "#fff" : cor,
                                            backgroundColor: selecionado ? cor : "transparent",
                                            opacity: selecao === "parcial" ? 0.75 : 1,
                                        }}
                                    >
                                        {formatarHora(hora)}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {marcados.size > 0 && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--primary)] bg-[var(--bg-card-hover)] p-3">
                        <p className="mr-2 text-sm font-medium">
                            {marcados.size} horário(s) em {diasSelecionados} dia(s)
                        </p>
                        <Button size="sm" className="rounded-full" onClick={() => fecharOuAbrirSelecionados(true)} disabled={ocupado}>
                            <Lock className="h-4 w-4" /> Fechar
                        </Button>
                        <Button size="sm" variant="outline" className="rounded-full" onClick={() => fecharOuAbrirSelecionados(false)} disabled={ocupado}>
                            <LockOpen className="h-4 w-4" /> Abrir
                        </Button>
                        <Button size="sm" variant="outline" className="rounded-full" onClick={excluirSelecionadosLivres} disabled={ocupado}>
                            <Trash2 className="h-4 w-4" /> Excluir livres
                        </Button>
                        <Button size="sm" variant="ghost" className="rounded-full" onClick={() => setMarcados(new Set())} disabled={ocupado}>
                            <X className="h-4 w-4" /> Limpar seleção
                        </Button>
                    </div>
                )}

                <div className="overflow-hidden rounded-lg border border-[var(--border)]">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-10">
                                    <Caixa
                                        estado={estadoGeral}
                                        label="Selecionar todos os horários"
                                        onChange={() => selecionarIds(todosIds, estadoGeral !== "todos")}
                                    />
                                </TableHead>
                                <TableHead>Dia</TableHead>
                                <TableHead>Horários</TableHead>
                                <TableHead>Marcados</TableHead>
                                <TableHead>Livres</TableHead>
                                <TableHead>Fechados</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading && (
                                <TableRow>
                                    <TableCell colSpan={6} className="py-8 text-center text-[var(--text-muted)]">Carregando…</TableCell>
                                </TableRow>
                            )}
                            {!isLoading && dias.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={6} className="py-8 text-center text-[var(--text-muted)]">Nenhum horário cadastrado a partir de hoje.</TableCell>
                                </TableRow>
                            )}
                            {dias.map((d) => {
                                const aberto = expandidos.has(d.data);
                                const idsDia = d.horarios.map((h) => h.id);
                                const estadoDia = estadoDaSelecao(idsDia, marcados);
                                return (
                                    <Fragment key={d.data}>
                                        <TableRow className={cn("cursor-pointer", estadoDia !== "nenhum" && "bg-[var(--bg-card-hover)]")} onClick={() => alternarExpandido(d.data)}>
                                            <TableCell>
                                                <Caixa
                                                    estado={estadoDia}
                                                    label={`Selecionar todos os horários de ${d.data}`}
                                                    onChange={() => alternarIds(idsDia)}
                                                />
                                            </TableCell>
                                            <TableCell className="font-medium capitalize">
                                                <span className="inline-flex items-center gap-2">
                                                    {aberto ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                                    {formatarDataLonga(d.data)}
                                                    <IndicadorAbertura
                                                        estado={estadoDoDia(d.horarios.length, d.fechados)}
                                                        mostrarTexto
                                                        onAlternar={() => alternarDia(d)}
                                                    />
                                                </span>
                                            </TableCell>
                                            <TableCell>{d.horarios.length}</TableCell>
                                            <TableCell>{d.marcados}</TableCell>
                                            <TableCell>{d.livres}</TableCell>
                                            <TableCell>{d.fechados}</TableCell>
                                        </TableRow>
                                        {aberto &&
                                            d.horarios.map((h) => {
                                                const situacao = situacaoDo(h);
                                                const temHistorico = h.agendamentos.length > 0;
                                                return (
                                                    <TableRow key={h.id} className="bg-[var(--bg-main)]">
                                                        <TableCell>
                                                            <Caixa
                                                                estado={marcados.has(h.id) ? "todos" : "nenhum"}
                                                                label={`Selecionar horário ${formatarHora(h.hora_inicio)}`}
                                                                onChange={() => selecionarIds([h.id], !marcados.has(h.id))}
                                                            />
                                                        </TableCell>
                                                        <TableCell className="pl-10 text-sm">
                                                            {formatarHora(h.hora_inicio)} · {h.duracao_min} min · {h.atendentes.nome}
                                                        </TableCell>
                                                        <TableCell colSpan={3}>
                                                            <span className="inline-flex items-center gap-2">
                                                                <IndicadorAbertura
                                                                    estado={h.bloqueado ? "fechado" : "aberto"}
                                                                    onAlternar={situacao === "marcado" ? undefined : () => alternarBloqueio(h)}
                                                                />
                                                                <Badge variant={SITUACAO_BADGE[situacao].variant}>{SITUACAO_BADGE[situacao].label}</Badge>
                                                            </span>
                                                        </TableCell>
                                                        <TableCell className="text-right">
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                aria-label="Excluir horário"
                                                                disabled={temHistorico}
                                                                title={temHistorico ? "Este horário já teve agendamento" : "Excluir horário"}
                                                                onClick={(e) => { e.stopPropagation(); excluir(h); }}
                                                            >
                                                                <Trash2 className="h-4 w-4" />
                                                            </Button>
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            })}
                                    </Fragment>
                                );
                            })}
                        </TableBody>
                    </Table>
                </div>
            </CardContent>
        </Card>
    );
}
