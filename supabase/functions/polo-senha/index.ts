// polo-senha — "esqueci minha senha" do portal do polo (pública).
//   pedir { email, base }  -> manda um link de uso único (1 h) se o e-mail for de um acesso ativo; a resposta é sempre a mesma
//   redefinir { token, senha } -> grava a nova senha
import { pg } from "../_shared/db.ts";
import { emailLayout, sendEmail } from "../_shared/email.ts";

const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const j = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const BASE = /^https:\/\/[a-z0-9.-]+(:\d+)?$/i;
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (t: string) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))));

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    const db = pg();
    try {
        const b = await req.json().catch(() => ({}));
        if (b.action === "pedir") {
            const email = String(b.email ?? "").trim().toLowerCase();
            const base = String(b.base ?? "");
            const resposta = { ok: true };
            if (!email || email.length > 200 || !BASE.test(base)) return j(resposta);
            const { data: u } = await db.from("polo_usuarios").select("user_id,nome,email,ativo,polo_id").eq("email", email).maybeSingle();
            if (!u || !u.ativo) return j(resposta);
            const { data: po } = await db.from("polos").select("ativo").eq("id", u.polo_id).maybeSingle();
            if (!po?.ativo) return j(resposta);
            const { data: rec } = await db.from("polo_reset_senha").select("criado_em").eq("user_id", u.user_id).gte("criado_em", new Date(Date.now() - 5 * 60_000).toISOString()).limit(1);
            if (rec?.length) return j(resposta);
            const token = hex(crypto.getRandomValues(new Uint8Array(32)));
            await db.from("polo_reset_senha").insert({ user_id: u.user_id, token_hash: await sha(token), expira_em: new Date(Date.now() + 3600_000).toISOString() });
            const html = emailLayout("Redefinir senha do portal do polo", `<p>Olá, ${u.nome.replace(/[<>&]/g, "")}.</p><p>Recebemos um pedido para redefinir a sua senha. O link vale por 1 hora e só pode ser usado uma vez. Se não foi você, ignore este e-mail.</p>`,
                { label: "Escolher nova senha", url: `${base}/polo?redefinir=${token}` });
            const r = await sendEmail(u.email, "Redefinir senha do portal do polo", html);
            if (!r.ok) console.error("polo-senha e-mail:", r.error);
            return j(resposta);
        }
        if (b.action === "redefinir") {
            const token = String(b.token ?? ""), senha = String(b.senha ?? "");
            if (!/^[0-9a-f]{64}$/.test(token)) return j({ error: "Link inválido ou vencido." }, 400);
            if (senha.length < 8) return j({ error: "Use pelo menos 8 caracteres." }, 400);
            const { data: r } = await db.from("polo_reset_senha").select("id,user_id,expira_em,usado_em").eq("token_hash", await sha(token)).maybeSingle();
            if (!r || r.usado_em || new Date(r.expira_em) < new Date()) return j({ error: "Link inválido ou vencido. Peça um novo." }, 400);
            const { data: marcado } = await db.from("polo_reset_senha").update({ usado_em: new Date().toISOString() }).eq("id", r.id).is("usado_em", null).select("id");
            if (!marcado?.length) return j({ error: "Link inválido ou vencido. Peça um novo." }, 400);
            const { error } = await db.auth.admin.updateUserById(r.user_id, { password: senha, user_metadata: { must_change: false } });
            if (error) return j({ error: "Não foi possível salvar a senha." }, 400);
            return j({ ok: true });
        }
        return j({ error: "Ação inválida." }, 400);
    } catch (e) {
        console.error("polo-senha:", (e as Error).message);
        return j({ error: "Erro interno." }, 500);
    }
});
