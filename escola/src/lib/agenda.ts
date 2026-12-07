import type { AgendamentoStatus } from "@/types/database";

/** Fuso das datas e horários de atendimento (espelha a função portal_agendar no banco). */
export const TZ = "America/Sao_Paulo";

export const STATUS_AGENDAMENTO: Record<AgendamentoStatus, { label: string; tom: "neutral" | "success" | "destructive" }> = {
    agendado: { label: "Agendado", tom: "neutral" },
    realizado: { label: "Realizado", tom: "success" },
    nao_compareceu: { label: "Não compareceu", tom: "destructive" },
    cancelado: { label: "Cancelado", tom: "neutral" },
};

export const STATUS_AGENDAMENTO_LISTA = Object.keys(STATUS_AGENDAMENTO) as AgendamentoStatus[];

/** Caminho público do link de agendamento (válido por 36h). */
export function caminhoLinkAgendamento(token: string) {
    return `/portal/agendar/${token}`;
}

/** Caminho do convite para o responsável criar a conta. */
export function caminhoConvite(token: string) {
    return `/portal/convite/${token}`;
}

export function urlAbsoluta(caminho: string) {
    return `${window.location.origin}${caminho}`;
}

/** Data ISO (AAAA-MM-DD) no fuso local do navegador. */
export function isoLocal(d: Date) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const dia = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${dia}`;
}

export function formatarDataCurta(iso: string) {
    return new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
}

export function formatarDataLonga(iso: string) {
    return new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
}

export function formatarDataHora(iso: string) {
    return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** "08:30:00" → "08:30" */
export function formatarHora(hora: string) {
    return hora.slice(0, 5);
}

/** Contagem regressiva em HH:MM:SS (acima de 99h o número de horas simplesmente cresce). */
export function formatarContagem(ms: number) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

/** Horário de atendimento já passou? Compara no fuso de São Paulo (-03:00, sem horário de verão), como o banco. */
export function horarioPassou(data: string, hora: string) {
    return new Date(`${data}T${hora.slice(0, 5)}:00-03:00`).getTime() <= Date.now();
}

/**
 * Tempo que falta, em linguagem simples: acima de 1 dia mostra dias e horas ("4 dias e 11h"),
 * abaixo disso mostra o cronômetro HH:MM:SS.
 */
export function formatarFaltando(ms: number) {
    if (ms < 24 * 60 * 60 * 1000) return formatarContagem(ms);
    const totalHoras = Math.floor(ms / (60 * 60 * 1000));
    const dias = Math.floor(totalHoras / 24);
    const horas = totalHoras % 24;
    const diasTxt = `${dias} ${dias === 1 ? "dia" : "dias"}`;
    return horas > 0 ? `${diasTxt} e ${horas}h` : diasTxt;
}

/** Cores de cada situação do agendamento (fundo, texto e borda). */
export const CORES_STATUS_AGENDAMENTO: Record<AgendamentoStatus, { fundo: string; texto: string; borda: string }> = {
    agendado: { fundo: "#DBEAFE", texto: "#1E40AF", borda: "#93C5FD" },
    realizado: { fundo: "#DCFCE7", texto: "#166534", borda: "#86EFAC" },
    nao_compareceu: { fundo: "#FEE2E2", texto: "#991B1B", borda: "#FCA5A5" },
    cancelado: { fundo: "#F3F4F6", texto: "#374151", borda: "#D1D5DB" },
};
