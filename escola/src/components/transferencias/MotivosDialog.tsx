import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Check, Loader2, ListChecks } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { canDeleteRecords } from "@/lib/roles";
import { useMotivosTransferencia } from "@/hooks/useMotivosTransferencia";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { MotivoTransferencia } from "@/types/database";

function MotivoRow({ motivo, onChanged }: { motivo: MotivoTransferencia; onChanged: () => void }) {
    const { profile } = useAuth();
    const queryClient = useQueryClient();
    const [nome, setNome] = useState(motivo.nome);
    const [busy, setBusy] = useState(false);

    async function renomear() {
        const novo = nome.trim();
        if (!novo || novo === motivo.nome) {
            setNome(motivo.nome);
            return;
        }
        setBusy(true);
        const { error } = await supabase.from("motivos_transferencia").update({ nome: novo }).eq("id", motivo.id);
        if (!error) {
            // Acompanha o nome nas transferências já cadastradas, para a contagem não quebrar.
            await supabase.from("transferencias").update({ motivo: novo }).eq("motivo", motivo.nome);
        }
        setBusy(false);
        if (error) {
            toast.error("Não foi possível renomear", { description: error.message });
            setNome(motivo.nome);
            return;
        }
        toast.success("Motivo atualizado");
        onChanged();
    }

    async function alternarAtivo() {
        setBusy(true);
        const { error } = await supabase.from("motivos_transferencia").update({ ativo: !motivo.ativo }).eq("id", motivo.id);
        setBusy(false);
        if (error) {
            toast.error("Não foi possível alterar", { description: error.message });
            return;
        }
        onChanged();
    }

    async function excluir() {
        if (!confirm(`Excluir o motivo "${motivo.nome}"? Transferências já cadastradas com ele ficam com o texto antigo.`)) return;
        const { error } = await supabase.from("motivos_transferencia").delete().eq("id", motivo.id);
        if (error) {
            toast.error("Não foi possível excluir", { description: error.message });
            return;
        }
        toast.success("Motivo excluído");
        queryClient.invalidateQueries({ queryKey: ["motivos-transferencia"] });
        onChanged();
    }

    return (
        <div className="flex items-center gap-2 rounded-md border border-[var(--border)] px-3 py-2">
            <Input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                onBlur={renomear}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                className="h-8 flex-1 text-sm"
                disabled={busy}
            />
            <button type="button" onClick={alternarAtivo} disabled={busy} className="shrink-0">
                <Badge variant={motivo.ativo ? "success" : "outline"}>{motivo.ativo ? "Ativo" : "Inativo"}</Badge>
            </button>
            {canDeleteRecords(profile?.role) && (
                <Button size="icon" variant="ghost" className="h-8 w-8" title="Excluir" onClick={excluir} disabled={busy}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
            )}
        </div>
    );
}

/** Cadastro e edição da lista padrão de motivos de transferência. */
export function MotivosDialog() {
    const [open, setOpen] = useState(false);
    const [novo, setNovo] = useState("");
    const [adding, setAdding] = useState(false);
    const { data: motivos, refetch } = useMotivosTransferencia();
    const queryClient = useQueryClient();

    function atualizar() {
        refetch();
        queryClient.invalidateQueries({ queryKey: ["transferencias"] });
    }

    async function adicionar() {
        const nome = novo.trim();
        if (!nome) return;
        setAdding(true);
        const { error } = await supabase.from("motivos_transferencia").insert({ nome });
        setAdding(false);
        if (error) {
            toast.error("Não foi possível adicionar", { description: error.message.includes("duplicate") ? "Esse motivo já existe." : error.message });
            return;
        }
        setNovo("");
        toast.success("Motivo adicionado");
        atualizar();
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" className="rounded-full">
                    <ListChecks className="h-4 w-4" />
                    Motivos
                </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Motivos de transferência</DialogTitle>
                </DialogHeader>
                <p className="text-sm text-[var(--text-muted)]">
                    Lista padrão usada nos formulários e nos relatórios. Outra escola citada vira “Mudança de escola”.
                    Desative um motivo para tirá-lo da lista sem perder o histórico.
                </p>

                <div className="flex gap-2">
                    <Input
                        placeholder="Novo motivo"
                        value={novo}
                        onChange={(e) => setNovo(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && adicionar()}
                    />
                    <Button onClick={adicionar} disabled={adding || !novo.trim()}>
                        {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                        Adicionar
                    </Button>
                </div>

                <div className="space-y-2">
                    {(motivos ?? []).map((m) => (
                        <MotivoRow key={m.id} motivo={m} onChanged={atualizar} />
                    ))}
                </div>
                <p className="flex items-center gap-1 text-xs text-[var(--text-muted)]">
                    <Check className="h-3 w-3" /> Renomear atualiza também as transferências que já usam o motivo.
                </p>
            </DialogContent>
        </Dialog>
    );
}
