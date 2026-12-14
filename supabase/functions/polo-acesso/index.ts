// polo-acesso — o admin cria, lista, redefine e remove os logins do portal do polo (JWT de admin).
//   listar { polo_id } | criar { polo_id, email, nome, base } | redefinir { user_id, base } | remover { user_id } | ativar { user_id, ativo }
import { pg } from "../_shared/db.ts";
import { emailLayout, escHtml, sendEmail } from "../_shared/email.ts";

const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const j = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const BASE = /^https:\/\/[a-z0-9.-]+(:\d+)?$/i;

function senhaTemporaria(): string {
    const a = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    const b = crypto.getRandomValues(new Uint8Array(10));
    return Array.from(b, (x) => a[x % a.length]).join("");
}
async function avisar(email: string, nome: string, polo: string, senha: string, base: string, novo: boolean) {
    if (!BASE.test(base)) return { ok: false, error: "base inválida" };
    const url = `${base}/polo`;
    const html = emailLayout(novo ? "Seu acesso ao portal do polo" : "Nova senha de acesso", `<p>Olá, ${escHtml(nome)}.</p>
<p>${novo ? `Foi criado o seu acesso ao portal do polo <b>${escHtml(polo)}</b>, onde você acompanha suas matrículas, comissões e materiais de divulgação.` : "Sua senha de acesso ao portal do polo foi redefinida."}</p>
<p>E-mail: <b>${escHtml(email)}</b><br>Senha temporária: <b>${escHtml(senha)}</b></p><p>No primeiro acesso você escolhe uma senha nova.</p>`, { label: "Entrar no portal do polo", url });
    return await sendEmail(email, novo ? "Seu acesso ao portal do polo" : "Nova senha do portal do polo", html);
}

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    const db = pg();
    try {
        const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
        if (!jwt) return j({ error: "Não autenticado." }, 401);
        const { data: { user }, error: uErr } = await db.auth.getUser(jwt);
        if (uErr || !user) return j({ error: "Sessão inválida." }, 401);
        const { data: me } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
        if (me?.role !== "admin") return j({ error: "Só administradores." }, 403);

        const b = await req.json().catch(() => ({}));
        const base = String(b.base ?? "");
        if (b.action === "listar") {
            const { data } = await db.from("polo_usuarios").select("user_id,nome,email,ativo,ultimo_acesso,criado_em").eq("polo_id", String(b.polo_id)).order("criado_em");
            return j({ usuarios: data ?? [] });
        }
        if (b.action === "criar") {
            const email = String(b.email ?? "").trim().toLowerCase();
            const nome = String(b.nome ?? "").trim();
            if (!nome || !EMAIL.test(email)) return j({ error: "Informe nome e um e-mail válido." }, 400);
            const { data: po } = await db.from("polos").select("id,nome").eq("id", String(b.polo_id)).maybeSingle();
            if (!po) return j({ error: "Polo não encontrado." }, 404);
            const { data: ja } = await db.from("polo_usuarios").select("user_id").eq("email", email).maybeSingle();
            if (ja) return j({ error: "Este e-mail já tem acesso a um polo." }, 409);
            const senha = senhaTemporaria();
            const { data: c, error: cErr } = await db.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { polo: true, full_name: nome, must_change: true } });
            if (cErr) return j({ error: /already|registered/i.test(cErr.message) ? "Este e-mail já tem login no sistema (equipe ou aluno). Use outro e-mail para o polo." : cErr.message }, 409);
            const { error: iErr } = await db.from("polo_usuarios").insert({ user_id: c.user.id, polo_id: po.id, nome, email });
            if (iErr) { await db.auth.admin.deleteUser(c.user.id); throw iErr; }
            const em = await avisar(email, nome, po.nome, senha, base, true);
            return j({ ok: true, senha, email_enviado: em.ok, email_erro: em.ok ? null : em.error });
        }
        const uid = String(b.user_id ?? "");
        const { data: pu } = uid ? await db.from("polo_usuarios").select("user_id,nome,email,polo_id").eq("user_id", uid).maybeSingle() : { data: null };
        if (!pu) return j({ error: "Acesso não encontrado." }, 404);
        if (b.action === "redefinir") {
            const senha = senhaTemporaria();
            const { error } = await db.auth.admin.updateUserById(uid, { password: senha, user_metadata: { polo: true, full_name: pu.nome, must_change: true } });
            if (error) throw error;
            const { data: po } = await db.from("polos").select("nome").eq("id", pu.polo_id).maybeSingle();
            const em = await avisar(pu.email, pu.nome, po?.nome ?? "", senha, base, false);
            return j({ ok: true, senha, email_enviado: em.ok, email_erro: em.ok ? null : em.error });
        }
        if (b.action === "ativar") {
            await db.from("polo_usuarios").update({ ativo: !!b.ativo }).eq("user_id", uid);
            return j({ ok: true });
        }
        if (b.action === "remover") {
            await db.from("polo_usuarios").delete().eq("user_id", uid);
            await db.auth.admin.deleteUser(uid);
            return j({ ok: true });
        }
        return j({ error: "Ação inválida." }, 400);
    } catch (e) {
        console.error("polo-acesso:", (e as Error).message);
        return j({ error: "Erro interno." }, 500);
    }
});
