import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { ROLES } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Atendente } from "@/types/database";

interface AtendenteDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    atendente: Atendente | null;
}

interface UsuarioEquipe {
    id: string;
    full_name: string | null;
    email: string;
}

export function AtendenteDialog({ open, onOpenChange, atendente }: AtendenteDialogProps) {
    const queryClient = useQueryClient();
    const [profileId, setProfileId] = useState<string>("");
    const [ativo, setAtivo] = useState(true);
    const [saving, setSaving] = useState(false);

    // Usuários ativos da equipe que ainda não são atendentes (o próprio, ao editar, continua disponível).
    const { data: usuarios } = useQuery({
        queryKey: ["atendentes-usuarios-disponiveis", atendente?.id ?? null],
        enabled: open,
        queryFn: async () => {
            const [{ data: perfis, error: e1 }, { data: ligados, error: e2 }] = await Promise.all([
                supabase
                    .from("profiles")
                    .select("id, full_name, email")
                    .eq("active", true)
                    .in("role", [...ROLES])
                    .order("full_name"),
                supabase.from("atendentes").select("profile_id").not("profile_id", "is", null),
            ]);
            if (e1) throw e1;
            if (e2) throw e2;
            const ocupados = new Set((ligados ?? []).map((a) => a.profile_id).filter((id) => id !== atendente?.profile_id));
            return (perfis as UsuarioEquipe[]).filter((p) => !ocupados.has(p.id));
        },
    });

    useEffect(() => {
        if (!open) return;
        setProfileId(atendente?.profile_id ?? "");
        setAtivo(atendente?.ativo ?? true);
    }, [open, atendente]);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        const escolhido = (usuarios ?? []).find((u) => u.id === profileId);
        if (!escolhido && !atendente?.profile_id) return toast.error("Escolha um usuário da equipe.");

        setSaving(true);
        const dados = {
            profile_id: profileId || null,
            nome: escolhido?.full_name ?? escolhido?.email ?? atendente?.nome ?? "",
            ativo,
        };
        const { error } = atendente
            ? await supabase.from("atendentes").update(dados).eq("id", atendente.id)
            : await supabase.from("atendentes").insert(dados);
        setSaving(false);
        if (error) {
            toast.error("Não foi possível salvar", { description: error.message });
            return;
        }
        toast.success(atendente ? "Atendente atualizado" : "Atendente cadastrado");
        queryClient.invalidateQueries({ queryKey: ["atendentes-todos"] });
        queryClient.invalidateQueries({ queryKey: ["atendentes-usuarios-disponiveis"] });
        queryClient.invalidateQueries({ queryKey: ["agenda-horarios-proximos"] });
        onOpenChange(false);
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>{atendente ? "Editar atendente" : "Novo atendente"}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label>Usuário da equipe</Label>
                        <Select value={profileId} onValueChange={setProfileId}>
                            <SelectTrigger>
                                <SelectValue placeholder="Escolha um usuário" />
                            </SelectTrigger>
                            <SelectContent>
                                {(usuarios ?? []).map((u) => (
                                    <SelectItem key={u.id} value={u.id}>
                                        {u.full_name ?? u.email}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <p className="text-xs text-[var(--text-muted)]">
                            O nome vem do cadastro em Usuários. Quem não aparece aqui já é atendente ou está inativo.
                        </p>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-[var(--border)] p-3">
                        <div>
                            <p className="text-sm font-medium">Ativo</p>
                            <p className="text-xs text-[var(--text-muted)]">Atendentes inativos não aparecem para os responsáveis.</p>
                        </div>
                        <Switch checked={ativo} onCheckedChange={setAtivo} />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
                        <Button type="submit" disabled={saving}>
                            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                            Salvar
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
