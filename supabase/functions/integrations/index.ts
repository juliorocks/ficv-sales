// integrations — painel de chaves (Gestão > Integrações). Só admin.
//
//   list                      → integrações, campos e de onde vem cada chave
//                               (painel / ambiente / faltando) + último teste.
//                               NUNCA devolve o valor, só os 4 últimos caracteres.
//   set   { key, value }      → grava no Vault
//   clear { key }             → apaga do Vault (volta a valer a do ambiente, se houver)
//   test  { integration }     → testa a conexão com o que está valendo agora
import { createClient } from "npm:@supabase/supabase-js@2.47.10";
import { corsHeaders, identify, isAdmin, jsonRes } from "../_shared/ai.ts";
import { forgetSecret, getSecret } from "../_shared/secrets.ts";
import { GITHUB_REPO } from "../_shared/gh-dispatch.ts";
import { loadSettings, zpro, zproErr } from "../_shared/vivaconnect.ts";
import { emailLayout, portalUrl, sendEmail, sendViaSes } from "../_shared/email.ts";
import { retorno, sponteCall } from "../_shared/sponte.ts";
import { credenciais, sopAccessToken } from "../_shared/cielo.ts";

type Field = { key: string; label: string; placeholder?: string; optional?: boolean; help?: string; plain?: boolean }; // plain = não é segredo: mostra o valor
type Integration = { id: string; name: string; description: string; fields: Field[]; manageTab?: string; info?: { label: string; value: string }[] };

const REGISTRY: Integration[] = [
    {
        id: "openai", name: "OpenAI", description: "IA de atendimento, indexação da Base de Conhecimento e análise de qualidade dos atendimentos (gpt-5-mini, ~$2-5/mês no volume atual).",
        fields: [{ key: "OPENAI_API_KEY", label: "API Key", placeholder: "sk-...", help: "platform.openai.com → API keys" }],
    },
    {
        id: "vivaconnect", name: "VivaConnect (WhatsApp)",
        description: "Cada número tem sua própria API (ID + token) — cadastre e teste na tela VivaConnect.",
        fields: [], manageTab: "vivaconnect",
    },
    {
        id: "sendpulse", name: "SendPulse", description: "Formulários de inscrição → Kanban (a cada 3 min).",
        fields: [
            { key: "SENDPULSE_API_KEY", label: "API Key", optional: true, help: "Se preenchida, é usada no lugar do ID/Secret." },
            { key: "SENDPULSE_CLIENT_ID", label: "Client ID (REST API)", optional: true },
            { key: "SENDPULSE_CLIENT_SECRET", label: "Client Secret (REST API)", optional: true },
        ],
    },
    {
        id: "sponte", name: "Sponte", description: "Portal do Aluno: login pelo CPF, dados, financeiro e notas (API WSAPIEdu).",
        fields: [
            { key: "SPONTE_TOKEN", label: "Token da API", help: "Sponte → Configurações → Integrações/API" },
            { plain: true, key: "SPONTE_CODIGO_CLIENTE", label: "Código do cliente", optional: true, placeholder: "489166", help: "Vazio = 489166 (FICV)" },
        ],
    },
    {
        id: "sponte-escola", name: "Sponte — Escola", description: "Conta SEPARADA da Escola (espelho em escola_sponte_*, nunca mistura com a Faculdade).",
        fields: [
            { key: "SPONTE_ESCOLA_TOKEN", label: "Token da API (Escola)", help: "Sponte da Escola → Configurações → Integrações/API" },
            { plain: true, key: "SPONTE_ESCOLA_CODIGO_CLIENTE", label: "Código do cliente (Escola)", optional: true, placeholder: "489164", help: "Escola = 489164" },
        ],
    },
    {
        id: "cielo", name: "Cielo (cartão, Pix e boleto)", description: "Pagamento da matrícula (SOP + API E-commerce). Uma conta por empresa. Só vale com mat_config.cielo_ativo.",
        fields: [
            { key: "CIELO_FACULDADE_MERCHANT_ID", label: "MerchantId (Faculdade)" },
            { key: "CIELO_FACULDADE_MERCHANT_KEY", label: "MerchantKey (Faculdade)" },
            { key: "CIELO_FACULDADE_SOP_CLIENT_ID", label: "SOP ClientId (Faculdade)", optional: true },
            { key: "CIELO_FACULDADE_SOP_CLIENT_SECRET", label: "SOP ClientSecret (Faculdade)", optional: true },
            { key: "CIELO_ESCOLA_MERCHANT_ID", label: "MerchantId (Escola)", optional: true },
            { key: "CIELO_ESCOLA_MERCHANT_KEY", label: "MerchantKey (Escola)", optional: true },
            { key: "CIELO_ESCOLA_SOP_CLIENT_ID", label: "SOP ClientId (Escola)", optional: true },
            { key: "CIELO_ESCOLA_SOP_CLIENT_SECRET", label: "SOP ClientSecret (Escola)", optional: true },
            { plain: true, key: "CIELO_PIX_PROVIDER", label: "Provedor do Pix (opcional)", optional: true, placeholder: "Cielo2" },
            { plain: true, key: "CIELO_BOLETO_PROVIDER", label: "Provedor do boleto (opcional)", optional: true, placeholder: "Bradesco2" },
        ],
    },
    {
        id: "resend", name: "Resend (e-mails)", description: "E-mails do Portal do Aluno: confirmação e respostas de chamados, redefinição de senha.",
        fields: [
            { key: "RESEND_API_KEY", label: "API Key", placeholder: "re_...", help: "resend.com → API Keys" },
            { plain: true, key: "RESEND_FROM", label: "Remetente", placeholder: "FICV <atendimento@ficv.edu.br>", help: "O domínio precisa estar verificado na Resend." },
            { plain: true, key: "PORTAL_URL", label: "Endereço do Portal do Aluno (opcional)", optional: true, placeholder: "https://portal.ficv.edu.br",
              help: "Link usado nos e-mails, na redefinição de senha e no WhatsApp. Vazio = ficv-sales.vercel.app/aluno." },
            { plain: true, key: "RESEND_INBOUND_DOMAIN", label: "Domínio de respostas (opcional)", optional: true, placeholder: "xxxx.resend.app ou respostas.ficv.edu.br",
              help: "Pro aluno responder o chamado pelo e-mail. Resend → Receiving (endereço .resend.app ou domínio com MX)." },
        ],
    },
    {
        id: "ses", name: "Amazon SES (e-mails)", description: "Envio de e-mails pelo SES (us-east-1). Só vale com 'Provedor' = ses; se o SES recusar, o envio cai na Resend.",
        fields: [
            { plain: true, key: "EMAIL_PROVEDOR", label: "Provedor", optional: true, placeholder: "ses (vazio = Resend)", help: "Digite ses para enviar pelo SES." },
            { key: "SES_ACCESS_KEY_ID", label: "Access Key ID", placeholder: "AKIA...", help: "Usuário IAM ses-sistema-ficv." },
            { key: "SES_SECRET_ACCESS_KEY", label: "Secret Access Key" },
            { plain: true, key: "SES_FROM", label: "Remetente", placeholder: "FICV <atendimento@email.ficv.edu.br>", help: "Precisa ser do domínio verificado no SES." },
            { plain: true, key: "SES_REGION", label: "Região (opcional)", optional: true, placeholder: "us-east-1" },
            { plain: true, key: "SES_CONFIG_SET", label: "Configuration Set (opcional)", optional: true, placeholder: "ficv-sistema" },
        ],
    },
    {
        id: "github", name: "GitHub (botões Sincronizar)",
        description: `Dispara os syncs de Meta Ads, Google Ads e Sponte no repositório ${GITHUB_REPO}.`,
        fields: [{ key: "GITHUB_DISPATCH_TOKEN", label: "Token (fine-grained, Actions: read & write)", placeholder: "github_pat_..." }],
    },
    {
        id: "moodle", name: "Moodle", description: "Portal do Aluno: completa as notas da turma EAD que só existem no Moodle (o usuário do token precisa de um papel com acesso de leitura a todos os cursos — ex. Manager no nível do site).",
        fields: [
            { plain: true, key: "MOODLE_URL", label: "Endereço do Moodle", placeholder: "https://moodle.ficv.edu.br", help: "Sem barra no final." },
            { key: "MOODLE_TOKEN", label: "Token da API (Web Services)", help: "Moodle → Administração do site → Serviços web → Gerenciar tokens" },
        ],
    },
];

async function runTest(id: string, db: any): Promise<{ ok: boolean; message: string }> {
    const timeout = AbortSignal.timeout(20000);
    if (id === "openai") {
        const k = await getSecret("OPENAI_API_KEY");
        if (!k) return { ok: false, message: "Chave não configurada." };
        const r = await fetch("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${k}` }, signal: timeout });
        const d = await r.json().catch(() => null);
        if (!r.ok) return { ok: false, message: `HTTP ${r.status}: ${d?.error?.message ?? "sem detalhe"}` };
        const ids: string[] = (d?.data ?? []).map((m: any) => m.id);
        const { data: s } = await db.from("ai_agent_settings").select("chat_model, embedding_model").eq("id", 1).maybeSingle();
        const missing = [s?.chat_model, s?.embedding_model].filter((m) => m && !ids.includes(m));
        return missing.length
            ? { ok: false, message: `Chave válida, mas sem acesso ao(s) modelo(s): ${missing.join(", ")}` }
            : { ok: true, message: `Conectado — ${ids.length} modelos disponíveis (inclui ${s?.chat_model} e ${s?.embedding_model}).` };
    }
    if (id === "sendpulse") {
        let auth = "";
        const apiKey = await getSecret("SENDPULSE_API_KEY");
        if (apiKey) auth = `Bearer ${apiKey}`;
        else {
            const [cid, cs] = [await getSecret("SENDPULSE_CLIENT_ID"), await getSecret("SENDPULSE_CLIENT_SECRET")];
            if (!cid || !cs) return { ok: false, message: "Informe a API Key ou o par Client ID + Secret." };
            const r = await fetch("https://api.sendpulse.com/oauth/access_token", {
                method: "POST", headers: { "Content-Type": "application/json" }, signal: timeout,
                body: JSON.stringify({ grant_type: "client_credentials", client_id: cid, client_secret: cs }),
            });
            const d = await r.json().catch(() => null);
            if (!d?.access_token) return { ok: false, message: `Login recusado (HTTP ${r.status}): ${d?.error_description ?? d?.message ?? "sem detalhe"}` };
            auth = `Bearer ${d.access_token}`;
        }
        const r = await fetch("https://api.sendpulse.com/addressbooks?limit=100", { headers: { Authorization: auth }, signal: timeout });
        const d = await r.json().catch(() => null);
        if (!r.ok) return { ok: false, message: `HTTP ${r.status}: ${d?.message ?? "sem detalhe"}` };
        return { ok: true, message: `Conectado (${apiKey ? "API Key" : "Client ID/Secret"}) — ${Array.isArray(d) ? d.length : "?"} listas visíveis.` };
    }
    if (id === "sponte") {
        if (!(await getSecret("SPONTE_TOKEN"))) return { ok: false, message: "Token não configurado." };
        const xml = await sponteCall("GetSituacoesAlunos", {});
        const ret = retorno(xml);
        return /^01\b/.test(ret) ? { ok: true, message: `Conectado — ${ret.replace(/^\d+\s*-\s*/, "")}` } : { ok: false, message: ret || "Resposta inesperada do Sponte." };
    }
    if (id === "ses") {
        if (!(await getSecret("SES_ACCESS_KEY_ID")) || !(await getSecret("SES_SECRET_ACCESS_KEY"))) return { ok: false, message: "Falta a Access Key ou a Secret." };
        if (!(await getSecret("SES_FROM"))) return { ok: false, message: "Falta o Remetente (ex.: FICV <atendimento@email.ficv.edu.br>)." };
        const prov = (await getSecret("EMAIL_PROVEDOR")).trim().toLowerCase();
        const sent = await sendViaSes("success@simulator.amazonses.com", "Teste de conexão — Connect FICV", "<p>Teste de conexão do SES.</p>");
        return sent.ok
            ? { ok: true, message: prov === "ses" ? "Conectado: o SES aceitou o envio (simulador da AWS)." : "Credenciais ok (simulador da AWS), mas o Provedor ainda não é 'ses': os e-mails seguem pela Resend." }
            : { ok: false, message: sent.error ?? "Falha no envio." };
    }
    if (id === "resend") {
        const key = await getSecret("RESEND_API_KEY"), from = await getSecret("RESEND_FROM");
        if (!key) return { ok: false, message: "API Key não configurada." };
        if (!from) return { ok: false, message: "Falta o Remetente (ex.: FICV <atendimento@email.ficv.edu.br>)." };
        // envio REAL pro endereço de teste da Resend (aceita e descarta): valida chave + remetente +
        // domínio verificado de uma vez — funciona com chave "Sending access" ou "Full access"
        const sent = await sendEmail("delivered@resend.dev", "Teste de conexão — Connect FICV", "<p>Teste de conexão da integração Resend.</p>");
        if (!sent.ok) {
            const dom = (from.match(/@([^>\s]+)/) ?? [])[1];
            return { ok: false, message: `${sent.error}${/domain|not verified|verify/i.test(sent.error ?? "") ? ` — o remetente precisa ser de um domínio verificado na Resend (hoje: ${dom ?? "?"}).` : ""}` };
        }
        // receber respostas por e-mail exige ler os e-mails recebidos → chave "Full access"
        const inbound = await getSecret("RESEND_INBOUND_DOMAIN");
        let aviso = "";
        if (inbound) {
            const r = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${key}` }, signal: timeout });
            if (r.status === 401) aviso = " ⚠️ Para o aluno responder por e-mail, a API Key precisa ser 'Full access' (a atual é só de envio).";
        }
        return { ok: !aviso, message: `Envio OK como ${from}.${aviso}` };
    }
    if (id === "github") {
        const t = await getSecret("GITHUB_DISPATCH_TOKEN");
        if (!t) return { ok: false, message: "Token não configurado." };
        const r = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/actions/workflows`, {
            headers: { Authorization: `Bearer ${t}`, Accept: "application/vnd.github+json", "User-Agent": "ficv-sales-edge" }, signal: timeout,
        });
        const d = await r.json().catch(() => null);
        if (!r.ok) return { ok: false, message: `HTTP ${r.status}: ${d?.message ?? "sem detalhe"} (o token precisa acessar ${GITHUB_REPO})` };
        const names = (d?.workflows ?? []).map((w: any) => w.path.split("/").pop()).join(", ");
        return { ok: true, message: `Conectado — workflows: ${names || "nenhum"}. (Confirme que o token tem Actions: write pra conseguir disparar.)` };
    }
    if (id === "moodle") {
        // aceita tanto o endereço base (https://moodle.exemplo.org) quanto já com o caminho
        // do webservice colado (https://moodle.exemplo.org/webservice/rest/server.php) —
        // usuário colou do 2º jeito na prática, 30/09.
        const raw = (await getSecret("MOODLE_URL")).replace(/\/+$/, "");
        const url = raw.replace(/\/webservice\/rest\/server\.php$/i, "");
        const token = await getSecret("MOODLE_TOKEN");
        if (!url) return { ok: false, message: "Endereço do Moodle não configurado." };
        if (!token) return { ok: false, message: "Token não configurado." };
        // core_webservice_get_site_info é a chamada padrão do Moodle pra validar um token —
        // devolve dados do site se ok, ou {exception,errorcode,message} se o token/serviço
        // estiver errado (a API sempre responde HTTP 200, o erro vem no corpo).
        const params = new URLSearchParams({ wstoken: token, wsfunction: "core_webservice_get_site_info", moodlewsrestformat: "json" });
        const r = await fetch(`${url}/webservice/rest/server.php?${params}`, { signal: timeout });
        const d = await r.json().catch(() => null);
        if (!r.ok) return { ok: false, message: `HTTP ${r.status}` };
        if (d?.exception) {
            // "accessexception" com token reconhecido geralmente é o serviço externo do token
            // sem a função core_webservice_get_site_info habilitada (ou desativado, ou
            // restrição de IP) — não é o token errado (esse dá "invalidtoken").
            const dica = d.errorcode === "accessexception"
                ? " — confira em Administração do site → Serviços web → Serviços externos: o serviço ligado a este token precisa estar Ativado e incluir a função core_webservice_get_site_info (e sem restrição de IP)."
                : "";
            return { ok: false, message: `${d.errorcode ?? "erro"}: ${d.message ?? "sem detalhe"}${dica}` };
        }
        if (!d?.sitename) return { ok: false, message: "Resposta inesperada do Moodle (confira o endereço)." };
        return { ok: true, message: `Conectado — ${d.sitename} (usuário do token: ${d.username ?? d.userid ?? "?"}, versão ${d.release ?? "?"}).` };
    }
    if (id === "vivaconnect") {
        const settings = await loadSettings(db);
        const { data: chans } = await db.from("vivaconnect_channels").select("id, name, phone, api_id, api_token").eq("active", true);
        if (!chans?.length) return { ok: false, message: "Nenhum número ativo cadastrado na tela VivaConnect." };
        const res = await Promise.all(chans.map(async (c: any) => {
            const r = await zpro(settings.base_url, c, "/listChannels");
            return { name: c.name, ok: r.ok, msg: r.ok ? "ok" : zproErr(r.status, r.data) };
        }));
        const bad = res.filter((x) => !x.ok);
        return { ok: !bad.length, message: res.map((x) => `${x.name}: ${x.msg}`).join(" · ") };
    }
    if (id === "cielo") {
        const { data: cfg } = await db.from("mat_config").select("cielo_ambiente").eq("id", 1).maybeSingle();
        const amb = cfg?.cielo_ambiente === "producao" ? "producao" : "sandbox";
        const c = await credenciais("faculdade", amb);
        if (!c) return { ok: false, message: "Falta MerchantId/MerchantKey da Faculdade." };
        const t = await sopAccessToken(c);
        return t.ok ? { ok: true, message: `Conectado (${amb}): o SOP devolveu um token.` } : { ok: false, message: t.error ?? "Falha ao obter token do SOP." };
    }
    return { ok: false, message: "Integração desconhecida." };
}

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
        { auth: { persistSession: false } });
    const caller = await identify(req, db);
    if (!isAdmin(caller)) return jsonRes({ error: "Só admin." }, 403);
    const userId = caller?.kind === "user" ? caller.id : null;
    const allKeys = REGISTRY.flatMap((i) => i.fields.map((f) => f.key));

    try {
        const body = await req.json().catch(() => ({}));
        const action = body.action ?? "list";

        if (action === "set" || action === "clear") {
            const key = String(body.key ?? "");
            if (!allKeys.includes(key)) return jsonRes({ error: `Chave desconhecida: ${key}` }, 400);
            const { error } = action === "set"
                ? await db.rpc("integ_set_secret", { p_key: key, p_value: String(body.value ?? ""), p_user: userId })
                : await db.rpc("integ_clear_secret", { p_key: key, p_user: userId });
            if (error) return jsonRes({ error: error.message }, 400);
            forgetSecret(key);
            return jsonRes({ ok: true });
        }

        if (action === "send_test_email") {
            const to = String(body.to ?? "").trim();
            if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return jsonRes({ error: "E-mail inválido." }, 400);
            const url = await portalUrl();
            const agora = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
            const html = emailLayout("Teste de e-mail — Portal do Aluno", `<p>Olá!</p>
                <p>Este é um <b>e-mail de teste</b> do Portal do Aluno da FICV, enviado em ${agora}.
                É assim que os alunos vão receber as confirmações e respostas dos chamados.</p>
                <div style="border-left:3px solid #C9A84C;background:#0D0F14;padding:10px 14px;margin:10px 0;border-radius:4px">
                  <div style="font-size:11px;color:#8A8A9A;margin-bottom:4px">Secretaria FICV · exemplo</div>
                  Recebemos sua solicitação e já estamos cuidando dela. Protocolo <b style="color:#C9A84C">FICV-2026-00000</b>.
                </div>
                <p>Se chegou na caixa de entrada (e não no spam), a configuração de envio está ok. ✅</p>`,
                { label: "Abrir o Portal do Aluno", url });
            const r = await sendEmail(to, "Teste — e-mails do Portal do Aluno FICV", html);
            return r.ok ? jsonRes({ ok: true, id: r.id }) : jsonRes({ error: r.error }, 502);
        }

        if (action === "test") {
            const integ = REGISTRY.find((i) => i.id === body.integration);
            if (!integ) return jsonRes({ error: "Integração desconhecida." }, 400);
            integ.fields.forEach((f) => forgetSecret(f.key));
            const t = await runTest(integ.id, db).catch((e) => ({ ok: false, message: (e as Error).message }));
            const now = new Date().toISOString();
            const keys = integ.fields.length ? integ.fields.map((f) => f.key) : [`__${integ.id.toUpperCase()}`];
            for (const key of keys) {
                await db.from("integration_status").upsert(
                    { key, last_test_ok: t.ok, last_test_at: now, last_test_message: t.message.slice(0, 1000) },
                    { onConflict: "key", ignoreDuplicates: false },
                );
            }
            return jsonRes(t);
        }

        // moodle_call — proxy genérico pra QUALQUER wsfunction liberada no token (admin-only,
        // nunca devolve o token). Criado 01/10 pra validar na prática quais das funções que o
        // desenvolvedor do Moodle liberou realmente respondem (o Moodle não expõe uma lista de
        // "o que esse token pode chamar" — só testando função por função dá pra saber) e, depois,
        // pra qualquer chamada pontual sem precisar escrever uma rota nova cada vez.
        if (action === "moodle_call") {
            const fn = String(body.function ?? "").trim();
            if (!fn) return jsonRes({ error: "Informe a função (wsfunction)." }, 400);
            const raw = (await getSecret("MOODLE_URL")).replace(/\/+$/, "");
            const url = raw.replace(/\/webservice\/rest\/server\.php$/i, "");
            const token = await getSecret("MOODLE_TOKEN");
            if (!url) return jsonRes({ error: "Endereço do Moodle não configurado." }, 400);
            if (!token) return jsonRes({ error: "Token do Moodle não configurado." }, 400);
            const params = new URLSearchParams({ wstoken: token, wsfunction: fn, moodlewsrestformat: "json" });
            // Moodle espera PHP-style: lista vira chave[0]=x&chave[1]=y, objeto vira
            // chave[campo]=x (não JSON) — e os dois se aninham (ex.: criteria[0][key]=email),
            // por isso recursivo (achado ao vivo 01/10: o 1º jeito, só pra array de valor
            // simples, virava "[object Object]" pra array de objeto, tipo `criteria`).
            const appendParam = (key: string, v: unknown): void => {
                if (v == null) return;
                if (Array.isArray(v)) v.forEach((vv, i) => appendParam(`${key}[${i}]`, vv));
                else if (typeof v === "object") Object.entries(v as Record<string, unknown>).forEach(([k2, v2]) => appendParam(`${key}[${k2}]`, v2));
                else params.append(key, String(v));
            };
            for (const [k, v] of Object.entries(body.params ?? {})) {
                appendParam(k, v);
            }
            const r = await fetch(`${url}/webservice/rest/server.php?${params}`, { signal: AbortSignal.timeout(20000) });
            const d = await r.json().catch(() => null);
            return jsonRes({ ok: r.ok && !d?.exception, status: r.status, function: fn, data: d });
        }

        if (action === "list") {
            const { data: st } = await db.from("integration_status").select("*");
            const inboundKey = (await db.from("app_internal").select("value").eq("key", "inbound_key").maybeSingle()).data?.value;
            const byKey = new Map((st ?? []).map((r: any) => [r.key, r]));
            return jsonRes({
                integrations: await Promise.all(REGISTRY.map(async (i) => {
                    const statusKey = i.fields[0]?.key ?? `__${i.id.toUpperCase()}`;
                    const s: any = byKey.get(statusKey);
                    return {
                        ...i,
                        fields: await Promise.all(i.fields.map(async (f) => {
                            const r: any = byKey.get(f.key);
                            return {
                                value: f.plain ? ((await getSecret(f.key)) || null) : undefined,
                                ...f,
                                source: r?.configured ? "painel" : Deno.env.get(f.key) ? "ambiente" : "faltando",
                                hint: r?.configured ? r.hint : null,
                                updated_at: r?.configured ? r.updated_at : null,
                            };
                        })),
                        last_test: s?.last_test_at ? { ok: s.last_test_ok, at: s.last_test_at, message: s.last_test_message } : null,
                        info: i.id === "resend" && inboundKey ? [{
                            label: "Webhook de respostas — Resend → Webhooks → evento email.received",
                            value: `${Deno.env.get("SUPABASE_URL")}/functions/v1/email-inbound?key=${inboundKey}`,
                        }] : undefined,
                    };
                })),
            });
        }

        return jsonRes({ error: `Ação desconhecida: ${action}` }, 400);
    } catch (e) {
        return jsonRes({ error: (e as Error).message }, 500);
    }
});
