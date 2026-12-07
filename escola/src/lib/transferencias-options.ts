// Opções curadas de Transferências — valores reais da planilha "Transferência
// 2026/2027" da Cidade Viva Academy. `text` livre no banco (não enum), então
// crescer essa lista não exige migration.

export const TRANSFERENCIA_STATUS = ["Sem situação", "Pronto", "Em Produção", "Falta Histórico Anterior", "Aguardando Notas", "Não se Aplica", "Não Formalizada"] as const;

export const TRANSFERENCIA_RESULTADO = ["Concluída", "Cancelada"] as const;

/** Cor do dropdown de status: verde (concluído/sem pendência), amarelo (em andamento), vermelho (pendência). */
export function transferenciaStatusTom(value: string | null): "success" | "warning" | "destructive" | "neutral" {
    if (value === "Pronto" || value === "Não se Aplica") return "success";
    if (value === "Em Produção" || value === "Aguardando Notas") return "warning";
    if (value === "Falta Histórico Anterior" || value === "Não Formalizada") return "destructive";
    return "neutral";
}

/** Cor do dropdown de resultado: amarelo (em aberto), verde (concluída), vermelho (cancelada). */
export function transferenciaResultadoTom(value: string | null): "success" | "warning" | "destructive" {
    if (value === "Concluída") return "success";
    if (value === "Cancelada") return "destructive";
    return "warning";
}

export function transferenciaStatusVariant(value: string): "success" | "warning" | "destructive" | "secondary" {
    if (value === "Pronto") return "success";
    if (value === "Falta Histórico Anterior") return "destructive";
    if (value === "Em Produção" || value === "Aguardando Notas") return "warning";
    return "secondary";
}

export function transferenciaResultadoVariant(value: string | null): "success" | "destructive" | "outline" {
    if (value === "Concluída") return "success";
    if (value === "Cancelada") return "destructive";
    return "outline";
}
