import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Responsavel } from "@/types/database";
import { AcessosResponsavel } from "@/components/responsaveis/AcessosResponsavel";

interface ResponsavelDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    responsavel: Responsavel | null;
}

export function ResponsavelDialog({ open, onOpenChange, responsavel }: ResponsavelDialogProps) {
    const queryClient = useQueryClient();
    const [nome, setNome] = useState("");
    const [email, setEmail] = useState("");
    const [telefone, setTelefone] = useState("");
    const [alunos, setAlunos] = useState("");
    const [observacoes, setObservacoes] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) return;
        setNome(responsavel?.nome ?? "");
        setEmail(responsavel?.email ?? "");
        setTelefone(responsavel?.telefone ?? "");
        setAlunos(responsavel?.alunos ?? "");
        setObservacoes(responsavel?.observacoes ?? "");
    }, [open, responsavel]);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSaving(true);
        const dados = {
            nome: nome.trim(),
            email: email.trim().toLowerCase(),
            telefone: telefone.trim() || null,
            alunos: alunos.trim() || null,
            observacoes: observacoes.trim() || null,
        };
        const { error } = responsavel
            ? await supabase.from("responsaveis").update(dados).eq("id", responsavel.id)
            : await supabase.from("responsaveis").insert(dados);
        setSaving(false);

        if (error) {
            const emailDuplicado = error.message.includes("responsaveis_email_key");
            toast.error(emailDuplicado ? "Já existe um responsável com este e-mail" : "Não foi possível salvar", {
                description: emailDuplicado ? undefined : error.message,
            });
            return;
        }
        toast.success(responsavel ? "Responsável atualizado" : "Responsável cadastrado");
        queryClient.invalidateQueries({ queryKey: ["responsaveis"] });
        onOpenChange(false);
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>{responsavel ? "Editar responsável" : "Novo responsável"}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="resp-nome">Nome</Label>
                        <Input id="resp-nome" required value={nome} onChange={(e) => setNome(e.target.value)} />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="resp-email">E-mail</Label>
                            <Input id="resp-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="resp-telefone">Telefone</Label>
                            <Input id="resp-telefone" value={telefone} onChange={(e) => setTelefone(e.target.value)} />
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="resp-alunos">Alunos (nomes)</Label>
                        <Input id="resp-alunos" value={alunos} onChange={(e) => setAlunos(e.target.value)} placeholder="Ex.: Ana Cecília, Pedro Henrique" />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="resp-obs">Observações</Label>
                        <Textarea id="resp-obs" rows={2} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
                    </div>
                    {responsavel && <AcessosResponsavel responsavel={responsavel} />}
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
