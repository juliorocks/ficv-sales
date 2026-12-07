import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Pencil, Trash2, UserPlus, CalendarPlus, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { canDeleteRecords } from "@/lib/roles";
import { caminhoLinkAgendamento, urlAbsoluta } from "@/lib/agenda";
import { gerarConviteResponsavel } from "@/lib/responsaveis-acesso";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";
import { ResponsavelDialog } from "@/components/responsaveis/ResponsavelDialog";
import { AcessoDialog, type RegistroAcesso } from "@/components/responsaveis/AcessoDialog";
import type { Responsavel } from "@/types/database";

const PAGE_SIZE = 25;

interface AcessoAtual {
    titulo: string;
    descricao: string;
    url: string;
    expiraEm: string;
    registro: RegistroAcesso;
    incluiAgendamento: boolean | null;
}

export default function Responsaveis() {
    const { profile } = useAuth();
    const queryClient = useQueryClient();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const debouncedSearch = useDebouncedValue(search, 300);
    const [dialogAberto, setDialogAberto] = useState(false);
    const [editando, setEditando] = useState<Responsavel | null>(null);
    const [acesso, setAcesso] = useState<AcessoAtual | null>(null);
    const [gerando, setGerando] = useState<string | null>(null);

    const { data, isLoading } = useQuery({
        queryKey: ["responsaveis", page, debouncedSearch],
        queryFn: async () => {
            let query = supabase
                .from("responsaveis")
                .select("*", { count: "exact" })
                .order("nome", { ascending: true })
                .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
            const termo = debouncedSearch.trim();
            if (termo) query = query.or(`nome.ilike.%${termo}%,email.ilike.%${termo}%,alunos.ilike.%${termo}%`);

            const { data: rows, error, count } = await query;
            if (error) throw error;
            return { rows: rows as Responsavel[], count: count ?? 0 };
        },
    });

    function abrirNovo() {
        setEditando(null);
        setDialogAberto(true);
    }

    function abrirEdicao(r: Responsavel) {
        setEditando(r);
        setDialogAberto(true);
    }

    async function gerarConvite(r: Responsavel, tipo: "criar_conta" | "redefinir_senha") {
        setGerando(`convite-${r.id}`);
        try {
            const acesso = await gerarConviteResponsavel(r.id, tipo);
            const criar = tipo === "criar_conta";
            setAcesso({
                titulo: criar ? "Link de acesso ao portal" : "Link para redefinir a senha",
                descricao: criar
                    ? `Envie este link para ${r.nome}. A pessoa define a senha e entra no portal, onde aparecem os agendamentos.`
                    : `Envie este link para ${r.nome}. A pessoa escolhe uma nova senha e entra no portal.`,
                url: acesso.url,
                expiraEm: acesso.expiraEm,
                registro: { tabela: "convites_responsavel", id: acesso.id },
                incluiAgendamento: criar ? acesso.geraLinkAgendamento : null,
            });
        } catch (err) {
            toast.error("Não foi possível gerar o link", { description: (err as Error).message });
        } finally {
            setGerando(null);
        }
    }

    async function gerarLinkAgendamento(r: Responsavel) {
        setGerando(`link-${r.id}`);
        const { data: link, error } = await supabase
            .from("links_agendamento")
            .insert({ responsavel_id: r.id })
            .select("id, token, expira_em")
            .single();
        setGerando(null);
        if (error) {
            toast.error("Não foi possível gerar o link", { description: error.message });
            return;
        }
        setAcesso({
            titulo: "Link de agendamento",
            descricao: `${r.nome} tem 36 horas para escolher o horário. Depois disso o link expira e a vaga volta para a fila.`,
            url: urlAbsoluta(caminhoLinkAgendamento(link.token)),
            expiraEm: link.expira_em,
            registro: { tabela: "links_agendamento", id: link.id },
            incluiAgendamento: null,
        });
        queryClient.invalidateQueries({ queryKey: ["responsaveis"] });
    }

    async function excluir(r: Responsavel) {
        if (!window.confirm(`Excluir ${r.nome}? Os agendamentos dele também serão removidos.`)) return;
        const { error } = await supabase.from("responsaveis").delete().eq("id", r.id);
        if (error) {
            toast.error("Não foi possível excluir", { description: error.message });
            return;
        }
        toast.success("Responsável excluído");
        queryClient.invalidateQueries({ queryKey: ["responsaveis"] });
    }

    const rows = data?.rows ?? [];

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">Agenda</p>
                    <h1 className="font-display text-2xl font-semibold text-[var(--text-main)]">Responsáveis</h1>
                    <p className="text-sm text-[var(--text-muted)]">Pais e responsáveis que agendam visitas e reuniões.</p>
                </div>
                <Button onClick={abrirNovo} className="rounded-full">
                    <Plus className="h-4 w-4" /> Novo responsável
                </Button>
            </div>

            <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <Input
                    className="pl-9"
                    placeholder="Buscar por nome, e-mail ou aluno..."
                    value={search}
                    onChange={(e) => {
                        setSearch(e.target.value);
                        setPage(1);
                    }}
                />
            </div>

            <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-card)]">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Responsável</TableHead>
                            <TableHead>Contato</TableHead>
                            <TableHead>Alunos</TableHead>
                            <TableHead>Conta</TableHead>
                            <TableHead className="text-right">Acessos</TableHead>
                            <TableHead className="w-24 text-right">Ações</TableHead>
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
                                    Nenhum responsável cadastrado ainda.
                                </TableCell>
                            </TableRow>
                        )}
                        {rows.map((r) => {
                            const temConta = r.user_id != null;
                            return (
                                <TableRow key={r.id}>
                                    <TableCell>
                                        <p className="font-medium">{r.nome}</p>
                                        {r.observacoes && <p className="text-xs text-[var(--text-muted)]">{r.observacoes}</p>}
                                    </TableCell>
                                    <TableCell>
                                        <p className="text-sm">{r.email}</p>
                                        <p className="text-xs text-[var(--text-muted)]">{r.telefone ?? "—"}</p>
                                    </TableCell>
                                    <TableCell className="max-w-[220px] text-sm">{r.alunos ?? "—"}</TableCell>
                                    <TableCell>
                                        {temConta ? <Badge variant="default">Conta criada</Badge> : <Badge variant="secondary">Sem conta</Badge>}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex justify-end gap-2">
                                            {!temConta && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="rounded-full"
                                                    disabled={gerando === `convite-${r.id}`}
                                                    onClick={() => gerarConvite(r, "criar_conta")}
                                                >
                                                    <UserPlus className="h-4 w-4" /> Acesso ao portal
                                                </Button>
                                            )}
                                            {temConta && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="rounded-full"
                                                    disabled={gerando === `convite-${r.id}`}
                                                    onClick={() => gerarConvite(r, "redefinir_senha")}
                                                >
                                                    <KeyRound className="h-4 w-4" /> Redefinir senha
                                                </Button>
                                            )}
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="rounded-full"
                                                disabled={gerando === `link-${r.id}`}
                                                onClick={() => gerarLinkAgendamento(r)}
                                            >
                                                <CalendarPlus className="h-4 w-4" /> Link de agendamento
                                            </Button>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex justify-end gap-1">
                                            <Button variant="ghost" size="icon" aria-label="Editar" onClick={() => abrirEdicao(r)}>
                                                <Pencil className="h-4 w-4" />
                                            </Button>
                                            {canDeleteRecords(profile?.role) && (
                                                <Button variant="ghost" size="icon" aria-label="Excluir" onClick={() => excluir(r)}>
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            )}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
                <Pagination page={page} pageSize={PAGE_SIZE} total={data?.count ?? 0} onPageChange={setPage} />
            </div>

            <ResponsavelDialog open={dialogAberto} onOpenChange={setDialogAberto} responsavel={editando} />
            <AcessoDialog
                open={acesso != null}
                onOpenChange={(o) => !o && setAcesso(null)}
                titulo={acesso?.titulo ?? ""}
                descricao={acesso?.descricao ?? ""}
                url={acesso?.url ?? null}
                expiraEm={acesso?.expiraEm ?? null}
                registro={acesso?.registro ?? null}
                onPrazoAlterado={(novo) => setAcesso((a) => (a ? { ...a, expiraEm: novo } : a))}
                incluiAgendamento={acesso?.incluiAgendamento ?? null}
                onIncluiAgendamentoAlterado={(valor) => setAcesso((a) => (a ? { ...a, incluiAgendamento: valor } : a))}
            />
        </div>
    );
}
