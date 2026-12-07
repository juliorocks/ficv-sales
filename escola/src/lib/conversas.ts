import type { ConversaStatus } from "@/types/database";

/** Colunas do kanban, na ordem da tela. Cor = faixa do topo da coluna. */
export const COLUNAS_CONVERSA: { status: ConversaStatus; label: string; cor: string; descricao: string }[] = [
    { status: "nao_contatado", label: "Não Contatado", cor: "#2563eb", descricao: "Ninguém respondeu ainda" },
    { status: "aguardando", label: "Aguardando", cor: "#7c3aed", descricao: "Esperando resposta do responsável" },
    { status: "agendado", label: "Agendado", cor: "#0d9488", descricao: "Visita ou reunião marcada" },
    { status: "em_contato", label: "Em contato", cor: "#ea580c", descricao: "Equipe trabalhando no caso" },
    { status: "sem_resposta", label: "Sem Resposta", cor: "#dc2626", descricao: "Responsável não respondeu" },
    { status: "perdeu_prazo", label: "Perdeu o Prazo", cor: "#6b7280", descricao: "Prazo encerrou sem retorno" },
];

export const STATUS_CONVERSA_LABEL = Object.fromEntries(COLUNAS_CONVERSA.map((c) => [c.status, c.label])) as Record<ConversaStatus, string>;

/** "há 2 dias", "há 3 horas", "agora" — usado nos cards para mostrar há quanto tempo a conversa mexeu. */
export function tempoRelativo(iso: string) {
    const diffMin = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
    const rtf = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });
    const absMin = Math.abs(diffMin);
    if (absMin < 1) return "agora";
    if (absMin < 60) return rtf.format(diffMin, "minute");
    if (absMin < 60 * 24) return rtf.format(Math.round(diffMin / 60), "hour");
    return rtf.format(Math.round(diffMin / (60 * 24)), "day");
}
