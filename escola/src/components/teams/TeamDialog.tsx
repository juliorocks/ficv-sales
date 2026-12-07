import { useState, type FormEvent } from "react";
import { Loader2, Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { IconPicker } from "@/components/teams/IconPicker";
import { DEFAULT_TEAM_ICON } from "@/lib/team-icons";
import type { Team } from "@/types/database";

interface TeamDialogProps {
    team?: Team;
    onSaved: () => void;
}

export function TeamDialog({ team, onSaved }: TeamDialogProps) {
    const isEdit = Boolean(team);
    const [open, setOpen] = useState(false);
    const [name, setName] = useState(team?.name ?? "");
    const [description, setDescription] = useState(team?.description ?? "");
    const [color, setColor] = useState(team?.color ?? "#5551FF");
    const [icon, setIcon] = useState(team?.icon ?? DEFAULT_TEAM_ICON);
    const [active, setActive] = useState(team?.active ?? true);
    const [submitting, setSubmitting] = useState(false);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSubmitting(true);
        const payload = { name, description: description || null, color, icon, active };
        const { error } = isEdit
            ? await supabase.from("teams").update(payload).eq("id", team!.id)
            : await supabase.from("teams").insert(payload);
        setSubmitting(false);

        if (error) {
            toast.error("Não foi possível salvar a equipe", { description: error.message });
            return;
        }
        toast.success(isEdit ? "Equipe atualizada" : "Equipe criada");
        setOpen(false);
        onSaved();
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                {isEdit ? (
                    <Button size="icon" variant="ghost" title="Editar equipe">
                        <Pencil className="h-4 w-4" />
                    </Button>
                ) : (
                    <Button className="rounded-full">
                        <Plus className="h-4 w-4" />
                        Nova equipe
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{isEdit ? "Editar equipe" : "Nova equipe"}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="team_name">Nome</Label>
                        <Input id="team_name" required value={name} onChange={(e) => setName(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="team_description">Descrição</Label>
                        <Input id="team_description" value={description} onChange={(e) => setDescription(e.target.value)} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label>Ícone</Label>
                            <IconPicker value={icon} onChange={setIcon} color={color} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="team_color">Cor</Label>
                            <div className="flex items-center gap-2">
                                <input
                                    id="team_color"
                                    type="color"
                                    value={color}
                                    onChange={(e) => setColor(e.target.value)}
                                    className="h-10 w-10 shrink-0 cursor-pointer rounded-md border border-input bg-transparent p-1"
                                />
                                <Input value={color} onChange={(e) => setColor(e.target.value)} />
                            </div>
                        </div>
                    </div>
                    {isEdit && (
                        <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4 rounded border-input" />
                            Equipe ativa
                        </label>
                    )}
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
