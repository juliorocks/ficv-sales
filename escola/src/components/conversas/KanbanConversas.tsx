import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { COLUNAS_CONVERSA, tempoRelativo } from "@/lib/conversas";
import { formatarContagem, formatarDataCurta, formatarFaltando, formatarHora, isoLocal } from "@/lib/agenda";
import { useAgora } from "@/hooks/useAgora";
import { ConversaDialog } from "@/components/conversas/ConversaDialog";
import { Bell } from "lucide-react";
import { useRealtimeTabela } from "@/hooks/useRealtimeTabela";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ConversaStatus } from "@/types/database";

/** Linha da visão conversas_kanban (conversa + responsável + prazos). */
export interface ConversaCard {
    id: string;
    numero: number;
    assunto: string;
    aluno_nome: string | null;
    status: ConversaStatus;
    canal: "portal" | "whatsapp" | "email";
    ultimo_autor: "responsavel" | "equipe" | null;
    ultima_mensagem_em: string;
    responsavel_nome: string;
    atendente_nome: string | null;
    prazo_agendar_ate: string | null;
    visita_em: string | null;
    nao_lidas_equipe: number;
}

/** Abaixo de 2 horas, o cronômetro do prazo fica vermelho. */
const URGENTE_MS = 2 * 60 * 60 * 1000;

/** Kanban das conversas: busca, ordenação, filtro de datas, cronômetros e arrastar para mudar a coluna. */
export function KanbanConversas() {
    const queryClient = useQueryClient();
    const agora = useAgora();
    const [arrastando, setArrastando] = useState<string | null>(null);
    const [colunaAlvo, setColunaAlvo] = useState<ConversaStatus | null>(null);
    const [abertaId, setAbertaId] = useState<string | null>(null);
    const [busca, setBusca] = useState("");
    const [ordem, setOrdem] = useState<"proximos" | "recentes" | "antigos">("proximos");
    const [de, setDe] = useState("");
    const [ate, setAte] = useState("");

    const { data, isLoading } = useQuery({
        queryKey: ["conversas-kanban"],
        queryFn: async () => {
            const { data: rows, error } = await supabase
                .from("conversas_kanban")
                .select("*")
                .order("ultima_mensagem_em", { ascending: false })
                .limit(1000);
            if (error) throw error;
            return rows as ConversaCard[];
        },
    });

    useRealtimeTabela("conversas-kanban", [
        { tabela: "conversas", queryKey: ["conversas-kanban"] },
        { tabela: "agendamentos", queryKey: ["conversas-kanban"] },
        { tabela: "conversa_mensagens", queryKey: ["conversas-kanban"] },
    ]);

    const filtradas = useMemo(() => {
        const termo = busca.trim().toLowerCase();
        return (data ?? [])
            .filter((c) => {
                if (termo) {
                    const alvo = [c.assunto, c.responsavel_nome, c.aluno_nome ?? "", `conv-${String(c.numero).padStart(4, "0")}`].join(" ").toLowerCase();
                    if (!alvo.includes(termo)) return false;
                }
                const dia = isoLocal(new Date(c.ultima_mensagem_em));
                if (de && dia < de) return false;
                if (ate && dia > ate) return false;
                return true;
            })
            .sort((a, b) => {
                const porMensagem = new Date(a.ultima_mensagem_em).getTime() - new Date(b.ultima_mensagem_em).getTime();
                if (ordem === "recentes") return -porMensagem;
                if (ordem === "antigos") return porMensagem;
                // Padrão: visitas e prazos mais próximos primeiro; o resto pela última mensagem.
                const chaveA = a.status === "agendado" ? a.visita_em : a.status === "aguardando" ? a.prazo_agendar_ate : null;
                const chaveB = b.status === "agendado" ? b.visita_em : b.status === "aguardando" ? b.prazo_agendar_ate : null;
                if (chaveA && chaveB) return new Date(chaveA).getTime() - new Date(chaveB).getTime();
                if (chaveA) return -1;
                if (chaveB) return 1;
                return -porMensagem;
            });
    }, [data, busca, ordem, de, ate]);

    const porColuna = useMemo(() => {
        const mapa = new Map<ConversaStatus, ConversaCard[]>();
        for (const c of COLUNAS_CONVERSA) mapa.set(c.status, []);
        for (const c of filtradas) mapa.get(c.status)?.push(c);
        return mapa;
    }, [filtradas]);

    async function mover(id: string, status: ConversaStatus) {
        const atual = (data ?? []).find((c) => c.id === id);
        if (!atual || atual.status === status) return;
        queryClient.setQueryData<ConversaCard[]>(["conversas-kanban"], (lista) =>
            (lista ?? []).map((c) => (c.id === id ? { ...c, status } : c)),
        );
        const { error } = await supabase.from("conversas").update({ status }).eq("id", id);
        if (error) {
            toast.error("Não foi possível mover", { description: error.message });
            queryClient.invalidateQueries({ queryKey: ["conversas-kanban"] });
        }
    }

    return (
        <>
            <div className="mb-4 flex flex-wrap items-end gap-3">
                <div className="relative min-w-[240px] flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                    <Input className="pl-9" placeholder="Buscar por responsável, aluno, assunto ou número…" value={busca} onChange={(e) => setBusca(e.target.value)} />
                </div>
                <div className="space-y-1">
                    <p className="text-xs text-[var(--text-muted)]">De (última mensagem)</p>
                    <Input type="date" className="w-40" value={de} onChange={(e) => setDe(e.target.value)} />
                </div>
                <div className="space-y-1">
                    <p className="text-xs text-[var(--text-muted)]">Até</p>
                    <Input type="date" className="w-40" value={ate} onChange={(e) => setAte(e.target.value)} />
                </div>
                <Select value={ordem} onValueChange={(v) => setOrdem(v as "proximos" | "recentes" | "antigos")}>
                    <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="proximos">Mais próximos primeiro</SelectItem>
                        <SelectItem value="recentes">Mais recentes</SelectItem>
                        <SelectItem value="antigos">Mais antigos</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            <div className="grid gap-3 overflow-x-auto pb-2 lg:grid-cols-6">
                {COLUNAS_CONVERSA.map((col) => {
                    const cards = porColuna.get(col.status) ?? [];
                    const destacando = colunaAlvo === col.status && arrastando != null;
                    return (
                        <div
                            key={col.status}
                            onDragOver={(e) => {
                                if (!arrastando) return;
                                e.preventDefault();
                                setColunaAlvo(col.status);
                            }}
                            onDragLeave={() => setColunaAlvo((c) => (c === col.status ? null : c))}
                            onDrop={(e) => {
                                e.preventDefault();
                                if (arrastando) mover(arrastando, col.status);
                                setArrastando(null);
                                setColunaAlvo(null);
                            }}
                            className={cn(
                                "flex min-h-[420px] min-w-[220px] flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-card)] transition-colors",
                                destacando && "bg-[var(--bg-card-hover)]",
                            )}
                            style={{ borderTop: `3px solid ${col.cor}` }}
                        >
                            <div className="flex items-start justify-between gap-2 px-3 pb-2 pt-3">
                                <div>
                                    <p className="text-sm font-semibold text-[var(--text-main)]">{col.label}</p>
                                    <p className="text-[11px] text-[var(--text-muted)]">{col.descricao}</p>
                                </div>
                                <span className="rounded-full bg-[var(--bg-card-hover)] px-2 py-0.5 text-xs font-semibold">{cards.length}</span>
                            </div>
                            <div className="flex-1 space-y-2 overflow-y-auto p-2">
                                {isLoading && <Skeleton className="h-20 w-full" />}
                                {cards.map((c) => (
                                    <CardConversa
                                        key={c.id}
                                        card={c}
                                        agora={agora}
                                        onArrastar={() => setArrastando(c.id)}
                                        onSoltarArrasto={() => {
                                            setArrastando(null);
                                            setColunaAlvo(null);
                                        }}
                                        onAbrir={() => setAbertaId(c.id)}
                                    />
                                ))}
                                {!isLoading && cards.length === 0 && (
                                    <p className="px-2 py-6 text-center text-xs text-[var(--text-muted)]">Nenhuma conversa</p>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            <ConversaDialog conversaId={abertaId} onOpenChange={(o) => !o && setAbertaId(null)} />
        </>
    );
}

function CardConversa({
    card: c,
    agora,
    onArrastar,
    onSoltarArrasto,
    onAbrir,
}: {
    card: ConversaCard;
    agora: number;
    onArrastar: () => void;
    onSoltarArrasto: () => void;
    onAbrir: () => void;
}) {
    return (
        <div
            draggable
            onDragStart={onArrastar}
            onDragEnd={onSoltarArrasto}
            onClick={onAbrir}
            className="cursor-grab rounded-lg border border-[var(--border)] bg-[var(--bg-main)] p-2.5 text-left shadow-sm transition hover:shadow-md active:cursor-grabbing"
        >
            <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[var(--primary)]">CONV-{String(c.numero).padStart(4, "0")}</span>
                <div className="flex items-center gap-1">
                    {c.nao_lidas_equipe > 0 && (
                        <span className="flex items-center gap-1 rounded-full bg-[#dc2626] px-1.5 py-0.5 text-[10px] font-semibold text-white" title="Mensagens do responsável ainda não lidas">
                            <span className="relative flex h-2 w-2">
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
                                <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
                            </span>
                            <Bell className="h-3 w-3" /> {c.nao_lidas_equipe}
                        </span>
                    )}
                    {c.canal !== "portal" && <Badge variant="outline" className="text-[10px]">{c.canal === "whatsapp" ? "WhatsApp" : "E-mail"}</Badge>}
                    {c.ultimo_autor === "responsavel" && <Badge variant="secondary" className="text-[10px]">Responsável respondeu</Badge>}
                </div>
            </div>
            <p className="mt-1 line-clamp-2 text-sm font-medium text-[var(--text-main)]">{c.assunto}</p>
            <p className="mt-1 truncate text-xs text-[var(--text-muted)]">{c.responsavel_nome}</p>
            {c.aluno_nome && <p className="truncate text-[11px] text-[var(--text-muted)]">Aluno: {c.aluno_nome}</p>}

            {c.status === "aguardando" && c.prazo_agendar_ate && (
                <Cronometro
                    titulo="Prazo para agendar"
                    ms={new Date(c.prazo_agendar_ate).getTime() - agora}
                />
            )}
            {c.status === "aguardando" && !c.prazo_agendar_ate && (
                <p className="mt-2 text-[11px] text-[var(--text-muted)]">Sem link de agendamento ativo</p>
            )}
            {c.status === "agendado" && c.visita_em && (
                <div className="mt-2 space-y-1 rounded-md bg-[#CCFBF1] px-2 py-1.5 text-[#0F766E] dark:bg-[#134E4A] dark:text-[#99F6E4]">
                    <p className="text-xs font-semibold capitalize">
                        Visita: {formatarDataCurta(isoLocal(new Date(c.visita_em)))} · {formatarHora(new Date(c.visita_em).toTimeString().slice(0, 8))}
                    </p>
                    <p className="font-mono text-[11px]">Faltam {formatarFaltando(new Date(c.visita_em).getTime() - agora)}</p>
                </div>
            )}

            <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                <span className="truncate">{c.atendente_nome ?? "sem atendente"}</span>
                <span className="whitespace-nowrap">{tempoRelativo(c.ultima_mensagem_em)}</span>
            </div>
        </div>
    );
}

function Cronometro({ titulo, ms }: { titulo: string; ms: number }) {
    const urgente = ms < URGENTE_MS;
    return (
        <div className={cn("mt-2 rounded-md px-2 py-1.5", urgente ? "bg-[#FEE2E2] text-[#991b1b] dark:bg-[#7f1d1d] dark:text-[#fecaca]" : "bg-[#DCFCE7] text-[#166534] dark:bg-[#14532d] dark:text-[#bbf7d0]")}>
            <p className="text-[10px] font-semibold uppercase tracking-wider">{titulo}</p>
            <p className="font-mono text-sm font-semibold tabular-nums">{formatarFaltando(ms)}</p>
        </div>
    );
}
