import type { Role } from "@/types/database";

export const ROLES = ["admin", "supervisor", "agente"] as const satisfies readonly Role[];

export const ROLE_LABELS: Record<Role, string> = {
    admin: "Admin",
    supervisor: "Supervisor",
    agente: "Agente",
    responsavel: "Responsável",
};

/** Quem pode excluir registros dos módulos (Lista de Espera, Transferências).
 * Agente só cria e edita. Espelha a policy `*_delete_supervisor` no banco. */
export function canDeleteRecords(role: Role | null | undefined): boolean {
    return role === "admin" || role === "supervisor";
}
