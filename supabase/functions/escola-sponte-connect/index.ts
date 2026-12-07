import { serve } from "https://deno.land/std@0.177.1/http/server.ts";
import { corsHeaders, json } from "../_shared/escola/cors.ts";
import { supabaseAdmin } from "../_shared/escola/supabase-admin.ts";
import { quem, ehEquipe, ehAdmin, ehCron } from "../_shared/escola/acesso.ts";
import { testConnection } from "../_shared/escola/sponte-client.ts";

// Conecta, testa ou desconecta a integração com o Sponte.
// body: { action: "connect", codigo_cliente, token } | { action: "disconnect" } | { action: "test" }
serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

    try {
        const body = await req.json().catch(() => ({}));
        const action = body.action ?? "connect";
        const db = supabaseAdmin();
        if (!ehAdmin(await quem(req, db))) return json({ ok: false, error: "Apenas administradores." }, 403);

        if (action === "disconnect") {
            const { error } = await db
                .from("integrations")
                .update({ status: "disconnected", credentials: {}, last_error: null })
                .eq("provider", "sponte");
            if (error) throw new Error(error.message);
            return json({ ok: true, status: "disconnected" });
        }

        if (action === "test") {
            const { data, error } = await db
                .from("integrations")
                .select("credentials")
                .eq("provider", "sponte")
                .single();
            if (error) throw new Error(error.message);
            const creds = data?.credentials as { codigo_cliente?: string; token?: string } | null;
            if (!creds?.codigo_cliente || !creds?.token) {
                return json({ ok: false, error: "Nenhuma credencial salva ainda." }, 400);
            }
            await testConnection({ codigo_cliente: creds.codigo_cliente, token: creds.token });
            return json({ ok: true });
        }

        // action === "connect"
        const codigo_cliente = String(body.codigo_cliente ?? "").trim();
        const token = String(body.token ?? "").trim();
        if (!codigo_cliente || !token) {
            return json({ ok: false, error: "Informe o código do cliente e o token." }, 400);
        }

        await testConnection({ codigo_cliente, token });

        const { error } = await db
            .from("integrations")
            .update({
                status: "connected",
                credentials: { codigo_cliente, token },
                last_error: null,
            })
            .eq("provider", "sponte");
        if (error) throw new Error(error.message);

        return json({ ok: true, status: "connected" });
    } catch (error) {
        // Não persiste nada em caso de falha: uma tentativa de reconexão com
        // credenciais erradas não deve derrubar o status de uma conexão já válida.
        return json({ ok: false, error: (error as Error).message }, 400);
    }
});
