import { serve } from "https://deno.land/std@0.177.1/http/server.ts";
import { corsHeaders, json } from "../_shared/escola/cors.ts";
import { supabaseAdmin } from "../_shared/escola/supabase-admin.ts";
import { quem, ehEquipe, ehAdmin, ehCron } from "../_shared/escola/acesso.ts";

// Gestão de usuários (criar, editar role/equipe/status, redefinir senha).
// Só quem já é admin pode chamar — validado pelo JWT de quem chama.
serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

    try {
        const admin = supabaseAdmin();

        const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
        if (!jwt) return json({ error: "Não autenticado." }, 401);
        const { data: { user }, error: userError } = await admin.auth.getUser(jwt);
        if (userError || !user) return json({ error: "Sessão inválida." }, 401);

        const { data: caller } = await admin.from("profiles").select("role, active").eq("id", user.id).single();
        if (caller?.role !== "admin" || !caller.active) return json({ error: "Apenas administradores podem gerenciar usuários." }, 403);

        const { action, payload } = await req.json();
        const ROLES = ["admin", "supervisor", "agente"];

        if (action === "create") {
            const { email, password, full_name, role, team_id } = payload ?? {};
            if (!email || !password || !full_name) {
                return json({ error: "E-mail, senha e nome são obrigatórios." }, 400);
            }
            if (password.length < 8) {
                return json({ error: "A senha deve ter no mínimo 8 caracteres." }, 400);
            }
            if (role !== undefined && !ROLES.includes(role)) {
                return json({ error: "Papel inválido." }, 400);
            }

            // O login é compartilhado com a Faculdade: se o e-mail já tem conta, só damos acesso à Escola
            // (a senha dela não é tocada). Sem conta, cria o login. Em ambos os casos a linha em
            // escola.profiles é criada aqui (não há gatilho em auth.users).
            const { data: existente } = await admin.rpc("auth_id_por_email", { p_email: email });
            let id = existente as string | null;
            let contaExistente = !!id;
            if (id) {
                const { data: jaTem } = await admin.from("profiles").select("id").eq("id", id).maybeSingle();
                if (jaTem) return json({ error: "Este e-mail já tem acesso à Escola." }, 400);
            } else {
                const { data: created, error: createError } = await admin.auth.admin.createUser({
                    email,
                    password,
                    email_confirm: true,
                    user_metadata: { full_name },
                });
                if (createError) throw createError;
                id = created.user.id;
            }
            const { error: profileError } = await admin
                .from("profiles")
                .insert({ id, email, full_name, role: role ?? "agente", team_id: team_id ?? null });
            if (profileError) throw profileError;

            return json({ ok: true, user: { id, email }, conta_existente: contaExistente });
        }

        if (action === "update_profile") {
            const { userId, full_name, email, role, team_id, active } = payload ?? {};
            if (!userId) return json({ error: "userId é obrigatório." }, 400);
            if (role !== undefined && !ROLES.includes(role)) return json({ error: "Papel inválido." }, 400);
            if (role !== undefined && userId === user.id && role !== "admin") {
                return json({ error: "Você não pode remover seu próprio papel de admin." }, 400);
            }

            const patch: Record<string, unknown> = {};
            if (full_name !== undefined) patch.full_name = full_name;
            if (email !== undefined) patch.email = email;
            if (role !== undefined) patch.role = role;
            if (team_id !== undefined) patch.team_id = team_id;
            if (active !== undefined) patch.active = active;

            if (Object.keys(patch).length > 0) {
                const { error } = await admin.from("profiles").update(patch).eq("id", userId);
                if (error) throw error;
            }
            if (email) {
                const { data: outro } = await admin.rpc("conta_tem_outro_acesso", { p_user: userId });
                if (outro) return json({ error: "Esta conta também acessa a Faculdade: o e-mail de login não pode ser trocado por aqui." }, 400);
                const { error } = await admin.auth.admin.updateUserById(userId, { email });
                if (error) throw error;
            }

            return json({ ok: true });
        }

        if (action === "reset_password") {
            const { userId, password } = payload ?? {};
            if (!userId || !password) return json({ error: "userId e password são obrigatórios." }, 400);
            if (password.length < 8) return json({ error: "A senha deve ter no mínimo 8 caracteres." }, 400);

            const { data: outro } = await admin.rpc("conta_tem_outro_acesso", { p_user: userId });
            if (outro) return json({ error: "Esta conta também acessa a Faculdade: a senha não pode ser redefinida por aqui." }, 400);
            const { error } = await admin.auth.admin.updateUserById(userId, { password });
            if (error) throw error;
            return json({ ok: true });
        }

        if (action === "delete") {
            const { userId } = payload ?? {};
            if (!userId) return json({ error: "userId é obrigatório." }, 400);
            if (userId === user.id) return json({ error: "Você não pode excluir a própria conta." }, 400);

            // Conta que também é da Faculdade: só tira o acesso à Escola, o login continua.
            // Conta só da Escola: exclui do Auth (o perfil some junto, FK em cascata).
            const { data: outro } = await admin.rpc("conta_tem_outro_acesso", { p_user: userId });
            if (outro) {
                const { error } = await admin.from("profiles").delete().eq("id", userId);
                if (error) throw error;
                return json({ ok: true, apenas_acesso: true });
            }
            const { error } = await admin.auth.admin.deleteUser(userId);
            if (error) throw error;
            return json({ ok: true });
        }

        return json({ error: `Ação desconhecida: ${action}` }, 400);
    } catch (error) {
        return json({ error: (error as Error).message }, 400);
    }
});
