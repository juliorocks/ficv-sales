import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MessageSquarePlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { STATUS_CONVERSA_LABEL, tempoRelativo } from "@/lib/conversas";
import { useRealtimeTabela } from "@/hooks/useRealtimeTabela";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ConversaStatus } from "@/types/database";

interface MinhaConversa {
    id: string;
    numero: number;
    assunto: string;
    status: ConversaStatus;
    ultima_mensagem_em: string;
}

/** Lista das conversas do responsável logado e botão para abrir uma nova. */
export function MinhasConversas() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [novaAberta, setNovaAberta] = useState(false);

    const { data, isLoading } = useQuery({
        queryKey: ["portal-conversas"],
        queryFn: async () => {
            const { data: rows, error } = await supabase
                .from("conversas")
                .select("id, numero, assunto, status, ultima_mensagem_em")
                .order("ultima_mensagem_em", { ascending: false });
            if (error) throw error;
            return rows as MinhaConversa[];
        },
    });

    // Mensagens da equipe ainda não abertas, por conversa (mesma fonte do sino).
    const { data: naoLidas } = useQuery({
        queryKey: ["portal-nao-lidas"],
        queryFn: async () => {
            const { data: rows, error } = await supabase.rpc("portal_nao_lidas");
            if (error) throw error;
            return rows;
        },
    });
    const totalPorConversa = new Map((naoLidas ?? []).map((n) => [n.conversa_id, n.total]));

    useRealtimeTabela("portal-conversas", [
        { tabela: "conversas", queryKey: ["portal-conversas"] },
        { tabela: "conversa_mensagens", queryKey: ["portal-nao-lidas"] },
    ]);

    return (
        <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base">Minhas conversas</CardTitle>
                <Button size="sm" className="rounded-full" onClick={() => setNovaAberta(true)}>
                    <MessageSquarePlus className="h-4 w-4" /> Nova conversa
                </Button>
            </CardHeader>
            <CardContent className="space-y-2">
                {isLoading && <Skeleton className="h-14 w-full" />}
                {!isLoading && (data ?? []).length === 0 && (
                    <p className="text-sm text-[var(--text-muted)]">Nenhuma conversa ainda. Use “Nova conversa” para falar com a equipe.</p>
                )}
                {(data ?? []).map((c) => (
                    <Link
                        key={c.id}
                        to={`/portal/conversas/${c.id}`}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3 hover:bg-[var(--bg-card-hover)]"
                    >
                        <div className="min-w-0">
                            <p className="font-mono text-[11px] text-[var(--primary)]">CONV-{String(c.numero).padStart(4, "0")}</p>
                            <p className="truncate text-sm font-medium">{c.assunto}</p>
                            <p className="text-xs text-[var(--text-muted)]">{tempoRelativo(c.ultima_mensagem_em)}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                            {(totalPorConversa.get(c.id) ?? 0) > 0 && (
                                <span className="flex items-center gap-1.5 rounded-full bg-[#dc2626] px-2 py-0.5 text-[11px] font-semibold text-white">
                                    <span className="relative flex h-2 w-2">
                                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
                                        <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
                                    </span>
                                    {totalPorConversa.get(c.id)} nova(s)
                                </span>
                            )}
                            <Badge variant="secondary" className="text-[10px]">{STATUS_CONVERSA_LABEL[c.status]}</Badge>
                        </div>
                    </Link>
                ))}
            </CardContent>

            <NovaConversaDialog
                open={novaAberta}
                onOpenChange={setNovaAberta}
                onCriada={(id) => {
                    queryClient.invalidateQueries({ queryKey: ["portal-conversas"] });
                    navigate(`/portal/conversas/${id}`);
                }}
            />
        </Card>
    );
}

function NovaConversaDialog({ open, onOpenChange, onCriada }: { open: boolean; onOpenChange: (o: boolean) => void; onCriada: (id: string) => void }) {
    const [assunto, setAssunto] = useState("");
    const [aluno, setAluno] = useState("");
    const [mensagem, setMensagem] = useState("");
    const [enviando, setEnviando] = useState(false);

    async function enviar(e: FormEvent) {
        e.preventDefault();
        setEnviando(true);
        const { data, error } = await supabase.rpc("portal_nova_conversa", {
            p_assunto: assunto,
            p_aluno_nome: aluno,
            p_corpo: mensagem,
        });
        setEnviando(false);
        if (error || !data) {
            toast.error("Não foi possível abrir a conversa", { description: error?.message });
            return;
        }
        setAssunto("");
        setAluno("");
        setMensagem("");
        onOpenChange(false);
        onCriada(data);
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>Nova conversa</DialogTitle>
                    <DialogDescription>Conte à equipe o que precisa. Respondemos por aqui.</DialogDescription>
                </DialogHeader>
                <form onSubmit={enviar} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="nc-assunto">Assunto</Label>
                        <Input id="nc-assunto" required value={assunto} onChange={(e) => setAssunto(e.target.value)} placeholder="Ex.: dúvida sobre boleto" />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="nc-aluno">Aluno (opcional)</Label>
                        <Input id="nc-aluno" value={aluno} onChange={(e) => setAluno(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="nc-msg">Mensagem</Label>
                        <Textarea id="nc-msg" required rows={4} value={mensagem} onChange={(e) => setMensagem(e.target.value)} />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
                        <Button type="submit" disabled={enviando}>
                            {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
                            Enviar
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
