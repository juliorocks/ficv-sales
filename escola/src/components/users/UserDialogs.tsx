import { useState, type FormEvent } from "react";
import { Loader2, UserPlus, Pencil, KeyRound, Trash2 } from "lucide-react";
import { ROLES, ROLE_LABELS } from "@/lib/roles";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { TeamIcon } from "@/components/teams/TeamIcon";
import type { Profile, Team, Role } from "@/types/database";

async function callUsersAdmin(action: string, payload: Record<string, unknown>) {
    const { data, error } = await supabase.functions.invoke("users-admin", { body: { action, payload } });
    if (error || !data?.ok) throw new Error(data?.error ?? error?.message ?? "Falha na operação");
    return data;
}

/** Exclui o usuário (Auth + perfil, em cascata). Só admin chega aqui. */
export function DeleteUserButton({ user, onDeleted }: { user: Profile; onDeleted: () => void }) {
    const [busy, setBusy] = useState(false);

    async function handleDelete() {
        if (!confirm(`Excluir o usuário "${user.full_name ?? user.email}"? Essa ação não pode ser desfeita.`)) return;
        setBusy(true);
        try {
            await callUsersAdmin("delete", { userId: user.id });
            toast.success("Usuário excluído");
            onDeleted();
        } catch (error) {
            toast.error("Não foi possível excluir", { description: (error as Error).message });
        } finally {
            setBusy(false);
        }
    }

    return (
        <Button size="icon" variant="ghost" title="Excluir usuário" onClick={handleDelete} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4 text-destructive" />}
        </Button>
    );
}

function TeamSelect({ teams, value, onChange }: { teams: Team[]; value: string | null; onChange: (v: string | null) => void }) {
    return (
        <Select value={value ?? "none"} onValueChange={(v) => onChange(v === "none" ? null : v)}>
            <SelectTrigger>
                <SelectValue placeholder="Sem equipe" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="none">Sem equipe</SelectItem>
                {teams.map((team) => (
                    <SelectItem key={team.id} value={team.id}>
                        <span className="inline-flex items-center gap-1.5">
                            <span style={{ color: team.color }}>
                                <TeamIcon name={team.icon} className="h-3.5 w-3.5" />
                            </span>
                            {team.name}
                        </span>
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

function RoleSelect({ value, onChange }: { value: Role; onChange: (v: Role) => void }) {
    return (
        <Select value={value} onValueChange={(v) => onChange(v as Role)}>
            <SelectTrigger>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                        {ROLE_LABELS[r]}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

export function CreateUserDialog({ teams, onCreated }: { teams: Team[]; onCreated: () => void }) {
    const [open, setOpen] = useState(false);
    const [fullName, setFullName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [role, setRole] = useState<Role>("agente");
    const [teamId, setTeamId] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    function reset() {
        setFullName("");
        setEmail("");
        setPassword("");
        setRole("agente");
        setTeamId(null);
    }

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSubmitting(true);
        try {
            await callUsersAdmin("create", { full_name: fullName, email, password, role, team_id: teamId });
            toast.success("Usuário criado");
            setOpen(false);
            reset();
            onCreated();
        } catch (error) {
            toast.error("Não foi possível criar o usuário", { description: (error as Error).message });
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button className="rounded-full">
                    <UserPlus className="h-4 w-4" />
                    Novo usuário
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Novo usuário</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="full_name">Nome</Label>
                        <Input id="full_name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="email">E-mail</Label>
                        <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="password">Senha provisória</Label>
                        <Input
                            id="password"
                            type="password"
                            required
                            minLength={8}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label>Papel</Label>
                            <RoleSelect value={role} onChange={setRole} />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Equipe</Label>
                            <TeamSelect teams={teams} value={teamId} onChange={setTeamId} />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="submit" className="rounded-full" disabled={submitting}>
                            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                            Criar usuário
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function EditUserDialog({ user, teams, onSaved }: { user: Profile; teams: Team[]; onSaved: () => void }) {
    const [open, setOpen] = useState(false);
    const [fullName, setFullName] = useState(user.full_name ?? "");
    const [role, setRole] = useState<Role>(user.role);
    const [teamId, setTeamId] = useState<string | null>(user.team_id);
    const [active, setActive] = useState(user.active);
    const [submitting, setSubmitting] = useState(false);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSubmitting(true);
        try {
            await callUsersAdmin("update_profile", {
                userId: user.id,
                full_name: fullName,
                role,
                team_id: teamId,
                active,
            });
            toast.success("Usuário atualizado");
            setOpen(false);
            onSaved();
        } catch (error) {
            toast.error("Não foi possível salvar", { description: (error as Error).message });
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button size="icon" variant="ghost" title="Editar">
                    <Pencil className="h-4 w-4" />
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Editar usuário</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="edit_full_name">Nome</Label>
                        <Input id="edit_full_name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label>Papel</Label>
                            <RoleSelect value={role} onChange={setRole} />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Equipe</Label>
                            <TeamSelect teams={teams} value={teamId} onChange={setTeamId} />
                        </div>
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4 rounded border-input" />
                        Usuário ativo
                    </label>
                    <DialogFooter>
                        <Button type="submit" className="rounded-full" disabled={submitting}>
                            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                            Salvar
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function ResetPasswordDialog({ user }: { user: Profile }) {
    const [open, setOpen] = useState(false);
    const [password, setPassword] = useState("");
    const [submitting, setSubmitting] = useState(false);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSubmitting(true);
        try {
            await callUsersAdmin("reset_password", { userId: user.id, password });
            toast.success("Senha redefinida");
            setOpen(false);
            setPassword("");
        } catch (error) {
            toast.error("Não foi possível redefinir a senha", { description: (error as Error).message });
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button size="icon" variant="ghost" title="Redefinir senha">
                    <KeyRound className="h-4 w-4" />
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Redefinir senha de {user.full_name}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="new_password">Nova senha</Label>
                        <Input
                            id="new_password"
                            type="password"
                            required
                            minLength={8}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                    </div>
                    <DialogFooter>
                        <Button type="submit" className="rounded-full" disabled={submitting}>
                            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                            Redefinir
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
