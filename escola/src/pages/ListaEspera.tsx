import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Star, Trash2, Search, CheckCircle2, XCircle, HelpCircle, ClipboardList, UserCheck, UserX } from "lucide-react";
import { StatTile } from "@/components/charts/StatTile";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { canDeleteRecords } from "@/lib/roles";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";
import { MultiSelect } from "@/components/ui/multi-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { InlineSelect } from "@/components/ui/inline-select";
import { ListaEsperaDialog } from "@/components/lista-espera/ListaEsperaDialog";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useSponteEnrichment } from "@/hooks/useSponteEnrichment";
import { SERIES, STATUS_LISTA, TURNOS, CONTATO_STATUS, PRIORIDADES } from "@/lib/lista-espera-options";
import type { ListaEspera as ListaEsperaRow } from "@/types/database";

const PAGE_SIZE = 25;

/** Destaque visual da prioridade na linha: nada para "Não tem prioridade", vermelho para a suprema,
 *  amarelo para as prioridades reais e cinza para os registros de mudança de turma já resolvidos. */
function prioridadeBadge(prioridade: string | null): { className: string; icone: boolean } | null {
    if (!prioridade || prioridade === "Não tem prioridade") return null;
    if (prioridade === "PRIORIDADE SUPREMA") return { className: "border-transparent bg-[#FEE2E2] text-[#991B1B]", icone: true };
    if (prioridade === "Mudança de turma realizada" || prioridade === "Desistência de mudança de turma")
        return { className: "border-transparent bg-[#F1F5F9] text-[#475569]", icone: false };
    return { className: "border-transparent bg-[#FEF3C7] text-[#92400E]", icone: true };
}

export default function ListaEspera() {
    const { profile } = useAuth();
    const queryClient = useQueryClient();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    // Cada filtro aceita várias opções marcadas ao mesmo tempo (vazio = sem filtro).
    const [anoLetivo, setAnoLetivo] = useState<string[]>([]);
    const [serie, setSerie] = useState<string[]>([]);
    const [status, setStatus] = useState<string[]>([]);
    const [matriculadosOnly, setMatriculadosOnly] = useState(false);
    const [turno, setTurno] = useState<string[]>([]);
    const [prioridade, setPrioridade] = useState<string[]>([]);
    const [ordem, setOrdem] = useState<"recentes" | "antigos">("recentes");
    const debouncedSearch = useDebouncedValue(search, 300);

    const { data: anosLetivos } = useQuery({
        queryKey: ["lista-espera-anos"],
        queryFn: async () => {
            // O select simples trunca em 1000 linhas e só trazia 2027; pega o menor e o maior ano
            // e confere cada um no intervalo.
            const [min, max] = await Promise.all([
                supabase.from("lista_espera").select("ano_letivo").order("ano_letivo", { ascending: true }).limit(1),
                supabase.from("lista_espera").select("ano_letivo").order("ano_letivo", { ascending: false }).limit(1),
            ]);
            if (min.error) throw min.error;
            if (max.error) throw max.error;
            if (!min.data?.length || !max.data?.length) return [] as number[];
            const anos: number[] = [];
            for (let a = min.data[0].ano_letivo; a <= max.data[0].ano_letivo; a++) anos.push(a);
            return anos;
        },
    });

    // Cards de resumo: contagens com os mesmos filtros de ano, série e turno.
    const { data: resumo } = useQuery({
        queryKey: ["lista-espera-resumo", anoLetivo, serie, turno, prioridade],
        queryFn: async () => {
            const base = () => {
                let q = supabase.from("lista_espera").select("*", { count: "exact", head: true });
                if (anoLetivo.length) q = q.in("ano_letivo", anoLetivo.map(Number));
                if (serie.length) q = q.in("serie", serie);
                if (turno.length) q = q.in("turno", turno);
                if (prioridade.length) q = q.in("prioridade", prioridade);
                return q;
            };
            const [total, ativos, inativos, matriculados] = await Promise.all([
                base(),
                base().eq("status", "Ativo"),
                base().eq("status", "Inativo"),
                base().eq("contato_status", "Contatado e matriculado"),
            ]);
            for (const r of [total, ativos, inativos, matriculados]) if (r.error) throw r.error;
            return {
                total: total.count ?? 0,
                ativos: ativos.count ?? 0,
                inativos: inativos.count ?? 0,
                matriculados: matriculados.count ?? 0,
            };
        },
    });

    const { data, isLoading } = useQuery({
        queryKey: ["lista-espera", page, debouncedSearch, anoLetivo, serie, status, matriculadosOnly, turno, prioridade, ordem],
        queryFn: async () => {
            let query = supabase
                .from("lista_espera")
                .select("*", { count: "exact" })
                .order("data_entrada", { ascending: ordem === "antigos" })
                .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

            if (anoLetivo.length) query = query.in("ano_letivo", anoLetivo.map(Number));
            if (serie.length) query = query.in("serie", serie);
            if (status.length) query = query.in("status", status);
            if (matriculadosOnly) query = query.eq("contato_status", "Contatado e matriculado");
            if (turno.length) query = query.in("turno", turno);
            if (prioridade.length) query = query.in("prioridade", prioridade);
            if (debouncedSearch.trim()) {
                // Busca em vários campos; vírgulas e parênteses são sintaxe do filtro .or(), então saem do termo.
                const termo = debouncedSearch.trim().replace(/[,()*%\\]/g, " ").replace(/\s+/g, " ").trim();
                const digitos = termo.replace(/\D/g, "");
                if (termo) {
                    const campos = ["nome_aluno", "nome_responsavel", "email", "observacoes", "escola_origem", "adicionado_por", "telefone"];
                    const filtros = campos.map((c) => `${c}.ilike.%${termo}%`);
                    // Telefone é guardado só com números: "(83) 9963-6284" também acha "83996336284".
                    if (digitos.length >= 3 && digitos !== termo) filtros.push(`telefone.ilike.%${digitos}%`);
                    query = query.or(filtros.join(","));
                }
            }

            const { data: rows, error, count } = await query;
            if (error) throw error;
            return { rows: rows as ListaEsperaRow[], count: count ?? 0 };
        },
    });

    const alunoIds = useMemo(
        () => (data?.rows ?? []).map((r) => r.sponte_aluno_id).filter((id): id is number => id != null),
        [data],
    );
    const { data: sponteSignals } = useSponteEnrichment(alunoIds);

    const invalidate = () => {
        queryClient.invalidateQueries({ queryKey: ["lista-espera"] });
        queryClient.invalidateQueries({ queryKey: ["lista-espera-anos"] });
    };

    // Edição direta na tabela (Status / Contato), sem abrir o dialog.
    async function updateCampo(row: ListaEsperaRow, patch: Partial<Pick<ListaEsperaRow, "status" | "contato_status">>) {
        const { error } = await supabase.from("lista_espera").update(patch).eq("id", row.id);
        if (error) {
            toast.error("Não foi possível atualizar", { description: error.message });
            return;
        }
        invalidate();
    }

    // Cards de resumo viram filtros: Na lista limpa o status; Ativos/Inativos usam o status;
    // Matriculados filtra pelo estágio de contato.
    const cardAtivo = matriculadosOnly
        ? "matriculados"
        : status.length === 1 && status[0] === "Ativo"
          ? "ativos"
          : status.length === 1 && status[0] === "Inativo"
            ? "inativos"
            : status.length === 0
              ? "todos"
              : null;

    function aplicarCard(card: "todos" | "ativos" | "inativos" | "matriculados") {
        setMatriculadosOnly(card === "matriculados");
        setStatus(card === "ativos" ? ["Ativo"] : card === "inativos" ? ["Inativo"] : []);
        setPage(1);
    }

    const filtrosAtivos =
        search.trim() !== "" ||
        anoLetivo.length > 0 ||
        serie.length > 0 ||
        status.length > 0 ||
        turno.length > 0 ||
        prioridade.length > 0 ||
        matriculadosOnly;

    function limparFiltros() {
        setSearch("");
        setAnoLetivo([]);
        setSerie([]);
        setStatus([]);
        setTurno([]);
        setPrioridade([]);
        setMatriculadosOnly(false);
        setPage(1);
    }

    function resetFilters(setter: (v: string[]) => void) {
        return (v: string[]) => {
            setter(v);
            setPage(1);
        };
    }

    async function handleDelete(row: ListaEsperaRow) {
        if (!confirm(`Remover "${row.nome_aluno}" da lista de espera?`)) return;
        const { error } = await supabase.from("lista_espera").delete().eq("id", row.id);
        if (error) {
            toast.error("Não foi possível remover", { description: error.message });
            return;
        }
        toast.success("Removido da lista");
        invalidate();
    }

    return (
        <div className="mx-auto max-w-6xl space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">Matrículas</p>
                    <h1 className="mt-1 text-2xl">Lista de Espera</h1>
                    <p className="mt-1 text-sm text-[var(--text-muted)]">
                        Quem está esperando vaga, em qual turma e em que estágio do contato.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Link to="/matriculas/lista-espera/novo" className={buttonVariants({ variant: "outline", className: "rounded-full" })}>
                        Formulário de inscrição
                    </Link>
                    <ListaEsperaDialog onSaved={invalidate} />
                </div>
            </div>

            <div className="space-y-2">
                <div className="relative w-full">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                    <Input
                        className="pl-9"
                        placeholder="Buscar por aluno, responsável, telefone, e-mail, observação..."
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(1);
                        }}
                    />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                <MultiSelect label="Todos os anos" className="w-40" options={(anosLetivos ?? []).map(String)} value={anoLetivo} onChange={resetFilters(setAnoLetivo)} />
                <MultiSelect label="Todas as turmas" className="w-48" options={SERIES} value={serie} onChange={resetFilters(setSerie)} />
                <MultiSelect label="Status" className="w-36" options={STATUS_LISTA} value={status} onChange={(v) => { setMatriculadosOnly(false); resetFilters(setStatus)(v); }} />
                <MultiSelect label="Turno" className="w-36" options={TURNOS} value={turno} onChange={resetFilters(setTurno)} />
                <MultiSelect label="Prioridade" className="w-56" options={PRIORIDADES} value={prioridade} onChange={resetFilters(setPrioridade)} />
                {filtrosAtivos && (
                    <Button variant="ghost" size="sm" className="rounded-full" onClick={limparFiltros}>
                        <XCircle className="mr-1 h-4 w-4" /> Limpar filtros
                    </Button>
                )}
                <Select value={ordem} onValueChange={(v) => { setOrdem(v as "recentes" | "antigos"); setPage(1); }}>
                    <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="recentes">Mais recentes</SelectItem>
                        <SelectItem value="antigos">Mais antigos</SelectItem>
                    </SelectContent>
                </Select>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                <StatTile label="Na lista" value={resumo?.total ?? 0} icon={<ClipboardList className="h-5 w-5" />} onClick={() => aplicarCard("todos")} active={cardAtivo === "todos"} />
                <StatTile label="Ativos" value={resumo?.ativos ?? 0} icon={<UserCheck className="h-5 w-5" />} tone="success" onClick={() => aplicarCard("ativos")} active={cardAtivo === "ativos"} />
                <StatTile label="Inativos" value={resumo?.inativos ?? 0} icon={<UserX className="h-5 w-5" />} tone="muted" onClick={() => aplicarCard("inativos")} active={cardAtivo === "inativos"} />
                <StatTile label="Matriculados" value={resumo?.matriculados ?? 0} icon={<CheckCircle2 className="h-5 w-5" />} tone="success" onClick={() => aplicarCard("matriculados")} active={cardAtivo === "matriculados"} />
            </div>

            {isLoading && <Skeleton className="h-96 w-full rounded-[var(--card-radius)]" />}

            {data && (
                <div className="overflow-hidden rounded-[var(--card-radius)] bg-card shadow-[var(--card-shadow)]">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Aluno</TableHead>
                                <TableHead>Turma pretendida</TableHead>
                                <TableHead>Responsável</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Contato</TableHead>
                                <TableHead>Sponte</TableHead>
                                <TableHead className="text-right">Ações</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {data.rows.map((row) => {
                                const signal = row.sponte_aluno_id != null ? sponteSignals?.get(row.sponte_aluno_id) : undefined;
                                return (
                                    <TableRow key={row.id}>
                                        <TableCell>
                                            <p className="font-medium text-[var(--text-main)]">{row.nome_aluno}</p>
                                            <p className="text-xs text-[var(--text-muted)]">
                                                {row.ano_letivo} · entrou em {new Date(row.data_entrada + "T12:00:00").toLocaleDateString("pt-BR")}
                                            </p>
                                            {(() => {
                                                const b = prioridadeBadge(row.prioridade);
                                                return b ? (
                                                    <Badge className={`mt-1 gap-1 ${b.className}`}>
                                                        {b.icone && <Star className="h-3 w-3 fill-current" />}
                                                        {row.prioridade}
                                                    </Badge>
                                                ) : null;
                                            })()}
                                        </TableCell>
                                        <TableCell>
                                            <p className="text-sm">{row.serie}</p>
                                            <p className="text-xs text-[var(--text-muted)]">{row.turno}</p>
                                        </TableCell>
                                        <TableCell>
                                            <p className="text-sm">{row.nome_responsavel || "—"}</p>
                                            <p className="text-xs text-[var(--text-muted)]">{row.telefone || "—"}</p>
                                        </TableCell>
                                        <TableCell>
                                            <InlineSelect
                                                value={row.status}
                                                options={STATUS_LISTA}
                                                tom={(v) => (v === "Ativo" ? "success" : "destructive")}
                                                onChange={(v) => v && updateCampo(row, { status: v })}
                                                className="w-28"
                                            />
                                        </TableCell>
                                        <TableCell>
                                            <InlineSelect
                                                value={row.contato_status}
                                                options={CONTATO_STATUS}
                                                onChange={(v) => v && updateCampo(row, { contato_status: v })}
                                                className="w-56"
                                            />
                                        </TableCell>
                                        <TableCell>
                                            {row.sponte_aluno_id == null ? (
                                                <span className="text-xs text-[var(--text-muted)]">Não vinculado</span>
                                            ) : !signal ? (
                                                <HelpCircle className="h-4 w-4 text-[var(--text-muted)]" />
                                            ) : (
                                                <div className="flex items-center gap-1.5 text-xs">
                                                    {signal.matriculado ? (
                                                        <span className="flex items-center gap-1 text-[#166534]">
                                                            <CheckCircle2 className="h-3.5 w-3.5" /> Matriculado
                                                        </span>
                                                    ) : null}
                                                    {signal.financeiro === "inadimplente" && (
                                                        <span className="flex items-center gap-1 text-destructive">
                                                            <XCircle className="h-3.5 w-3.5" /> Inadimplente
                                                        </span>
                                                    )}
                                                    {signal.financeiro === "adimplente" && (
                                                        <span className="text-[var(--text-muted)]">Adimplente</span>
                                                    )}
                                                </div>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-1">
                                                <ListaEsperaDialog entry={row} onSaved={invalidate} />
                                                {canDeleteRecords(profile?.role) && (
                                                    <Button size="icon" variant="ghost" title="Remover" onClick={() => handleDelete(row)}>
                                                        <Trash2 className="h-4 w-4 text-destructive" />
                                                    </Button>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                    <Pagination page={page} pageSize={PAGE_SIZE} total={data.count} onPageChange={setPage} />
                </div>
            )}
        </div>
    );
}
