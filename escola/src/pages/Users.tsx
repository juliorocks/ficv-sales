import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CreateUserDialog, DeleteUserButton, EditUserDialog, ResetPasswordDialog } from "@/components/users/UserDialogs";
import { TeamIcon } from "@/components/teams/TeamIcon";
import { useAuth } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/roles";
import { cn } from "@/lib/utils";
import type { Profile, Team } from "@/types/database";

function initials(name: string | null) {
    if (!name) return "?";
    return name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
}

type Aba = "equipe" | "responsaveis";

export default function Users() {
    const queryClient = useQueryClient();
    const { profile } = useAuth();
    const [aba, setAba] = useState<Aba>("equipe");

    const { data: users, isLoading } = useQuery({
        queryKey: ["profiles"],
        queryFn: async () => {
            const { data, error } = await supabase.from("profiles").select("*").order("full_name");
            if (error) throw error;
            return data as Profile[];
        },
    });

    const { data: teams } = useQuery({
        queryKey: ["teams"],
        queryFn: async () => {
            const { data, error } = await supabase.from("teams").select("*").order("name");
            if (error) throw error;
            return data as Team[];
        },
    });

    // Cadastro de responsável ligado a cada conta do portal.
    const { data: cadastros } = useQuery({
        queryKey: ["responsaveis-vinculos"],
        queryFn: async () => {
            const { data, error } = await supabase.from("responsaveis").select("id, nome, user_id").not("user_id", "is", null);
            if (error) throw error;
            return data;
        },
    });

    const teamById = new Map((teams ?? []).map((t) => [t.id, t]));
    const cadastroPorUsuario = new Map((cadastros ?? []).map((c) => [c.user_id as string, c]));
    const invalidate = () => queryClient.invalidateQueries({ queryKey: ["profiles"] });

    const equipe = (users ?? []).filter((u) => u.role !== "responsavel");
    const responsaveis = (users ?? []).filter((u) => u.role === "responsavel");
    const lista = aba === "equipe" ? equipe : responsaveis;

    return (
        <div className="mx-auto max-w-4xl space-y-6">
            <div className="flex items-start justify-between">
                <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">Gestão</p>
                    <h1 className="mt-1 text-2xl">Usuários</h1>
                    <p className="mt-1 text-sm text-[var(--text-muted)]">
                        {aba === "equipe"
                            ? "Quem trabalha no Connect Academy e com qual papel."
                            : "Pais e responsáveis que acessam o portal. Eles não entram na área da equipe."}
                    </p>
                </div>
                {aba === "equipe" && <CreateUserDialog teams={teams ?? []} onCreated={invalidate} />}
            </div>

            <div className="inline-flex rounded-full border border-[var(--border)] p-1">
                {(
                    [
                        { key: "equipe", label: `Equipe (${equipe.length})` },
                        { key: "responsaveis", label: `Responsáveis (${responsaveis.length})` },
                    ] as { key: Aba; label: string }[]
                ).map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        onClick={() => setAba(t.key)}
                        className={cn("rounded-full px-4 py-1.5 text-sm", aba === t.key && "bg-[var(--primary)] text-white")}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            {isLoading && <Skeleton className="h-64 w-full rounded-[var(--card-radius)]" />}

            {users && (
                <div className="overflow-hidden rounded-[var(--card-radius)] bg-card shadow-[var(--card-shadow)]">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Usuário</TableHead>
                                {aba === "equipe" ? (
                                    <>
                                        <TableHead>Papel</TableHead>
                                        <TableHead>Equipe</TableHead>
                                    </>
                                ) : (
                                    <TableHead>Cadastro de responsável</TableHead>
                                )}
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Ações</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {lista.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={5} className="py-8 text-center text-[var(--text-muted)]">
                                        {aba === "equipe" ? "Nenhum usuário da equipe." : "Nenhum responsável com acesso ao portal ainda."}
                                    </TableCell>
                                </TableRow>
                            )}
                            {lista.map((user) => {
                                const team = user.team_id ? teamById.get(user.team_id) : null;
                                const cadastro = cadastroPorUsuario.get(user.id);
                                return (
                                    <TableRow key={user.id}>
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <Avatar className="h-9 w-9">
                                                    <AvatarImage src={user.avatar_url ?? undefined} alt={user.full_name ?? ""} />
                                                    <AvatarFallback>{initials(user.full_name)}</AvatarFallback>
                                                </Avatar>
                                                <div>
                                                    <p className="font-medium text-[var(--text-main)]">{user.full_name}</p>
                                                    <p className="text-xs text-[var(--text-muted)]">{user.email}</p>
                                                </div>
                                            </div>
                                        </TableCell>

                                        {aba === "equipe" ? (
                                            <>
                                                <TableCell>
                                                    <Badge variant={user.role === "admin" ? "default" : "secondary"}>
                                                        {ROLE_LABELS[user.role] ?? user.role}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell>
                                                    {team ? (
                                                        <span className="inline-flex items-center gap-2 text-sm">
                                                            <TeamIcon name={team.icon} className="h-4 w-4 text-[var(--primary)]" />
                                                            {team.name}
                                                        </span>
                                                    ) : (
                                                        <span className="text-sm text-[var(--text-muted)]">—</span>
                                                    )}
                                                </TableCell>
                                            </>
                                        ) : (
                                            <TableCell>
                                                {cadastro ? (
                                                    <span className="text-sm">{cadastro.nome}</span>
                                                ) : (
                                                    <span className="text-sm text-[var(--text-muted)]">Sem cadastro vinculado</span>
                                                )}
                                            </TableCell>
                                        )}

                                        <TableCell>
                                            <Badge variant={user.active ? "success" : "outline"}>
                                                {user.active ? "Ativo" : "Inativo"}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-1">
                                                <ResetPasswordDialog user={user} />
                                                {aba === "equipe" && (
                                                    <EditUserDialog user={user} teams={teams ?? []} onSaved={invalidate} />
                                                )}
                                                {user.id !== profile?.id && (
                                                    <DeleteUserButton user={user} onDeleted={invalidate} />
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </div>
            )}
        </div>
    );
}
