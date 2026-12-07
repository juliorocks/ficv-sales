import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.47.10";

/** Cliente com service role — só usado dentro das Edge Functions, nunca no browser.
 *  A Escola vive no schema `escola` do banco único (a Faculdade é o `public`); `auth` é compartilhado. */
export function supabaseAdmin(): SupabaseClient {
    return createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
        { auth: { persistSession: false }, db: { schema: "escola" } },
    );
}
