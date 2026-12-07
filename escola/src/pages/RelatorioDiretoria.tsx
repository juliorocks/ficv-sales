import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toPng } from "html-to-image";
import { Download, FileImage, Printer, RefreshCw, Users, UserPlus, Repeat, ArrowLeftRight, ClipboardList, Wallet, Percent } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { LogoIcon } from "@/components/LogoMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface RelatorioDados {
    anoAtual: number;
    anoAnterior: number | null;
    diaAtual: number;
    statusAtual: { efetivadas: number; pre: number };
    atual: { total: number; novatos: number };
    statusAntFim: { efetivadas: number; pre: number };
    anteriorFim: { total: number; novatos: number };
    veteranos: number;
    veteranosAntFim: number;
    anoFin: number;
    anoComp: number;
    fin: { alunos: number; ticket_medio: number | string | null; desconto_pct: number | string | null; pct_bolsa: number | string | null } | null;
    finComp: { alunos: number; ticket_medio: number | string | null; desconto_pct: number | string | null; pct_bolsa: number | string | null } | null;
    rematricula: { taxa: number | string; veteranos_matriculados: number; veteranos_esperados: number } | null;
    transferencias: number;
    listaAtiva: number;
    geradoEm: string;
    posicaoAtual?: boolean;
}

const NUM = new Intl.NumberFormat("pt-BR");
const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function variacao(atual: number, anterior: number): string {
    if (!anterior) return "—";
    const pct = ((atual - anterior) / anterior) * 100;
    return `${pct >= 0 ? "+" : ""}${pct.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

/** Variação com cor: verde (cresceu), vermelho (caiu), cinza (sem mudança). */
function variacaoTexto(atual: number, anterior: number, destaque = false): React.ReactNode {
    const texto = variacao(atual, anterior);
    const cor = !anterior || atual === anterior
        ? (destaque ? "text-[#cbd5e1]" : "text-[#64748b]")
        : atual > anterior
            ? (destaque ? "text-[#86efac]" : "text-[#15803d]")
            : (destaque ? "text-[#fca5a5]" : "text-[#b91c1c]");
    return <span className={`font-semibold ${cor}`}>{texto}</span>;
}

export default function RelatorioDiretoria() {
    const reportRef = useRef<HTMLDivElement>(null);
    const [exporting, setExporting] = useState(false);
    const queryClient = useQueryClient();
    const [geradoEm, setGeradoEm] = useState(() => new Date());
    const [atualizando, setAtualizando] = useState(false);
    // Data de referência do relatório ("" = hoje). Dá para escolher um dia anterior e ver a posição daquele dia.
    const hoje = geradoEm.toLocaleDateString("en-CA");
    const [dataRef, setDataRef] = useState("");
    const dataEfetiva = dataRef || hoje;
    const ehHoje = dataEfetiva >= hoje;

    // Recarrega todos os dados do relatório e registra a nova hora de geração.
    async function atualizarRelatorio() {
        setAtualizando(true);
        await queryClient.invalidateQueries({ queryKey: ["relatorio-comparativo"] });
        await queryClient.invalidateQueries({ queryKey: ["relatorio-rematricula"] });
        await queryClient.invalidateQueries({ queryKey: ["relatorio-status-dia"] });
        await queryClient.invalidateQueries({ queryKey: ["relatorio-financeiro"] });
        await queryClient.invalidateQueries({ queryKey: ["relatorio-transferencias"] });
        await queryClient.invalidateQueries({ queryKey: ["relatorio-lista-espera"] });
        setGeradoEm(new Date());
        setAtualizando(false);
    }

    const { data: comparativo, isLoading: loadingComparativo } = useQuery({
        queryKey: ["relatorio-comparativo"],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_matriculas_dia_sequencial");
            if (error) throw error;
            return data;
        },
    });

    const anos = useMemo(
        () => [...new Set((comparativo ?? []).map((r) => r.ano_letivo))].sort((a, b) => a - b),
        [comparativo],
    );
    const [anoSelecionado, setAnoSelecionado] = useState<number | null>(null);
    const anoAtual = anoSelecionado ?? anos[anos.length - 1] ?? null;
    const anoAnterior = anoAtual != null && anos.includes(anoAtual - 1) ? anoAtual - 1 : null;

    // Dia da campanha: hoje = último dia útil com matrícula; data escolhida = quantos dias úteis desde a abertura
    // (sábado e domingo contam como a sexta, a mesma regra do banco).
    const diaAtual = useMemo(() => {
        const linhas = (comparativo ?? []).filter((r) => r.ano_letivo === anoAtual);
        if (!linhas.length) return 0;
        if (ehHoje) return Math.max(...linhas.map((r) => r.dia_sequencial));
        const abertura = linhas.map((r) => r.dia).sort()[0];
        let n = 0;
        for (let d = new Date(abertura + "T12:00:00"); d.toLocaleDateString("en-CA") <= dataEfetiva; d.setDate(d.getDate() + 1)) {
            if (d.getDay() !== 0 && d.getDay() !== 6) n++;
        }
        return n;
    }, [comparativo, anoAtual, ehHoje, dataEfetiva]);

    // Soma acumulada até o mesmo dia da campanha, para cada ano (comparação justa).
    function acumulado(ano: number | null, ate: number) {
        const linhas = (comparativo ?? []).filter((r) => r.ano_letivo === ano && r.dia_sequencial <= ate);
        return {
            total: linhas.reduce((s, r) => s + Number(r.total), 0),
            novatos: linhas.reduce((s, r) => s + Number(r.novatos), 0),
        };
    }
    const atual = acumulado(anoAtual, diaAtual);

    // Efetivadas e pré-matrículas acumuladas até o mesmo dia da campanha.
    const { data: statusDia } = useQuery({
        queryKey: ["relatorio-status-dia"],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_matriculas_status_dia_sequencial");
            if (error) throw error;
            return data;
        },
    });
    function somaStatus(ano: number | null, ate: number) {
        const linhas = (statusDia ?? []).filter((r) => r.ano_letivo === ano && r.dia_sequencial <= ate);
        return {
            efetivadas: linhas.reduce((s, r) => s + Number(r.efetivadas), 0),
            pre: linhas.reduce((s, r) => s + Number(r.pre_matriculas), 0),
        };
    }
    const statusAtual = somaStatus(anoAtual, diaAtual);
    // Veteranos = efetivadas - novatos (pré-matrícula não conta), como no relatório da secretaria.
    const veteranos = statusAtual.efetivadas - atual.novatos;
    // Fechamento do ano anterior (todos os dias da campanha), para comparar com os totais da diretoria.
    const anteriorFim = acumulado(anoAnterior, Infinity);
    const statusAntFim = somaStatus(anoAnterior, Infinity);
    const veteranosAntFim = statusAntFim.efetivadas - anteriorFim.novatos;

    // Ticket médio e bolsas do ano selecionado, com o outro ano de mensalidade
    // (2026 <-> 2027) como comparativo. Contam as parcelas lançadas (pagas e pendentes).
    const anoFin = anoAtual ?? 2026;
    const anoComp = anoFin === 2027 ? 2026 : 2027;
    const { data: fin, isLoading: loadingFin } = useQuery({
        queryKey: ["relatorio-financeiro", anoFin],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_indicadores_mensalidade", { p_ano: anoFin });
            if (error) throw error;
            return data[0];
        },
    });
    const { data: finComp, isLoading: loadingFinComp } = useQuery({
        queryKey: ["relatorio-financeiro", anoComp],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_indicadores_mensalidade", { p_ano: anoComp });
            if (error) throw error;
            return data[0];
        },
    });
    const baseFin = (f?: { alunos: number } | null) =>
        f ? `${NUM.format(f.alunos)} alunos${f.alunos < 100 ? " (amostra pequena)" : ""}` : "";

    const { data: rematricula, isLoading: loadingRematricula } = useQuery({
        queryKey: ["relatorio-rematricula", anoAnterior, anoAtual, ehHoje ? null : dataEfetiva],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_taxa_rematricula", {
                p_ano_anterior: anoAnterior!,
                p_ano_atual: anoAtual!,
                p_ate: ehHoje ? undefined : dataEfetiva,
            });
            if (error) throw error;
            return data[0];
        },
        enabled: anoAnterior != null && anoAtual != null,
    });

    const { data: transferencias } = useQuery({
        queryKey: ["relatorio-transferencias", anoAtual],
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

    const { data: listaAtiva } = useQuery({
        queryKey: ["relatorio-lista-espera", anoAtual],
        queryFn: async () => {
            const { count, error } = await supabase
                .from("lista_espera")
                .select("*", { count: "exact", head: true })
                .eq("ano_letivo", anoAtual!)
                .eq("status", "Ativo");
            if (error) throw error;
            return count ?? 0;
        },
        enabled: anoAtual != null,
    });

    // Histórico: cada dia gera uma "foto" do relatório (a última do dia vale). Dá para reabrir dias anteriores.
    // A tabela é nova e ainda não está nos tipos gerados do Supabase.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sb = supabase as unknown as { from: (t: string) => any };
    const { data: snapshots } = useQuery({
        queryKey: ["relatorio-snapshots"],
        queryFn: async () => {
            const { data, error } = await sb.from("relatorio_snapshots").select("id, ano_letivo, dia, gerado_em, dados").order("dia", { ascending: false });
            if (error) throw error;
            return data as { id: string; ano_letivo: number; dia: string; gerado_em: string; dados: RelatorioDados }[];
        },
    });

    const carregando = loadingComparativo || loadingRematricula || loadingFin || loadingFinComp;

    // Foto gravada do dia escolhido (se houver): traz ticket, bolsas, lista de espera e transferências daquele dia,
    // que dependem do estado do Sponte e não dá para reconstruir depois.
    const fotoDoDia = !ehHoje ? (snapshots ?? []).find((x) => x.ano_letivo === anoAtual && x.dia === dataEfetiva)?.dados : undefined;
    const vivo: RelatorioDados | null =
        anoAtual == null
            ? null
            : {
                  anoAtual, anoAnterior, diaAtual, statusAtual, atual, statusAntFim, anteriorFim, veteranos, veteranosAntFim,
                  anoFin, anoComp,
                  fin: fotoDoDia ? fotoDoDia.fin : fin ?? null,
                  finComp: fotoDoDia ? fotoDoDia.finComp : finComp ?? null,
                  rematricula: rematricula ?? null,
                  transferencias: fotoDoDia ? fotoDoDia.transferencias : transferencias ?? 0,
                  listaAtiva: fotoDoDia ? fotoDoDia.listaAtiva : listaAtiva ?? 0,
                  geradoEm: geradoEm.toISOString(),
                  posicaoAtual: !ehHoje && !fotoDoDia,
              };

    // Salva a foto de hoje quando o relatório ao vivo termina de carregar (e a cada "Atualizar").
    const ultimoSalvo = useRef<string>("");
    useEffect(() => {
        if (!ehHoje || carregando || !vivo || statusDia == null || transferencias == null || listaAtiva == null) return;
        const chave = `${vivo.anoAtual}-${geradoEm.getTime()}`;
        if (ultimoSalvo.current === chave) return;
        ultimoSalvo.current = chave;
        void sb
            .from("relatorio_snapshots")
            .upsert(
                { ano_letivo: vivo.anoAtual, dia: geradoEm.toLocaleDateString("en-CA"), gerado_em: geradoEm.toISOString(), dados: vivo },
                { onConflict: "ano_letivo,dia" },
            )
            .then(() => queryClient.invalidateQueries({ queryKey: ["relatorio-snapshots"] }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [carregando, statusDia, transferencias, listaAtiva, geradoEm, anoAtual, ehHoje]);

    const v: RelatorioDados | null = vivo;

    async function salvarPng() {
        if (!reportRef.current) return;
        setExporting(true);
        try {
            // skipFonts: as fontes vêm do Google Fonts (CSS cross-origin) e o navegador
            // não deixa a biblioteca ler essas regras; o PNG usa a fonte do sistema.
            // Largura fixa da folha: em janela estreita o elemento fica menor que o conteúdo e o PNG saía cortado.
            const el = reportRef.current;
            const dataUrl = await toPng(el, {
                width: 794,
                height: el.scrollHeight,
                style: { width: "794px", maxWidth: "794px", margin: "0", transform: "none" },
                pixelRatio: 2,
                backgroundColor: "#ffffff",
                cacheBust: true,
                skipFonts: true,
            });
            const link = document.createElement("a");
            link.download = `relatorio-matriculas-${anoAtual}-${dataEfetiva}.png`;
            link.href = dataUrl;
            link.click();
        } finally {
            setExporting(false);
        }
    }

    return (
        <div className="mx-auto max-w-4xl space-y-5">
            <div className="no-print flex flex-col gap-3">
                <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">Diretoria</p>
                    <h1 className="mt-1 text-2xl">Relatório executivo</h1>
                    <p className="mt-1 text-sm text-[var(--text-muted)]">Resumo de uma página, pronto para salvar ou enviar.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 [&>*]:shrink-0">
                    <Select value={anoAtual != null ? String(anoAtual) : undefined} onValueChange={(val) => setAnoSelecionado(Number(val))}>
                        <SelectTrigger className="w-32"><SelectValue placeholder="Ano" /></SelectTrigger>
                        <SelectContent>
                            {anos.map((a) => (
                                <SelectItem key={a} value={String(a)}>{a}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Input
                        type="date"
                        className="w-40"
                        value={dataEfetiva}
                        max={hoje}
                        onChange={(e) => setDataRef(e.target.value && e.target.value < hoje ? e.target.value : "")}
                        aria-label="Data do relatório"
                    />
                    <Button variant="outline" className="rounded-full" onClick={() => { setDataRef(""); void atualizarRelatorio(); }} disabled={atualizando}>
                        <RefreshCw className={`h-4 w-4 ${atualizando ? "animate-spin" : ""}`} />
                        Atualizar
                    </Button>
                    <Button variant="outline" className="rounded-full" onClick={() => window.print()}>
                        <Printer className="h-4 w-4" />
                        Imprimir / PDF
                    </Button>
                    <Button className="rounded-full" onClick={salvarPng} disabled={exporting || carregando}>
                        <FileImage className="h-4 w-4" />
                        Salvar PNG
                    </Button>
                </div>
            </div>

            {carregando && <Skeleton className="h-[640px] w-full rounded-xl" />}

            {!carregando && v != null && (
                <div
                    ref={reportRef}
                    className="report-sheet mx-auto overflow-hidden rounded-xl bg-white text-[#0f172a] shadow-[var(--card-shadow)]"
                    style={{ width: "100%", maxWidth: 794 }}
                >
                    {/* Cabeçalho */}
                    <div className="flex items-center justify-between bg-[#14213d] px-8 py-6 text-white">
                        <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-[#f5b031]">Cidade Viva Academy</p>
                            <h2 className="mt-1 font-display text-3xl font-semibold text-[#f5b031]">Relatório {v.anoAtual}</h2>
                            <p className="text-sm text-white/80">Matrículas e rematrículas</p>
                        </div>
                        <div className="flex flex-col items-center gap-1">
                            <LogoIcon className="h-12 w-16" />
                            <span className="text-[10px] uppercase tracking-wider text-white/70">
                                {ehHoje ? <>Gerado em {geradoEm.toLocaleDateString("pt-BR")} às {geradoEm.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</> : <>Posição em {new Date(dataEfetiva + "T12:00:00").toLocaleDateString("pt-BR")}</>}
                            </span>
                        </div>
                    </div>

                    <div className="space-y-6 px-8 py-6">
                        <p className="text-sm text-[#475569]">
                            Situação até o <strong className="text-[#0f172a]">{v.diaAtual}º dia útil</strong> da campanha de {v.anoAtual}
                            {v.anoAnterior != null && <>, comparada ao fechamento de {v.anoAnterior}</>}.
                        </p>
                        {v.posicaoAtual && (
                            <p className="-mt-3 text-xs text-[#b45309]">
                                Efetivadas, novatos, veteranos e índice de rematrícula são da data escolhida. Ticket médio, bolsas, lista de espera e transferências mostram a posição atual (não há foto gravada desse dia).
                            </p>
                        )}

                        {/* Indicadores principais */}
                        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                            <Kpi icon={<Users className="h-4 w-4" />} label="Efetivadas" valor={NUM.format(v.statusAtual.efetivadas)} sub={v.anoAnterior != null ? <>{variacaoTexto(v.statusAtual.efetivadas, v.statusAntFim.efetivadas, true)} vs {v.anoAnterior}</> : undefined} destaque />
                            <Kpi icon={<ClipboardList className="h-4 w-4" />} label="Pré-matrícula" valor={NUM.format(v.statusAtual.pre)} sub={v.anoAnterior != null ? <>{variacaoTexto(v.statusAtual.pre, v.statusAntFim.pre)} vs {v.anoAnterior}</> : undefined} />
                            <Kpi icon={<UserPlus className="h-4 w-4" />} label="Novatos" valor={NUM.format(v.atual.novatos)} sub={v.anoAnterior != null ? <>{variacaoTexto(v.atual.novatos, v.anteriorFim.novatos)} vs {v.anoAnterior}</> : undefined} />
                            <Kpi icon={<Repeat className="h-4 w-4" />} label="Índice de rematrícula" valor={v.rematricula ? `${v.rematricula.taxa}%` : "—"} sub={v.rematricula ? `${NUM.format(v.rematricula.veteranos_matriculados)} de ${NUM.format(v.rematricula.veteranos_esperados)} veteranos` : undefined} />
                        </div>

                        {/* Financeiro (base 2026) */}
                        <div className="grid grid-cols-2 gap-3">
                            <Kpi icon={<Wallet className="h-4 w-4" />} label={`Ticket médio ${v.anoFin}`} valor={v.fin?.ticket_medio != null ? BRL.format(Number(v.fin.ticket_medio)) : "—"} sub={v.fin ? <>{baseFin(fin)}{v.finComp?.ticket_medio != null && <> · {v.anoComp}: {BRL.format(Number(v.finComp.ticket_medio))} ({baseFin(v.finComp)})</>}</> : undefined} />
                            <Kpi icon={<Percent className="h-4 w-4" />} label={`Desconto médio em bolsas ${v.anoFin}`} valor={v.fin?.desconto_pct != null ? `${String(v.fin.desconto_pct).replace(".", ",")}%` : "—"} sub={v.fin ? <>{v.fin.pct_bolsa != null && <>{String(v.fin.pct_bolsa).replace(".", ",")}% dos alunos com bolsa</>}{v.finComp?.desconto_pct != null && <> · {v.anoComp}: {String(v.finComp.desconto_pct).replace(".", ",")}%</>}</> : undefined} />
                        </div>

                        {/* Comparativo */}
                        {v.anoAnterior != null && (
                            <div>
                                <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[#14213d]">Comparativo com {v.anoAnterior}</h3>
                                <table className="w-full border-collapse text-sm">
                                    <thead>
                                        <tr className="border-b border-[#e2e8f0] text-left text-[#64748b]">
                                            <th className="py-2 font-medium">Indicador</th>
                                            <th className="py-2 text-right font-medium">{v.anoAnterior}</th>
                                            <th className="py-2 text-right font-medium">{v.anoAtual}</th>
                                            <th className="py-2 text-right font-medium">Variação</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <LinhaComp label="Efetivadas" a={v.statusAntFim.efetivadas} b={v.statusAtual.efetivadas} />
                                        <LinhaComp label="Pré-matrícula" a={v.statusAntFim.pre} b={v.statusAtual.pre} />
                                        <LinhaComp label="Novatos" a={v.anteriorFim.novatos} b={v.atual.novatos} />
                                        <LinhaComp label="Veteranos" a={v.veteranosAntFim} b={v.veteranos} />
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {/* Operação */}
                        <div className="grid grid-cols-3 gap-3">
                            <div className="rounded-lg border border-[#e2e8f0] p-4">
                                <div className="flex items-center gap-2 text-[#64748b]">
                                    <ClipboardList className="h-4 w-4" />
                                    <span className="text-xs uppercase tracking-wider">Lista de espera ativa</span>
                                </div>
                                <p className="mt-1 text-2xl font-semibold">{NUM.format(v.listaAtiva ?? 0)}</p>
                            </div>
                            <div className="rounded-lg border border-[#e2e8f0] p-4">
                                <div className="flex items-center gap-2 text-[#64748b]">
                                    <ArrowLeftRight className="h-4 w-4" />
                                    <span className="text-xs uppercase tracking-wider">Transferências</span>
                                </div>
                                <p className="mt-1 text-2xl font-semibold">{NUM.format(v.transferencias ?? 0)}</p>
                                <p className="text-xs text-[#64748b]">solicitadas no ano</p>
                            </div>
                            <div className="rounded-lg border border-[#e2e8f0] p-4">
                                <div className="flex items-center gap-2 text-[#64748b]">
                                    <Repeat className="h-4 w-4" />
                                    <span className="text-xs uppercase tracking-wider">Veteranos rematriculados</span>
                                </div>
                                <p className="mt-1 text-2xl font-semibold">{NUM.format(veteranos)}</p>
                            </div>
                        </div>
                    </div>

                    <div className="border-t border-[#e2e8f0] px-8 py-3 text-[11px] text-[#64748b]">
                        Fonte: Sponte (matrículas e turmas sincronizadas) e Connect Academy (lista de espera e transferências).
                        Novato = aluno com matrícula presencial (tipo "Matrícula" no Sponte) em turma regular (fora Línguas e Integral). Cada aluno conta uma vez no ano. Índice de rematrícula = veteranos vigentes
                        do ano anterior (sem a 3ª série do Ensino Médio, que conclui a escola) com matrícula no ano atual. Ticket médio = valor contratado das mensalidades lançadas no ano, já com a bolsa (pagas e pendentes) ÷ meses
                        (o pagamento antecipado do ano conta os meses do próprio contrato).
                    </div>
                </div>
            )}

            {!carregando && v == null && (
                <p className="py-12 text-center text-sm text-[var(--text-muted)]">Ainda não há matrículas sincronizadas para gerar o relatório.</p>
            )}

            <p className="no-print text-xs text-[var(--text-muted)]">
                Para salvar em PDF, escolha “Salvar como PDF” na janela de impressão.
                <Download className="mx-1 inline h-3 w-3" />
                O PNG sai com a mesma formatação da tela.
            </p>
        </div>
    );
}

function Kpi({ icon, label, valor, sub, destaque }: { icon: React.ReactNode; label: string; valor: string; sub?: React.ReactNode; destaque?: boolean }) {
    return (
        <div className={`flex h-full flex-col rounded-lg border p-4 ${destaque ? "border-[#14213d] bg-[#14213d] text-white" : "border-[#e2e8f0]"}`}>
            {/* Altura fixa para o rótulo (que pode quebrar em 2 linhas), mantendo os valores alinhados */}
            <div className={`flex min-h-[2.5rem] items-start gap-2 ${destaque ? "text-[#f5b031]" : "text-[#64748b]"}`}>
                <span className="mt-0.5 shrink-0">{icon}</span>
                <span className="text-[10px] font-semibold uppercase leading-tight tracking-wider">{label}</span>
            </div>
            <p className="mt-2 text-2xl font-semibold leading-none">{valor}</p>
            <p className={`mt-auto pt-1.5 text-xs ${destaque ? "text-white/70" : "text-[#64748b]"}`}>{sub ?? " "}</p>
        </div>
    );
}

function LinhaComp({ label, a, b }: { label: string; a: number; b: number }) {
    return (
        <tr className="border-b border-[#f1f5f9]">
            <td className="py-2">{label}</td>
            <td className="py-2 text-right">{NUM.format(a)}</td>
            <td className="py-2 text-right font-semibold">{NUM.format(b)}</td>
            <td className="py-2 text-right">{variacaoTexto(b, a)}</td>
        </tr>
    );
}
