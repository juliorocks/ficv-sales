// email-inbound — resposta do aluno direto pelo e-mail entra no chamado.
// Webhook da Resend (evento email.received) → cadastrar em Resend > Webhooks:
//   https://<proj>.supabase.co/functions/v1/email-inbound?key=<app_internal.inbound_key>
// O webhook só traz metadados; o corpo vem de GET /emails/receiving/{id}.
// O chamado sai do endereço assinado chamado-<id>-<sig>@<RESEND_INBOUND_DOMAIN>
// (Reply-To dos nossos e-mails) e o remetente precisa ser o e-mail do aluno.
import { createClient } from "npm:@supabase/supabase-js@2.47.10";
import PostalMime from "npm:postal-mime@2.4.3";
import { awsFetch, awsEnc } from "../_shared/aws.ts";
import { confirmarSns, lerSns } from "../_shared/sns.ts";
import { getSecret } from "../_shared/secrets.ts";
import { emailLayout, escHtml, parseLeadReplyAddress, parseTicketReplyAddress, portalUrl, sendEmail } from "../_shared/email.ts";

const j = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

/** Tira a parte citada ("Em … escreveu:", "> …", assinatura "-- ") — fica só a resposta nova. */
function onlyNewText(t: string): string {
    // o Gmail quebra "Em qua., 28 de out. ... FICV <x@y>\nescreveu:" em duas linhas
    t = t.replace(/\r\n/g, "\n").replace(/^\s*(Em|On)\s[^\n]{3,200}\n?[^\n]{0,120}(escreveu|wrote):[\s\S]*$/m, "");
    const lines = t.split("\n");
    const out: string[] = [];
    for (const l of lines) {
        if (/^\s*(Em .{3,120} escreveu:|On .{3,120} wrote:|-{2,}\s*Mensagem original|-{2,}\s*Original Message|De:\s|From:\s|Enviado do meu|Sent from my)/i.test(l)) break;
        if (/^\s*>/.test(l)) break;
        if (/^--\s*$/.test(l)) break;
        out.push(l);
    }
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
const htmlToText = (h: string) => h.replace(/<(br|\/p|\/div|\/li)\s*\/?>/gi, "\n").replace(/<blockquote[\s\S]*$/i, "")
    .replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');


/** Corpo do e-mail recebido: pela API da Resend, ou (SES) lendo o arquivo guardado no S3. */
async function corpo(d: any): Promise<{ text?: string; html?: string } | { erro: string }> {
    if (d.s3) {
        const [akid, secret] = [await getSecret("SES_ACCESS_KEY_ID"), await getSecret("SES_SECRET_ACCESS_KEY")];
        const region = (await getSecret("SES_REGION")).trim() || "us-east-1";
        const r = await awsFetch({ service: "s3", region, host: `${d.s3.bucket}.s3.${region}.amazonaws.com`,
            path: "/" + String(d.s3.key).split("/").map(awsEnc).join("/"), akid, secret, signal: AbortSignal.timeout(20000) });
        if (!r.ok) return { erro: `S3 ${r.status}` };
        const mail = await PostalMime.parse(new Uint8Array(await r.arrayBuffer()));
        return { text: mail.text, html: mail.html };
    }
    const apiKey = await getSecret("RESEND_API_KEY");
    const r = await fetch(`https://api.resend.com/emails/receiving/${d.email_id}`, { headers: { Authorization: `Bearer ${apiKey}` } });
    const full = await r.json().catch(() => null);
    return r.ok ? full : { erro: `Resend ${r.status}` };
}

// Resposta de lead (conversa comercial, quando o WhatsApp não entregou): entra no histórico do
// lead como mensagem do cliente, provider 'email'. origin 'channel' pra o badge de resposta
// pendente pegar; o cálculo da janela de 24h do WhatsApp ignora provider 'email' (não abre
// texto livre no WhatsApp por causa de e-mail).
async function handleLeadReply(db: any, leadId: number, d: any): Promise<Response> {
    const { data: lead } = await db.from("leads").select("id, email, nome_completo").eq("id", leadId).maybeSingle();
    if (!lead) return j({ ignored: "lead não existe" });
    const from = String(d.from ?? "").toLowerCase().match(/[^\s<]+@[^\s>]+/)?.[0] ?? "";
    if (!lead.email || from !== String(lead.email).toLowerCase().trim()) {
        console.warn(`email-inbound: remetente ${from} não é o e-mail do lead ${leadId}`);
        return j({ ignored: "remetente não confere" });
    }
    const full: any = await corpo(d);
    if (full?.erro) return j({ error: full.erro }, 502);
    const texto = onlyNewText(full?.text || htmlToText(full?.html || ""));
    if (!texto) return j({ ignored: "e-mail sem texto novo" });

    const now = new Date().toISOString();
    const { error } = await db.from("widechat_messages").insert({
        lead_id: leadId, provider: "email", channel_id: null, origin: "channel", type: "text",
        message: texto, message_id: `email-in-${d.email_id}`, sender_name: lead.nome_completo,
        raw_data: { channel: "email", email_id: d.email_id, from }, created_at: now,
    });
    if (error && error.code !== "23505") return j({ error: error.message }, 500);
    await db.from("leads").update({ updated_at: now }).eq("id", leadId);
    return j({ ok: true, lead: leadId });
}

async function processar(db: any, d: any): Promise<Response> {
    const destinos = [...(d.to ?? []), ...(d.received_for ?? []), ...(d.cc ?? [])];
    let ticketId: number | null = null;
    for (const addr of destinos) {
        ticketId = await parseTicketReplyAddress(db, addr);
        if (ticketId) break;
    }
    if (!ticketId) {
        let leadId: number | null = null;
        for (const addr of destinos) {
            leadId = await parseLeadReplyAddress(db, addr);
            if (leadId) break;
        }
        if (!leadId) return j({ ignored: "destinatário não é endereço de chamado nem de lead" });
        return await handleLeadReply(db, leadId, d);
    }

    const { data: t } = await db.from("tickets").select("id, protocolo, status, aluno_id, aluno_nome, aluno_email").eq("id", ticketId).maybeSingle();
    if (!t) return j({ ignored: "chamado não existe" });
    const { data: al } = t.aluno_id ? await db.from("alunos").select("email, nome").eq("id", t.aluno_id).maybeSingle() : { data: null };
    const from = String(d.from ?? "").toLowerCase().match(/[^\s<]+@[^\s>]+/)?.[0] ?? "";
    const allowed = [t.aluno_email, al?.email].filter(Boolean).map((e) => String(e).toLowerCase());
    if (!allowed.includes(from)) {
        console.warn(`email-inbound: remetente ${from} não é o aluno do chamado ${t.protocolo}`);
        return j({ ignored: "remetente não confere" });
    }

    // chamado resolvido não recebe mais resposta (2026-11-09): avisa o aluno pra abrir um novo
    if (t.status === "resolvido" || t.status === "fechado") {
        await sendEmail(from, `Chamado ${t.protocolo} já foi resolvido`, emailLayout(
            "Este chamado já foi resolvido",
            `<p>Olá, ${escHtml(al?.nome ?? t.aluno_nome)}!</p>
             <p>Recebemos sua resposta, mas o chamado <b>${escHtml(t.protocolo)}</b> já foi resolvido e não aceita novas mensagens.</p>
             <p>Para continuar, abra um novo chamado pelo Portal do Aluno.</p>`,
            { label: "Abrir novo chamado", url: await portalUrl() }));
        return j({ ignored: "chamado resolvido — aviso enviado" });
    }

    const full: any = await corpo(d);
    if (full?.erro) return j({ error: full.erro }, 502);
    const texto = onlyNewText(full?.text || htmlToText(full?.html || ""));
    if (!texto) return j({ ignored: "e-mail sem texto novo" });

    const { error } = await db.from("ticket_messages").insert({
        ticket_id: t.id, autor_id: t.aluno_id, autor_nome: al?.nome ?? t.aluno_nome, autor_role: "aluno", interno: false,
        conteudo: `${texto}\n\n— respondido por e-mail`,
    });
    if (error) return j({ error: error.message }, 500);
    await db.from("tickets").update({
        updated_at: new Date().toISOString(),
        ...(t.status === "aguardando_aluno" || t.status === "resolvido" ? { status: "em_atendimento" } : {}),
    }).eq("id", t.id);
    return j({ ok: true, ticket: t.protocolo });
}

// SES: o aviso do SNS traz só os metadados; o e-mail inteiro está no bucket S3 (regra de recebimento).
async function receberSes(db: any, sns: Record<string, string>): Promise<Response> {
    if (sns.Type !== "Notification") return j({ ok: await confirmarSns(sns) });
    let ev: any;
    try { ev = JSON.parse(sns.Message); } catch { return j({ ignored: "mensagem não é JSON" }); }
    if (ev.notificationType !== "Received") return j({ ignored: "não é e-mail recebido" });
    const rc = ev.receipt ?? {};
    const reprovado = ["spamVerdict", "virusVerdict", "dmarcVerdict"].find((k) => rc[k]?.status === "FAIL");
    if (reprovado) return j({ ignored: `${reprovado} reprovou` });
    const s3 = rc.action?.type === "S3" ? { bucket: rc.action.bucketName, key: rc.action.objectKey } : null;
    if (!s3?.bucket || !s3?.key) return j({ ignored: "sem arquivo no S3" });
    const mail = ev.mail ?? {};
    const sid = `${sns.MessageId}`;
    if ((await db.from("email_eventos").select("id").eq("sns_id", sid).maybeSingle()).data) return j({ ignored: "já processado" });
    const res = await processar(db, {
        email_id: mail.messageId, from: (mail.commonHeaders?.from ?? [mail.source])[0] ?? "",
        to: [...(mail.destination ?? []), ...(rc.recipients ?? [])], received_for: [], cc: [], s3,
    });
    if (res.status < 500) await db.from("email_eventos").insert({ sns_id: sid, tipo: "recebido", message_id: mail.messageId ?? null,
        email: String((mail.commonHeaders?.from ?? [])[0] ?? "").toLowerCase().slice(0, 200), detalhe: { s3 } });
    return res;
}

Deno.serve(async (req) => {
    if (req.method !== "POST") return j({ ok: true });
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    if (req.headers.get("x-amz-sns-message-type")) {
        const sns = await lerSns(await req.text());
        return sns ? await receberSes(db, sns) : j({ error: "unauthorized" }, 401);
    }
    const key = (await db.from("app_internal").select("value").eq("key", "inbound_key").maybeSingle()).data?.value;
    if (!key || new URL(req.url).searchParams.get("key") !== key) return j({ error: "unauthorized" }, 401);

    const ev = await req.json().catch(() => null);
    if (ev?.type !== "email.received" || !ev.data?.email_id) return j({ ignored: "evento não é email.received" });
    return await processar(db, ev.data);
});
