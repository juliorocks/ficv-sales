import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { STATUS_CONVERSA_LABEL, tempoRelativo } from "@/lib/conversas";
import { formatarDataHora } from "@/lib/agenda";
import { useRealtimeTabela } from "@/hooks/useRealtimeTabela";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Composer } from "@/components/conversas/Composer";
import { AnexoMensagem } from "@/components/conversas/AnexoMensagem";
import type { AnexoEnviado } from "@/lib/anexos";
import type { ConversaMensagem, ConversaStatus } from "@/types/database";

/** Conversa aberta pelo responsável: histórico e resposta. */
export default function PortalConversa() {
    const { id } = useParams();
    const queryClient = useQueryClient();
    const [enviando, setEnviando] = useState(false);
    const fimRef = useRef<HTMLDivElement>(null);

    const { data: conversa, isLoading: carregandoConversa } = useQuery({
        queryKey: ["portal-conversa", id],
        enabled: !!id,
        queryFn: async () => {
            const { data, error } = await supabase
                .from("conversas")
                .select("id, numero, assunto, status")
                .eq("id", id!)
                .maybeSingle();
            if (error) throw error;
            return data as { id: string; numero: number; assunto: string; status: ConversaStatus } | null;
        },
    });

    const { data: mensagens } = useQuery({
        queryKey: ["portal-conversa-mensagens", id],
        enabled: !!id,
        queryFn: async () => {
            const { data, error } = await supabase
                .from("conversa_mensagens")
                .select("*")
                .eq("conversa_id", id!)
                .order("created_at", { ascending: true });
            if (error) throw error;
            return data as ConversaMensagem[];
        },
    });

    useRealtimeTabela(`portal-conversa-${id ?? "x"}`, [
        { tabela: "conversa_mensagens", queryKey: ["portal-conversa-mensagens", id] },
        { tabela: "conversas", queryKey: ["portal-conversa", id] },
    ]);

    useEffect(() => {
        fimRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [mensagens?.length]);

    // Abrir a conversa marca as mensagens da equipe como lidas (apaga o aviso do sino).
    useEffect(() => {
        if (!id || !conversa) return;
        supabase.rpc("portal_marcar_lida", { p_conversa: id }).then(() => {
            queryClient.invalidateQueries({ queryKey: ["portal-nao-lidas"] });
            queryClient.invalidateQueries({ queryKey: ["portal-conversas"] });
        });
    }, [id, conversa, mensagens?.length, queryClient]);

    async function enviar({ corpo, anexo }: { corpo: string; anexo: AnexoEnviado | null }): Promise<boolean> {
        if (!id) return false;
        setEnviando(true);
        const { error } = await supabase.rpc("portal_responder_conversa", {
            p_conversa: id,
            p_corpo: corpo,
            p_anexo_path: anexo?.path,
            p_anexo_nome: anexo?.nome,
            p_anexo_tipo: anexo?.tipo,
            p_anexo_tamanho: anexo?.tamanho,
        });
        setEnviando(false);
        if (error) {
            toast.error("Não foi possível enviar", { description: error.message });
            return false;
        }
        queryClient.invalidateQueries({ queryKey: ["portal-conversa-mensagens", id] });
        queryClient.invalidateQueries({ queryKey: ["portal-conversa", id] });
        return true;
    }

    if (carregandoConversa) return <Skeleton className="h-64 w-full" />;

    if (!conversa) {
        return (
            <div className="space-y-4 text-center">
                <p className="text-sm text-[var(--text-muted)]">Conversa não encontrada.</p>
                <Button asChild variant="outline" className="rounded-full"><Link to="/portal">Voltar</Link></Button>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <Button asChild variant="ghost" size="sm" className="-ml-2">
                <Link to="/portal"><ArrowLeft className="h-4 w-4" /> Início</Link>
            </Button>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <p className="font-mono text-xs text-[var(--primary)]">CONV-{String(conversa.numero).padStart(4, "0")}</p>
                    <h1 className="font-display text-xl font-semibold text-[var(--text-main)]">{conversa.assunto}</h1>
                </div>
                <Badge variant="secondary">{STATUS_CONVERSA_LABEL[conversa.status]}</Badge>
            </div>

            <div className="min-h-[300px] space-y-3 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4">
                {(mensagens ?? []).map((m) => (
                    <div key={m.id} className={cn("flex", m.autor_tipo === "responsavel" ? "justify-end" : "justify-start")}>
                        <div
                            className={cn(
                                "max-w-[80%] rounded-2xl px-3 py-2 text-sm",
                                m.autor_tipo === "responsavel" ? "bg-[var(--primary)] text-white" : "border border-[var(--border)] bg-[var(--bg-main)]",
                            )}
                        >
                            <p className={cn("mb-0.5 text-[11px] font-semibold", m.autor_tipo === "responsavel" ? "text-white/80" : "text-[var(--text-muted)]")}>
                                {m.autor_tipo === "responsavel" ? "Você" : m.autor_nome ?? "Equipe"}
                            </p>
                            {m.anexo_path && <div className="mb-1"><AnexoMensagem path={m.anexo_path} nome={m.anexo_nome ?? "anexo"} tipo={m.anexo_tipo ?? ""} tamanho={m.anexo_tamanho} /></div>}
                            {m.corpo !== m.anexo_nome && <p className="whitespace-pre-wrap">{m.corpo}</p>}
                            <p className={cn("mt-1 text-[10px]", m.autor_tipo === "responsavel" ? "text-white/70" : "text-[var(--text-muted)]")}>
                                {formatarDataHora(m.created_at)} · {tempoRelativo(m.created_at)}
                            </p>
                        </div>
                    </div>
                ))}
                <div ref={fimRef} />
            </div>

            <Composer conversaId={id!} onEnviar={enviar} enviando={enviando} placeholder="Escreva sua resposta…" />
        </div>
    );
}
