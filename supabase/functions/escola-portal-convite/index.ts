import { serve } from "https://deno.land/std@0.177.1/http/server.ts";
import { corsHeaders, json } from "../_shared/escola/cors.ts";
import { supabaseAdmin } from "../_shared/escola/supabase-admin.ts";

// Convite do portal dos responsáveis. Função pública (deploy com --no-verify-jwt):
// quem chama ainda não tem conta. A segurança está no token do convite
// (uuid, uso único, expira em 7 dias).
//
// actions:
//  - get     { token }                       → dados para exibir o formulário
//  - aceitar { token, password, telefone? }  → cria a conta e vincula ao responsável
//  - vincular { token }  (JWT de quem já tem conta com este e-mail) → vincula a conta existente
serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

    try {
        const admin = supabaseAdmin();
        const { action, payload } = await req.json();
        const token = payload?.token;
        if (!token) return json({ error: "Convite inválido." }, 400);

        const { data: convite, error: conviteError } = await admin
            .from("convites_responsavel")
            .select("id, expira_em, usado_em, responsavel_id, gerar_link_agendamento, tipo, responsaveis(id, nome, email, telefone, user_id)")
            .eq("token", token)
            .maybeSingle();
        if (conviteError) throw conviteError;
        if (!convite) return json({ error: "Convite não encontrado." }, 404);

        const responsavel = convite.responsaveis as unknown as {
            id: string; nome: string; email: string; telefone: string | null; user_id: string | null;
        };
        const redefinicao = convite.tipo === "redefinir_senha";
        const status = convite.usado_em
            ? "usado"
            : new Date(convite.expira_em) <= new Date()
            ? "expirado"
            : !redefinicao && responsavel.user_id
            ? "usado"
            : "valido";

        if (action === "get") {
            return json({
                ok: true,
                status,
                nome: responsavel.nome,
                email: responsavel.email,
                telefone: responsavel.telefone,
                tipo: convite.tipo,
            });
        }

        // Redefinição de senha: a conta já existe; só troca a senha e marca o convite como usado.
        if (action === "aceitar" && redefinicao) {
            if (status !== "valido") {
                const msg = status === "expirado"
                    ? "Este link expirou. Peça um novo à escola."
                    : "Este link já foi usado. Entre com seu e-mail e senha.";
                return json({ error: msg }, 400);
            }
            const { password } = payload ?? {};
            if (!password || String(password).length < 8) {
                return json({ error: "A senha deve ter no mínimo 8 caracteres." }, 400);
            }
            if (!responsavel.user_id) return json({ error: "Este responsável ainda não tem conta." }, 400);
            // Conta também usada na Faculdade (login compartilhado): a senha dela não é trocada por convite da Escola.
            const { data: outroAcesso } = await admin.rpc("conta_tem_outro_acesso", { p_user: responsavel.user_id });
            if (outroAcesso) return json({ error: "Esta conta também é usada em outro sistema da Cidade Viva. Use \"Esqueci a senha\" na tela de login." }, 400);
            const { error: senhaError } = await admin.auth.admin.updateUserById(responsavel.user_id, { password });
            if (senhaError) throw senhaError;
            const { error: usoError } = await admin
                .from("convites_responsavel")
                .update({ usado_em: new Date().toISOString() })
                .eq("id", convite.id);
            if (usoError) throw usoError;
            return json({ ok: true, email: responsavel.email });
        }

        if (action === "vincular") {
            const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
            const { data: { user: logado }, error: jwtError } = await admin.auth.getUser(jwt);
            if (jwtError || !logado) return json({ error: "Entre na sua conta para vincular." }, 401);
            if (status !== "valido") {
                return json({ error: "Este convite não está mais disponível." }, 400);
            }
            if (String(logado.email).toLowerCase() !== responsavel.email.toLowerCase()) {
                return json({ error: "Esta conta não tem o mesmo e-mail do convite. Saia e entre com o e-mail indicado pela escola." }, 400);
            }

            // Conta que já existe (inclusive da Faculdade): garante o perfil de responsável, sem rebaixar quem já é da equipe.
            const { data: perfil } = await admin.from("profiles").select("id").eq("id", logado.id).maybeSingle();
            if (!perfil) {
                const { error: perfilError } = await admin
                    .from("profiles")
                    .insert({ id: logado.id, email: logado.email, role: "responsavel", full_name: responsavel.nome });
                if (perfilError) throw perfilError;
            }

            const { error: respError } = await admin
                .from("responsaveis")
                .update({ user_id: logado.id, telefone: payload?.telefone?.trim() || responsavel.telefone })
                .eq("id", responsavel.id);
            if (respError) throw respError;

            const { error: usoError } = await admin
                .from("convites_responsavel")
                .update({ usado_em: new Date().toISOString() })
                .eq("id", convite.id);
            if (usoError) throw usoError;

            if (convite.gerar_link_agendamento) {
                const { error: linkError } = await admin
                    .from("links_agendamento")
                    .insert({ responsavel_id: responsavel.id });
                if (linkError) throw linkError;
            }
            return json({ ok: true });
        }

        if (action === "aceitar") {
            if (status !== "valido") {
                const msg = status === "expirado"
                    ? "Este convite expirou. Peça um novo à escola."
                    : "Este convite já foi usado. Entre com seu e-mail e senha.";
                return json({ error: msg }, 400);
            }

            const { password, telefone } = payload ?? {};
            if (!password || String(password).length < 8) {
                return json({ error: "A senha deve ter no mínimo 8 caracteres." }, 400);
            }

            const { data: created, error: createError } = await admin.auth.admin.createUser({
                email: responsavel.email,
                password,
                email_confirm: true,
                user_metadata: { full_name: responsavel.nome },
            });
            if (createError) {
                const jaExiste = /already|registered|exists/i.test(createError.message);
                if (jaExiste) {
                    return json({
                        error: "Já existe uma conta com este e-mail. Entre com ela para vincular ao convite.",
                        codigo: "conta_existente",
                    }, 400);
                }
                return json({ error: "Não foi possível criar a conta. Tente de novo." }, 400);
            }

            const userId = created.user.id;
            // Sem gatilho em auth.users (banco compartilhado): o perfil de responsável é criado aqui.
            const { error: profileError } = await admin
                .from("profiles")
                .insert({ id: userId, email: responsavel.email, role: "responsavel", full_name: responsavel.nome });
            if (profileError) throw profileError;

            const { error: respError } = await admin
                .from("responsaveis")
                .update({ user_id: userId, telefone: telefone?.trim() || responsavel.telefone })
                .eq("id", responsavel.id);
            if (respError) throw respError;

            const { error: usoError } = await admin
                .from("convites_responsavel")
                .update({ usado_em: new Date().toISOString() })
                .eq("id", convite.id);
            if (usoError) throw usoError;

            // Link de agendamento (36h a partir de agora), se o convite pediu.
            if (convite.gerar_link_agendamento) {
                const { error: linkError } = await admin
                    .from("links_agendamento")
                    .insert({ responsavel_id: responsavel.id });
                if (linkError) throw linkError;
            }

            return json({ ok: true, email: responsavel.email });
        }

        return json({ error: "Ação inválida." }, 400);
    } catch (err) {
        console.error(err);
        return json({ error: "Erro inesperado. Tente novamente." }, 500);
    }
});
