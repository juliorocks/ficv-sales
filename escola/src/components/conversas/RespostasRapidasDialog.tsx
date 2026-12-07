import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { canDeleteRecords } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface RespostaRapida {
    id: string;
    atalho: string;
    corpo: string;
}

/** Cadastro das respostas rápidas usadas no chat: incluir, editar e excluir. */
export function RespostasRapidasDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
    const { profile } = useAuth();
    const queryClient = useQueryClient();
    const [editando, setEditando] = useState<RespostaRapida | "nova" | null>(null);
    const [atalho, setAtalho] = useState("");
    const [corpo, setCorpo] = useState("");
    const [salvando, setSalvando] = useState(false);

    const { data: lista, isLoading } = useQuery({
        queryKey: ["respostas-rapidas-gerenciar"],
        enabled: open,
        queryFn: async () => {
            const { data, error } = await supabase.from("respostas_rapidas").select("id, atalho, corpo").order("atalho");
            if (error) throw error;
            return data as RespostaRapida[];
        },
    });

    function abrirNova() {
        setEditando("nova");
        setAtalho("");
        setCorpo("");
    }

    function abrirEdicao(r: RespostaRapida) {
        setEditando(r);
        setAtalho(r.atalho);
        setCorpo(r.corpo);
    }

    function atualizar() {
        queryClient.invalidateQueries({ queryKey: ["respostas-rapidas-gerenciar"] });
        queryClient.invalidateQueries({ queryKey: ["respostas-rapidas"] });
    }

    async function salvar(e: FormEvent) {
        e.preventDefault();
        if (!atalho.trim() || !corpo.trim()) return toast.error("Preencha o título e o texto.");
        setSalvando(true);
        const dados = { atalho: atalho.trim(), corpo: corpo.trim() };
        const { error } = editando && editando !== "nova"
            ? await supabase.from("respostas_rapidas").update(dados).eq("id", editando.id)
            : await supabase.from("respostas_rapidas").insert(dados);
        setSalvando(false);
        if (error) return toast.error("Não foi possível salvar", { description: error.message });
        toast.success(editando === "nova" ? "Resposta criada" : "Resposta atualizada");
        setEditando(null);
        atualizar();
    }

    async function excluir(r: RespostaRapida) {
        if (!window.confirm(`Excluir a resposta "${r.atalho}"?`)) return;
        const { error } = await supabase.from("respostas_rapidas").delete().eq("id", r.id);
        if (error) return toast.error("Não foi possível excluir", { description: error.message });
        toast.success("Resposta excluída");
        atualizar();
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Respostas rápidas</DialogTitle>
                    <DialogDescription>Modelos de mensagem que a equipe insere no chat com um clique.</DialogDescription>
                </DialogHeader>

                {editando ? (
                    <form onSubmit={salvar} className="space-y-3 rounded-lg border border-[var(--border)] p-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="rr-atalho">Título</Label>
                            <Input id="rr-atalho" required value={atalho} onChange={(e) => setAtalho(e.target.value)} placeholder="Ex.: Boleto em aberto" />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="rr-corpo">Texto da mensagem</Label>
                            <Textarea id="rr-corpo" required rows={4} value={corpo} onChange={(e) => setCorpo(e.target.value)} />
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button type="button" variant="ghost" onClick={() => setEditando(null)}>Cancelar</Button>
                            <Button type="submit" disabled={salvando}>
                                {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
                                {editando === "nova" ? "Criar resposta" : "Salvar"}
                            </Button>
                        </div>
                    </form>
                ) : (
                    <Button className="rounded-full" onClick={abrirNova}>
                        <Plus className="h-4 w-4" /> Nova resposta
                    </Button>
                )}

                <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
                    {isLoading && <p className="p-4 text-sm text-[var(--text-muted)]">Carregando…</p>}
                    {!isLoading && (lista ?? []).length === 0 && (
                        <p className="p-4 text-sm text-[var(--text-muted)]">Nenhuma resposta cadastrada.</p>
                    )}
                    {(lista ?? []).map((r) => (
                        <div key={r.id} className="flex items-start justify-between gap-3 p-3">
                            <div className="min-w-0">
                                <p className="text-sm font-semibold">{r.atalho}</p>
                                <p className="whitespace-pre-wrap text-xs text-[var(--text-muted)]">{r.corpo}</p>
                            </div>
                            <div className="flex shrink-0 gap-1">
                                <Button variant="ghost" size="icon" aria-label="Editar resposta" onClick={() => abrirEdicao(r)}>
                                    <Pencil className="h-4 w-4" />
                                </Button>
                                {canDeleteRecords(profile?.role) && (
                                    <Button variant="ghost" size="icon" aria-label="Excluir resposta" onClick={() => excluir(r)}>
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    );
}
