import type { SupabaseClient } from "npm:@supabase/supabase-js@2.47.10";

// O login (auth.users) é compartilhado com a Faculdade: um JWT válido NÃO significa acesso à Escola.
// Acesso à Escola = linha ativa em escola.profiles. Toda função que não é pública passa por aqui.
export interface Quem { id: string; role: string }

const STAFF = ["admin", "supervisor", "agente"];

export async function quem(req: Request, db: SupabaseClient): Promise<Quem | null> {
    const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    if (!jwt) return null;
    const { data: { user }, error } = await db.auth.getUser(jwt);
    if (error || !user) return null;
    const { data } = await db.from("profiles").select("role, active").eq("id", user.id).maybeSingle();
    if (!data?.active) return null;
    return { id: user.id, role: data.role };
}

export const ehEquipe = (q: Quem | null) => !!q && STAFF.includes(q.role);
export const ehAdmin = (q: Quem | null) => q?.role === "admin";

// Cron do Postgres (public.cron_call): chave interna em public.app_internal, header x-cron-key.
export async function ehCron(req: Request, db: SupabaseClient): Promise<boolean> {
    const k = req.headers.get("x-cron-key");
    if (!k) return false;
    const { data } = await db.schema("public").from("app_internal").select("value").eq("key", "cron_key").maybeSingle();
    return !!data?.value && data.value === k;
}
