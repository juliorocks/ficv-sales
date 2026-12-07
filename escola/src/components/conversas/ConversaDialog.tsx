import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, MessageSquare, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { COLUNAS_CONVERSA, tempoRelativo } from "@/lib/conversas";
import { formatarDataHora, formatarDataCurta, formatarHora } from "@/lib/agenda";
import { useRealtimeTabela } from "@/hooks/useRealtimeTabela";
import { EditarResponsavelButton } from "@/components/responsaveis/EditarResponsavelButton";
import { RespostasRapidasDialog } from "@/components/conversas/RespostasRapidasDialog";
import { Composer } from "@/components/conversas/Composer";
import { AnexoMensagem } from "@/components/conversas/AnexoMensagem";
import type { AnexoEnviado } from "@/lib/anexos";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { ROLES } from "@/lib/roles";
import type { ConversaMensagem, ConversaStatus } from "@/types/database";

interface ConversaDetalhe {
    id: string;
    numero: number;
    assunto: string;
    aluno_nome: string | null;
    status: ConversaStatus;
    canal: "portal" | "whatsapp" | "email";
    atendente_id: string | null;
    responsavel_id: string;
    responsaveis: { id: string; nome: string; telefone: string | null; email: string };
}

const ROTULO_CANAL: Record<ConversaDetalhe["canal"], string> = { portal: "Portal", whatsapp: "WhatsApp", email: "E-mail" };

interface ConversaDialogProps {
    conversaId: string | null;
    onOpenChange: (open: boolean) => void;
}

/** Chat da equipe com o responsável: resposta, nota interna, respostas rápidas, transferência e histórico. */
export function ConversaDialog({ conversaId, onOpenChange }: ConversaDialogProps) {
    const { session } = useAuth();
    const queryClient = useQueryClient();
    const [aba, setAba] = useState<"conversa" | "historico">("conversa");
    const [modo, setModo] = useState<"resposta" | "nota">("resposta");
    const [enviando, setEnviando] = useState(false);
    const [gerenciandoRapidas, setGerenciandoRapidas] = useState(false);
    const fimRef = useRef<HTMLDivElement>(null);

    const { data: conversa } = useQuery({
        queryKey: ["conversa-detalhe", conversaId],
        enabled: conversaId != null,
        queryFn: async () => {
            const { data, error } = await supabase
                .from("conversas")
                .select("id, numero, assunto, aluno_nome, status, canal, atendente_id, responsavel_id, responsaveis(id, nome, telefone, email)")
                .eq("id", conversaId!)
                .single();
            if (error) throw error;
            return data as unknown as ConversaDetalhe;
        },
    });

    const { data: mensagens } = useQuery({
        queryKey: ["conversa-mensagens", conversaId],
        enabled: conversaId != null,
        queryFn: async () => {
            const { data, error } = await supabase
                .from("conversa_mensagens")
                .select("*")
                .eq("conversa_id", conversaId!)
                .order("created_at", { ascending: true });
            if (error) throw error;
            return data as ConversaMensagem[];
        },
    });

    const { data: historico } = useQuery({
        queryKey: ["conversa-historico", conversa?.responsavel_id],
        enabled: aba === "historico" && !!conversa,
        queryFn: async () => {
            const [{ data: conversas }, { data: visitas }] = await Promise.all([
                supabase.from("conversas").select("id, numero, assunto, status, ultima_mensagem_em").eq("responsavel_id", conversa!.responsavel_id).order("ultima_mensagem_em", { ascending: false }),
                supabase.from("agendamentos").select("id, status, aluno_nome, agenda_horarios(data, hora_inicio)").eq("responsavel_id", conversa!.responsavel_id).order("created_at", { ascending: false }),
            ]);
            return { conversas: conversas ?? [], visitas: (visitas ?? []) as unknown as { id: string; status: string; aluno_nome: string | null; agenda_horarios: { data: string; hora_inicio: string } }[] };
        },
    });

    const { data: equipe } = useQuery({
        queryKey: ["equipe-para-transferir"],
        enabled: conversaId != null,
        queryFn: async () => {
            const { data, error } = await supabase.from("profiles").select("id, full_name, email").eq("active", true).in("role", [...ROLES]).order("full_name");
            if (error) throw error;
            return data;
        },
    });

    const { data: rapidas } = useQuery({
        queryKey: ["respostas-rapidas"],
        enabled: conversaId != null,
        queryFn: async () => {
            const { data, error } = await supabase.from("respostas_rapidas").select("id, atalho, corpo").eq("ativo", true).order("atalho");
            if (error) throw error;
            return data;
        },
    });

    useRealtimeTabela(`conversa-${conversaId ?? "nenhuma"}`, [
        { tabela: "conversa_mensagens", queryKey: ["conversa-mensagens", conversaId] },
        { tabela: "conversas", queryKey: ["conversa-detalhe", conversaId] },
    ]);

    useEffect(() => {
        fimRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [mensagens?.length, aba]);

    // Abrir a conversa marca as mensagens do responsável como vistas (apaga o aviso do kanban).
    useEffect(() => {
        if (!conversaId || !mensagens) return;
        supabase
            .from("conversas")
            .update({ visto_pela_equipe_em: new Date().toISOString() })
            .eq("id", conversaId)
            .then(() => queryClient.invalidateQueries({ queryKey: ["conversas-kanban"] }));
    }, [conversaId, mensagens?.length, queryClient]);

    useEffect(() => {
        setModo("resposta");
        setAba("conversa");
    }, [conversaId]);

    function atualizarTudo() {
        queryClient.invalidateQueries({ queryKey: ["conversas-kanban"] });
        queryClient.invalidateQueries({ queryKey: ["conversa-detalhe", conversaId] });
    }

    async function enviar({ corpo, anexo }: { corpo: string; anexo: AnexoEnviado | null }): Promise<boolean> {
        if (!conversaId) return false;
        setEnviando(true);
        const { error } = await supabase.rpc("equipe_responder_conversa", {
            p_conversa: conversaId,
            p_corpo: corpo,
            p_interna: modo === "nota",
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
        queryClient.invalidateQueries({ queryKey: ["conversa-mensagens", conversaId] });
        atualizarTudo();
        return true;
    }

    async function mudarStatus(status: ConversaStatus) {
        if (!conversaId) return;
        const { error } = await supabase.from("conversas").update({ status }).eq("id", conversaId);
        if (error) return toast.error("Não foi possível alterar", { description: error.message });
        atualizarTudo();
    }

    async function transferir(atendenteId: string) {
        if (!conversaId) return;
        const { error } = await supabase.from("conversas").update({ atendente_id: atendenteId }).eq("id", conversaId);
        if (error) return toast.error("Não foi possível transferir", { description: error.message });
        toast.success("Conversa transferida");
        atualizarTudo();
    }

    async function assumir() {
        if (!session) return;
        await transferir(session.user.id);
    }

    const numero = conversa ? `CONV-${String(conversa.numero).padStart(4, "0")}` : "";
    const euAtendo = conversa?.atendente_id === session?.user.id;

    return (
        <Dialog open={conversaId != null} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[92vh] max-w-3xl flex-col gap-3">
                <DialogHeader>
                    <DialogTitle className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm text-[var(--primary)]">{numero}</span>
                        <span className="truncate">{conversa?.assunto}</span>
                        {conversa && <Badge variant="outline" className="text-[10px]">{ROTULO_CANAL[conversa.canal]}</Badge>}
                    </DialogTitle>
                    <DialogDescription className="flex flex-wrap items-center gap-2">
                        {conversa && (
                            <>
                                <span>{conversa.responsaveis.nome}{conversa.aluno_nome ? ` · aluno ${conversa.aluno_nome}` : ""}</span>
                                <EditarResponsavelButton responsavelId={conversa.responsaveis.id} nome={conversa.responsaveis.nome} />
                            </>
                        )}
                    </DialogDescription>
                </DialogHeader>

                {conversa && (
                    <div className="flex flex-wrap items-center gap-2">
                        <Select value={conversa.status} onValueChange={(v) => mudarStatus(v as ConversaStatus)}>
                            <SelectTrigger className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                {COLUNAS_CONVERSA.map((c) => (
                                    <SelectItem key={c.status} value={c.status}>{c.label}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Select value={conversa.atendente_id ?? "__ninguem__"} onValueChange={(v) => v !== "__ninguem__" && transferir(v)}>
                            <SelectTrigger className="h-8 w-48 text-xs"><SelectValue placeholder="Sem atendente" /></SelectTrigger>
                            <SelectContent>
                                {(equipe ?? []).map((p) => (
                                    <SelectItem key={p.id} value={p.id}>{p.full_name ?? p.email}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Button size="sm" variant="outline" className="h-8 rounded-full text-xs" onClick={assumir} disabled={euAtendo}>
                            <UserCheck className="h-3.5 w-3.5" /> {euAtendo ? "Você está atendendo" : "Assumir"}
                        </Button>
                        <span className="ml-auto text-xs text-[var(--text-muted)]">{conversa.responsaveis.telefone ?? conversa.responsaveis.email}</span>
                    </div>
                )}

                <div className="flex gap-1 border-b border-[var(--border)]">
                    {(["conversa", "historico"] as const).map((a) => (
                        <button
                            key={a}
                            type="button"
                            onClick={() => setAba(a)}
                            className={cn("-mb-px border-b-2 px-3 py-1.5 text-sm", aba === a ? "border-[var(--primary)] font-medium" : "border-transparent text-[var(--text-muted)]")}
                        >
                            {a === "conversa" ? "Conversa" : "Histórico do responsável"}
                        </button>
                    ))}
                </div>

                {aba === "conversa" ? (
                    <div className="min-h-[260px] flex-1 space-y-3 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg-main)] p-3">
                        {(mensagens ?? []).map((m) => {
                            if (m.interna) {
                                return (
                                    <div key={m.id} className="flex justify-center">
                                        <div className="max-w-[85%] rounded-lg border border-dashed border-[#d97706] bg-[#FEF3C7] px-3 py-2 text-xs text-[#92400E]">
                                            <p className="mb-0.5 flex items-center gap-1 font-semibold"><Lock className="h-3 w-3" /> Nota interna · {m.autor_nome}</p>
                                            {m.anexo_path && <div className="mb-1"><AnexoMensagem path={m.anexo_path} nome={m.anexo_nome ?? "anexo"} tipo={m.anexo_tipo ?? ""} tamanho={m.anexo_tamanho} /></div>}
                                            {m.corpo !== m.anexo_nome && <p className="whitespace-pre-wrap">{m.corpo}</p>}
                                            <p className="mt-1 text-[10px] opacity-80">{formatarDataHora(m.created_at)}</p>
                                        </div>
                                    </div>
                                );
                            }
                            const daEquipe = m.autor_tipo === "equipe";
                            return (
                                <div key={m.id} className={cn("flex", daEquipe ? "justify-end" : "justify-start")}>
                                    <div className={cn("max-w-[80%] rounded-2xl px-3 py-2 text-sm", daEquipe ? "bg-[var(--primary)] text-white" : "border border-[var(--border)] bg-[var(--bg-card)]")}>
                                        <p className={cn("mb-0.5 text-[11px] font-semibold", daEquipe ? "text-white/80" : "text-[var(--text-muted)]")}>
                                            {m.autor_nome ?? (daEquipe ? "Equipe" : "Responsável")}
                                        </p>
                                        {m.anexo_path && <div className="mb-1"><AnexoMensagem path={m.anexo_path} nome={m.anexo_nome ?? "anexo"} tipo={m.anexo_tipo ?? ""} tamanho={m.anexo_tamanho} /></div>}
                                        {m.corpo !== m.anexo_nome && <p className="whitespace-pre-wrap">{m.corpo}</p>}
                                        <p className={cn("mt-1 text-[10px]", daEquipe ? "text-white/70" : "text-[var(--text-muted)]")}>
                                            {formatarDataHora(m.created_at)} · {tempoRelativo(m.created_at)}
                                        </p>
                                    </div>
                                </div>
                            );
                        })}
                        <div ref={fimRef} />
                    </div>
                ) : (
                    <div className="min-h-[260px] flex-1 space-y-4 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg-main)] p-3 text-sm">
                        <div>
                            <p className="mb-2 font-semibold">Conversas deste responsável</p>
                            {(historico?.conversas ?? []).map((c) => (
                                <p key={c.id} className="text-xs text-[var(--text-muted)]">
                                    CONV-{String(c.numero).padStart(4, "0")} · {c.assunto} · {COLUNAS_CONVERSA.find((x) => x.status === c.status)?.label} · {tempoRelativo(c.ultima_mensagem_em)}
                                </p>
                            ))}
                            {(historico?.conversas ?? []).length === 0 && <p className="text-xs text-[var(--text-muted)]">Nenhuma conversa.</p>}
                        </div>
                        <div>
                            <p className="mb-2 font-semibold">Visitas</p>
                            {(historico?.visitas ?? []).map((v) => (
                                <p key={v.id} className="text-xs text-[var(--text-muted)] capitalize">
                                    {formatarDataCurta(v.agenda_horarios.data)} · {formatarHora(v.agenda_horarios.hora_inicio)} · {v.aluno_nome ?? "sem aluno"} · {v.status}
                                </p>
                            ))}
                            {(historico?.visitas ?? []).length === 0 && <p className="text-xs text-[var(--text-muted)]">Nenhuma visita.</p>}
                        </div>
                    </div>
                )}

                {aba === "conversa" && conversaId && (
                    <Composer
                        conversaId={conversaId}
                        onEnviar={enviar}
                        enviando={enviando}
                        nota={modo === "nota"}
                        placeholder={modo === "nota" ? "Nota visível só para a equipe…" : "Responder ao responsável…"}
                        rapidas={rapidas ?? []}
                        onGerenciarRapidas={() => setGerenciandoRapidas(true)}
                        barraExtra={
                            <>
                                <button
                                    type="button"
                                    onClick={() => setModo("resposta")}
                                    className={cn("flex items-center gap-1 rounded-full px-3 py-1 text-xs", modo === "resposta" ? "bg-[var(--primary)] text-white" : "border border-[var(--border)]")}
                                >
                                    <MessageSquare className="h-3 w-3" /> Resposta
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setModo("nota")}
                                    className={cn("flex items-center gap-1 rounded-full px-3 py-1 text-xs", modo === "nota" ? "bg-[#d97706] text-white" : "border border-[var(--border)]")}
                                >
                                    <Lock className="h-3 w-3" /> Nota interna
                                </button>
                            </>
                        }
                    />
                )}
            </DialogContent>
            <RespostasRapidasDialog open={gerenciandoRapidas} onOpenChange={setGerenciandoRapidas} />
        </Dialog>
    );
}
