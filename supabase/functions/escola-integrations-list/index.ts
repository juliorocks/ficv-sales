import { serve } from "https://deno.land/std@0.177.1/http/server.ts";
import { corsHeaders, json } from "../_shared/escola/cors.ts";
import { supabaseAdmin } from "../_shared/escola/supabase-admin.ts";
import { quem, ehEquipe, ehAdmin, ehCron } from "../_shared/escola/acesso.ts";

// Lista as integrações com as credenciais mascaradas — o frontend nunca
// recebe o segredo completo, só um preview (últimos 4 caracteres).
function maskCredentials(provider: string, credentials: Record<string, unknown>) {
    if (provider === "sponte") {
        const token = typeof credentials.token === "string" ? credentials.token : "";
        return {
            codigo_cliente: credentials.codigo_cliente ?? null,
            token_preview: token ? `••••${token.slice(-4)}` : null,
        };
    }
    return {};
}

serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

    try {
        const db = supabaseAdmin();
        if (!ehEquipe(await quem(req, db))) return json({ error: "Sem acesso." }, 403);
        const { data, error } = await db
            .from("integrations")
            .select("provider, display_name, status, last_sync_at, last_sync_status, last_error, credentials, updated_at")
            .order("provider");

        if (error) throw new Error(error.message);

        const integrations = (data ?? []).map((row) => ({
            provider: row.provider,
            display_name: row.display_name,
            status: row.status,
            last_sync_at: row.last_sync_at,
            last_sync_status: row.last_sync_status,
            last_error: row.last_error,
            updated_at: row.updated_at,
            credential_preview: maskCredentials(row.provider, (row.credentials as Record<string, unknown>) ?? {}),
        }));

        return json({ integrations });
    } catch (error) {
        return json({ error: (error as Error).message }, 400);
    }
});
