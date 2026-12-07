import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Users, UserCheck, UserX, LayoutGrid, Search, Repeat, ArrowLeftRight, Wallet, Percent } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatTile } from "@/components/charts/StatTile";
import { AtivosInativosPorTurmaChart, type OrdemAtivosInativos } from "@/components/charts/AtivosInativosPorTurmaChart";
import { TempoNaListaChart } from "@/components/charts/TempoNaListaChart";
import { RankingTurmasChart } from "@/components/charts/RankingTurmasChart";
import { SimpleRankingChart } from "@/components/charts/SimpleRankingChart";
import { BolsasCard } from "@/components/financeiro/BolsasCard";
import { MatriculasPorDiaChart } from "@/components/charts/MatriculasPorDiaChart";
import { ComparativoAnualChart } from "@/components/charts/ComparativoAnualChart";
import { PeriodPicker } from "@/components/lista-espera/PeriodPicker";
import { MatriculadosTable } from "@/components/lista-espera/MatriculadosTable";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { SERIES, STATUS_LISTA, TURNOS } from "@/lib/lista-espera-options";
import { getPresetRange, type PeriodPreset } from "@/lib/date-ranges";

const ALL = "__all__";
/** Anos oferecidos no seletor global. */
const ANOS_FILTRO = [2026, 2027, 2028, 2029];

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export default function ListaEsperaDashboard() {
    // Ano letivo global (padrão 2027): alunos matriculados, ticket e bolsas,
    // rematrícula, transferências e lista de espera. Não afeta "Matrículas por
    // dia" nem o comparativo anual, que têm seletor próprio. "Todos" soma os anos
    // (ticket e bolsas ficam em 2027 nesse caso).
    const [ano, setAno] = useState<string>("2027");
    const anoNum = ano === ALL ? null : Number(ano);
    const [serie, setSerie] = useState<string>(ALL);
    const [status, setStatus] = useState<string>(ALL);
    const [turno, setTurno] = useState<string>(ALL);
    const [search, setSearch] = useState("");
    const debouncedSearch = useDebouncedValue(search, 300);

    const filterArgs = {
        p_ano_letivo: anoNum ?? undefined,
        p_serie: serie === ALL ? undefined : serie,
        p_status: status === ALL ? undefined : status,
        p_turno: turno === ALL ? undefined : turno,
    };

    const { data: statsTurma, isLoading: loadingStats } = useQuery({
        queryKey: ["lista-espera-stats-turma", filterArgs],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_lista_espera_stats_turma", filterArgs);
            if (error) throw error;
            return data;
        },
    });

    const { data: tempoNaLista, isLoading: loadingTempo } = useQuery({
        queryKey: ["lista-espera-tempo-na-lista", filterArgs],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_lista_espera_tempo_na_lista", filterArgs);
            if (error) throw error;
            return data;
        },
    });

    const { data: porEscolaOrigem } = useQuery({
        queryKey: ["lista-espera-origem-escola", filterArgs],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_lista_espera_por_escola_origem", filterArgs);
            if (error) throw error;
            return data.map((r) => ({ label: r.escola_origem, total: r.total }));
        },
    });

    const { data: porComoConheceu } = useQuery({
        queryKey: ["lista-espera-como-conheceu", filterArgs],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_lista_espera_por_como_conheceu", filterArgs);
            if (error) throw error;
            return data.map((r) => ({ label: r.como_conheceu, total: r.total }));
        },
    });

    // "Matrículas por dia" + drilldown — período de calendário independente
    // do ano letivo (pode atravessar mais de um ano letivo, ex: "este ano").
    const [periodPreset, setPeriodPreset] = useState<PeriodPreset>("Este mês");
    const [customRange, setCustomRange] = useState(() => getPresetRange("Este ano"));
    const [selectedDay, setSelectedDay] = useState<string | null>(null);

    const range = periodPreset === "Personalizado" ? customRange : getPresetRange(periodPreset);

    const { data: matriculasPorDia, isLoading: loadingDia } = useQuery({
        queryKey: ["matriculas-status-por-dia-periodo", range.start, range.end],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_matriculas_status_por_dia_periodo", { p_start: range.start, p_end: range.end });
            if (error) throw error;
            return data;
        },
    });

    // Ticket médio e bolsas do ano selecionado, com o outro ano como comparativo.
    const anoFin = anoNum ?? 2027;
    const anoComp = anoFin === 2027 ? 2026 : 2027;
    const [mostrarBolsas, setMostrarBolsas] = useState(false);
    const { data: fin } = useQuery({
        queryKey: ["visao-geral-financeiro", anoFin],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_indicadores_mensalidade", { p_ano: anoFin });
            if (error) throw error;
            return data[0];
        },
    });
    const { data: finComp } = useQuery({
        queryKey: ["visao-geral-financeiro", anoComp],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_indicadores_mensalidade", { p_ano: anoComp });
            if (error) throw error;
            return data[0];
        },
    });
    const baseFin = (f?: { alunos: number } | null, ativos?: number | null) =>
        f
            ? `${ativos ?? f.alunos} alunos${f.alunos < 100 ? " · amostra pequena" : ""}`
            : "";

    // Alunos matriculados no ano (Sponte).
    const { data: resumoAlunos, isLoading: loadingResumo } = useQuery({
        queryKey: ["resumo-alunos-ano", anoNum],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_resumo_alunos_ano", { p_ano: anoNum ?? undefined });
            if (error) throw error;
            return data[0];
        },
    });

    const { data: resumoPeriodo } = useQuery({
        queryKey: ["matriculas-resumo-periodo", range.start, range.end],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_resumo_matriculas_periodo", { p_start: range.start, p_end: range.end });
            if (error) throw error;
            return data[0];
        },
    });

    const totalMatriculasPeriodo = useMemo(() => {
        const rows = matriculasPorDia ?? [];
        const somaDia = (r: { efetivadas: number; pre_matriculas: number }) => Number(r.efetivadas) + Number(r.pre_matriculas);
        if (selectedDay) {
            const dia = rows.find((r) => r.dia === selectedDay);
            return dia ? somaDia(dia) : 0;
        }
        return rows.reduce((s, r) => s + somaDia(r), 0);
    }, [matriculasPorDia, selectedDay]);

    const matriculadosArgs = {
        p_start: selectedDay ?? range.start,
        p_end: selectedDay ?? range.end,
        p_serie: serie === ALL ? undefined : serie,
        p_turno: turno === ALL ? undefined : turno.toUpperCase(),
        p_busca: debouncedSearch.trim() || undefined,
    };

    const { data: matriculados, isLoading: loadingMatriculados } = useQuery({
        queryKey: ["matriculados-periodo", matriculadosArgs],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_matriculados_periodo", matriculadosArgs);
            if (error) throw error;
            return data;
        },
    });

    // Comparativo por ano (dia útil desde a abertura da campanha) + taxa de
    // rematrícula — independentes dos filtros de cima, mesma lógica de
    // "puxa tudo do Sponte" que a Matrículas por dia.
    const { data: comparativoAnual, isLoading: loadingComparativo } = useQuery({
        queryKey: ["comparativo-anual"],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_matriculas_dia_sequencial");
            if (error) throw error;
            return data;
        },
    });

    // Recorte do comparativo pelos primeiros N dias úteis desde a abertura.
    const [diasComparativo, setDiasComparativo] = useState<number>(30);
    const [ordemAtivos, setOrdemAtivos] = useState<OrdemAtivosInativos>("sequencia");
    const comparativoFiltrado = useMemo(
        () => (comparativoAnual ?? []).filter((r) => r.dia_sequencial <= diasComparativo),
        [comparativoAnual, diasComparativo],
    );

    const { data: anosTurmas } = useQuery({
        queryKey: ["sponte-turmas-anos"],
        queryFn: async () => {
            const { data, error } = await supabase.from("sponte_turmas").select("ano_letivo").not("ano_letivo", "is", null);
            if (error) throw error;
            return [...new Set(data.map((r) => r.ano_letivo as number))].sort((a, b) => a - b);
        },
    });

    const anoAtual = anoNum ?? (anosTurmas && anosTurmas.length > 0 ? anosTurmas[anosTurmas.length - 1] : null);
    const anoAnterior = anoAtual != null && anosTurmas?.includes(anoAtual - 1) ? anoAtual - 1 : null;

    // Solicitações de transferência do ano da campanha atual.
    const { data: transferenciasAno } = useQuery({
        queryKey: ["transferencias-ano-atual", anoAtual],
        queryFn: async () => {
            const { count, error } = await supabase
                .from("transferencias")
                .select("*", { count: "exact", head: true })
                .eq("ano_letivo", anoAtual!);
            if (error) throw error;
            return count ?? 0;
        },
        enabled: anoAtual != null,
    });

    const { data: taxaRematricula } = useQuery({
        queryKey: ["taxa-rematricula", anoAnterior, anoAtual],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_taxa_rematricula", {
                p_ano_anterior: anoAnterior!,
                p_ano_atual: anoAtual!,
            });
            if (error) throw error;
            return data[0];
        },
        enabled: anoAnterior != null && anoAtual != null,
    });

    const totals = useMemo(() => {
        const rows = statsTurma ?? [];
        return {
            total: rows.reduce((s, r) => s + Number(r.total ?? 0), 0),
            ativos: rows.reduce((s, r) => s + Number(r.ativos ?? 0), 0),
            inativos: rows.reduce((s, r) => s + Number(r.inativos ?? 0), 0),
            turmas: rows.length,
        };
    }, [statsTurma]);

    const isLoading = loadingStats || loadingTempo;

    return (
        <div className="mx-auto max-w-6xl space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">Connect Academy</p>
                    <h1 className="mt-1 text-2xl">Visão Geral</h1>
                    <p className="mt-1 text-sm text-[var(--text-muted)]">
                        Panorama de matrículas, rematrícula, lista de espera e transferências.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Select value={ano} onValueChange={setAno}>
                        <SelectTrigger className="w-32"><SelectValue placeholder="Ano letivo" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value={ALL}>Todos os anos</SelectItem>
                            {ANOS_FILTRO.map((a) => (
                                <SelectItem key={a} value={String(a)}>{a}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <div className="relative w-44">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                        <Input
                            className="pl-9"
                            placeholder="Buscar aluno..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                    <Select value={serie} onValueChange={setSerie}>
                        <SelectTrigger className="w-40"><SelectValue placeholder="Série/turma" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value={ALL}>Todas as turmas</SelectItem>
                            {SERIES.map((s) => (
                                <SelectItem key={s} value={s}>{s}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Select value={status} onValueChange={setStatus}>
                        <SelectTrigger className="w-28"><SelectValue placeholder="Status" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value={ALL}>Status</SelectItem>
                            {STATUS_LISTA.map((s) => (
                                <SelectItem key={s} value={s}>{s}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Select value={turno} onValueChange={setTurno}>
                        <SelectTrigger className="w-28"><SelectValue placeholder="Turno" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value={ALL}>Turno</SelectItem>
                            {TURNOS.map((t) => (
                                <SelectItem key={t} value={t}>{t}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {loadingResumo ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <Skeleton className="h-24 w-full rounded-[var(--card-radius)]" />
                    <Skeleton className="h-24 w-full rounded-[var(--card-radius)]" />
                    <Skeleton className="h-24 w-full rounded-[var(--card-radius)]" />
                    <Skeleton className="h-24 w-full rounded-[var(--card-radius)]" />
                </div>
            ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <StatTile
                        label={`Total de alunos${anoNum ? ` ${anoNum}` : ""}`}
                        value={resumoAlunos?.total ?? 0}
                        sub={resumoAlunos && resumoAlunos.pre_matriculas > 0 ? `inclui ${resumoAlunos.pre_matriculas} em pré-matrícula` : undefined}
                        icon={<Users className="h-5 w-5" />}
                    />
                    <StatTile label="Ativos" value={resumoAlunos?.ativos ?? 0} icon={<UserCheck className="h-5 w-5" />} tone="success" />
                    <StatTile label="Inativos" value={resumoAlunos?.inativos ?? 0} icon={<UserX className="h-5 w-5" />} tone="muted" />
                    <StatTile label="Turmas" value={resumoAlunos?.turmas ?? 0} icon={<LayoutGrid className="h-5 w-5" />} />
                </div>
            )}

            <div className="grid grid-cols-2 gap-4">
                <StatTile
                    label={`Ticket médio ${anoFin}`}
                    value={fin?.ticket_medio != null ? BRL.format(Number(fin.ticket_medio)) : "—"}
                    sub={fin ? `${baseFin(fin, resumoAlunos?.ativos)}${finComp?.ticket_medio != null ? ` · ${anoComp}: ${BRL.format(Number(finComp.ticket_medio))}` : ""}` : undefined}
                    icon={<Wallet className="h-5 w-5" />}
                />
                <StatTile
                    label={`Desconto médio em bolsas ${anoFin}`}
                    onClick={() => setMostrarBolsas((v) => !v)}
                    active={mostrarBolsas}
                    value={fin?.desconto_pct != null ? `${String(fin.desconto_pct).replace(".", ",")}%` : "—"}
                    sub={fin ? `${fin.pct_bolsa != null ? `${String(fin.pct_bolsa).replace(".", ",")}% dos alunos com bolsa` : ""}${finComp?.desconto_pct != null ? ` · ${anoComp}: ${String(finComp.desconto_pct).replace(".", ",")}%` : ""}` : undefined}
                    icon={<Percent className="h-5 w-5" />}
                />
            </div>

            {mostrarBolsas && <BolsasCard key={anoFin} anoInicial={anoFin} onFechar={() => setMostrarBolsas(false)} />}

            <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
                    <CardTitle className="text-base">
                        Matrículas por dia
                        <span className="ml-2 font-normal text-[var(--text-muted)]">
                            — Total{selectedDay ? ` (${new Date(selectedDay + "T12:00:00").toLocaleDateString("pt-BR")})` : ""}: {totalMatriculasPeriodo}
                            {!selectedDay && resumoPeriodo && (
                                <> · Efetivadas {resumoPeriodo.efetivadas} · Pré-matrícula {resumoPeriodo.pre_matriculas}</>
                            )}
                        </span>
                    </CardTitle>
                    <PeriodPicker
                        preset={periodPreset}
                        onPresetChange={(p) => {
                            setPeriodPreset(p);
                            setSelectedDay(null);
                            if (p === "Personalizado") setCustomRange(getPresetRange("Hoje"));
                        }}
                        customStart={customRange.start}
                        customEnd={customRange.end}
                        onCustomChange={(start, end) => setCustomRange({ start, end })}
                    />
                </CardHeader>
                <CardContent className="space-y-4">
                    {loadingDia ? (
                        <Skeleton className="h-56 w-full" />
                    ) : (matriculasPorDia?.length ?? 0) > 0 ? (
                        <MatriculasPorDiaChart data={matriculasPorDia ?? []} onDayClick={setSelectedDay} selectedDay={selectedDay} />
                    ) : (
                        <p className="py-8 text-center text-sm text-[var(--text-muted)]">
                            Nenhuma matrícula sincronizada ainda nesse período.
                        </p>
                    )}

                    {loadingMatriculados ? (
                        <Skeleton className="h-40 w-full" />
                    ) : (
                        <MatriculadosTable data={matriculados ?? []} selectedDay={selectedDay} onClearDay={() => setSelectedDay(null)} />
                    )}
                </CardContent>
            </Card>

            <div className="grid gap-4 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                    <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
                        <div className="space-y-1.5">
                            <CardTitle className="text-base">Comparativo de matrículas por ano</CardTitle>
                            <p className="text-xs text-[var(--text-muted)]">
                                Alinhado pelo dia útil desde a abertura de cada campanha, não pela data de calendário.
                            </p>
                        </div>
                        <Select value={String(diasComparativo)} onValueChange={(v) => setDiasComparativo(Number(v))}>
                            <SelectTrigger className="w-44"><SelectValue placeholder="Período" /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="7">Primeiros 7 dias</SelectItem>
                                <SelectItem value="15">Primeiros 15 dias</SelectItem>
                                <SelectItem value="30">Primeiros 30 dias</SelectItem>
                                <SelectItem value="60">Primeiros 60 dias</SelectItem>
                                <SelectItem value="100">Primeiros 100 dias</SelectItem>
                                <SelectItem value="365">1 ano</SelectItem>
                            </SelectContent>
                        </Select>
                    </CardHeader>
                    <CardContent>
                        {loadingComparativo ? (
                            <Skeleton className="h-72 w-full" />
                        ) : comparativoFiltrado.length > 0 ? (
                            <ComparativoAnualChart data={comparativoFiltrado} />
                        ) : (
                            <p className="py-8 text-center text-sm text-[var(--text-muted)]">Sem dados suficientes ainda.</p>
                        )}
                    </CardContent>
                </Card>

                <div className="flex h-full flex-col gap-4">
                    <StatTile
                        className="flex-1"
                        label={anoAnterior && anoAtual ? `Rematrícula ${anoAnterior} → ${anoAtual}` : "Taxa de rematrícula"}
                        value={taxaRematricula ? `${taxaRematricula.taxa}%` : "—"}
                        icon={<Repeat className="h-5 w-5" />}
                        tone="success"
                    />
                    {taxaRematricula && (
                        <p className="px-1 text-xs text-[var(--text-muted)]">
                            {taxaRematricula.veteranos_matriculados} de {taxaRematricula.veteranos_esperados} veteranos já rematricularam (sem a 3ª série do Médio e as transferências)
                        </p>
                    )}
                    <StatTile className="flex-1" label={`Transferências ${anoAtual ?? ""}`.trim()} value={transferenciasAno ?? 0} icon={<ArrowLeftRight className="h-5 w-5" />} />
                </div>
            </div>

            <div className="space-y-4">
                <h2 className="text-lg">Lista de espera{anoNum ? ` ${anoNum}` : ""}</h2>
                {loadingStats ? (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                        <Skeleton className="h-24 w-full rounded-[var(--card-radius)]" />
                        <Skeleton className="h-24 w-full rounded-[var(--card-radius)]" />
                        <Skeleton className="h-24 w-full rounded-[var(--card-radius)]" />
                        <Skeleton className="h-24 w-full rounded-[var(--card-radius)]" />
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                        <StatTile label="Total na lista" value={totals.total} icon={<Users className="h-5 w-5" />} />
                        <StatTile label="Ativos" value={totals.ativos} icon={<UserCheck className="h-5 w-5" />} tone="success" />
                        <StatTile label="Inativos" value={totals.inativos} icon={<UserX className="h-5 w-5" />} tone="muted" />
                        <StatTile label="Turmas" value={totals.turmas} icon={<LayoutGrid className="h-5 w-5" />} />
                    </div>
                )}
                {!loadingStats && (statsTurma?.length ?? 0) === 0 && (
                    <Card>
                        <CardContent className="py-8 text-center text-sm text-[var(--text-muted)]">
                            Sem registros na lista de espera{anoNum ? ` em ${anoNum}` : ""}.
                        </CardContent>
                    </Card>
                )}
            </div>

            {isLoading && <Skeleton className="h-96 w-full rounded-[var(--card-radius)]" />}

            {!isLoading && (statsTurma?.length ?? 0) > 0 && (
                <>
                    <Card>
                        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
                            <CardTitle className="text-base">Ativos e Inativos por turma</CardTitle>
                            <Select value={ordemAtivos} onValueChange={(v) => setOrdemAtivos(v as OrdemAtivosInativos)}>
                                <SelectTrigger className="w-48"><SelectValue placeholder="Ordenar por" /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="sequencia">Sequência escolar</SelectItem>
                                    <SelectItem value="ativos">Mais ativos</SelectItem>
                                    <SelectItem value="inativos">Mais inativos</SelectItem>
                                </SelectContent>
                            </Select>
                        </CardHeader>
                        <CardContent>
                            <AtivosInativosPorTurmaChart data={statsTurma ?? []} ordenacao={ordemAtivos} />
                        </CardContent>
                    </Card>

                    <div className="grid gap-4 lg:grid-cols-2">
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">Ranking de turmas por ativos</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <RankingTurmasChart data={statsTurma ?? []} height={340} />
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">Tempo na lista</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <TempoNaListaChart data={tempoNaLista ?? []} />
                            </CardContent>
                        </Card>
                    </div>

                    <div className="grid gap-4 lg:grid-cols-2">
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">Escola de origem dos novatos</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <SimpleRankingChart data={porEscolaOrigem ?? []} />
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">Como os novatos conheceram a escola</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <SimpleRankingChart data={porComoConheceu ?? []} limit={6} />
                            </CardContent>
                        </Card>
                    </div>
                </>
            )}

            {!isLoading && (statsTurma?.length ?? 0) === 0 && (
                <Card>
                    <CardContent className="p-6 text-sm text-[var(--text-muted)]">
                        Nenhum registro encontrado para esses filtros.
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
