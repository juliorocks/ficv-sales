// E-mail transacional via Resend (padrão) ou Amazon SES (EMAIL_PROVEDOR=ses). Chave e remetente em Gestão > Integrações
// (RESEND_API_KEY, RESEND_FROM — ex.: "FICV <atendimento@ficv.edu.br>", domínio
// verificado na Resend).
import { getSecret } from "./secrets.ts";

const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256hex = async (s: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
async function hmacRaw(key: ArrayBuffer | Uint8Array, msg: string): Promise<ArrayBuffer> {
    const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return crypto.subtle.sign("HMAC", k, enc.encode(msg));
}

/** Envio pelo Amazon SES v2 (REST + assinatura SigV4, sem SDK). */
export async function sendViaSes(to: string, subject: string, html: string, replyTo?: string | null,
    thread?: { messageId: string; references: string[] }): Promise<{ ok: boolean; id?: string; error?: string; http?: boolean }> {
    const [akid, secret, from] = [await getSecret("SES_ACCESS_KEY_ID"), await getSecret("SES_SECRET_ACCESS_KEY"), await getSecret("SES_FROM")];
    if (!akid || !secret || !from) return { ok: false, error: "SES não configurado (Gestão > Integrações)." };
    const region = (await getSecret("SES_REGION")).trim() || "us-east-1";
    const configSet = (await getSecret("SES_CONFIG_SET")).trim() || "ficv-sistema";
    const host = `email.${region}.amazonaws.com`;
    const headers = thread?.references.length
        ? [{ Name: "In-Reply-To", Value: thread.references[thread.references.length - 1] }, { Name: "References", Value: thread.references.join(" ") }]
        : [];
    const body = JSON.stringify({
        FromEmailAddress: from, Destination: { ToAddresses: [to] }, ...(replyTo ? { ReplyToAddresses: [replyTo] } : {}),
        ConfigurationSetName: configSet,
        Content: { Simple: { Subject: { Data: subject, Charset: "UTF-8" }, Body: { Html: { Data: html, Charset: "UTF-8" } }, ...(headers.length ? { Headers: headers } : {}) } },
    });
    const now = new Date(), amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""), day = amzDate.slice(0, 8);
    const payloadHash = await sha256hex(body);
    const canonical = ["POST", "/v2/email/outbound-emails", "", `content-type:application/json\nhost:${host}\nx-amz-date:${amzDate}\n`, "content-type;host;x-amz-date", payloadHash].join("\n");
    const scope = `${day}/${region}/ses/aws4_request`;
    const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256hex(canonical)].join("\n");
    let k: ArrayBuffer | Uint8Array = enc.encode(`AWS4${secret}`);
    for (const part of [day, region, "ses", "aws4_request"]) k = await hmacRaw(k, part);
    const signature = hex(await hmacRaw(k, toSign));
    try {
        const r = await fetch(`https://${host}/v2/email/outbound-emails`, {
            method: "POST", body, signal: AbortSignal.timeout(20000),
            headers: { "Content-Type": "application/json", "X-Amz-Date": amzDate,
                Authorization: `AWS4-HMAC-SHA256 Credential=${akid}/${scope}, SignedHeaders=content-type;host;x-amz-date, Signature=${signature}` },
        });
        const d = await r.json().catch(() => null);
        return r.ok ? { ok: true, id: d?.MessageId } : { ok: false, http: true, error: `SES HTTP ${r.status}: ${d?.message ?? d?.Message ?? "sem detalhe"}` };
    } catch (e) { return { ok: false, error: `SES: ${(e as Error).message}` }; }
}

async function sendViaResend(to: string, subject: string, html: string, replyTo?: string | null,
    thread?: { messageId: string; references: string[] }): Promise<{ ok: boolean; id?: string; error?: string }> {
    const key = await getSecret("RESEND_API_KEY");
    const from = await getSecret("RESEND_FROM");
    if (!key || !from) return { ok: false, error: "Resend não configurada (Gestão > Integrações)." };
    const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ from, to: [to], subject, html, ...(replyTo ? { reply_to: replyTo } : {}),
            // Message-ID próprio + In-Reply-To/References: é o que faz o Gmail/Outlook agrupar na mesma conversa
            ...(thread ? { headers: { "Message-ID": thread.messageId,
                ...(thread.references.length ? { "In-Reply-To": thread.references[thread.references.length - 1], References: thread.references.join(" ") } : {}) } } : {}) }),
        signal: AbortSignal.timeout(20000),
    });
    const d = await r.json().catch(() => null);
    return r.ok ? { ok: true, id: d?.id } : { ok: false, error: `Resend HTTP ${r.status}: ${d?.message ?? "sem detalhe"}` };
}

/** Provedor = segredo EMAIL_PROVEDOR ("ses" liga o Amazon SES; vazio/"resend" = Resend).
 *  Com SES ligado, recusa HTTP do SES (ex.: sandbox, remetente não verificado) cai na Resend. */
export async function sendEmail(to: string, subject: string, html: string, replyTo?: string | null,
    thread?: { messageId: string; references: string[] }): Promise<{ ok: boolean; id?: string; error?: string }> {
    if ((await getSecret("EMAIL_PROVEDOR")).trim().toLowerCase() === "ses") {
        const r = await sendViaSes(to, subject, html, replyTo, thread);
        if (r.ok || !r.http) return r;
        console.error("SES recusou, usando Resend:", r.error);
        const f = await sendViaResend(to, subject, html, replyTo, thread);
        return f.ok ? f : { ok: false, error: `${r.error} | ${f.error}` };
    }
    return sendViaResend(to, subject, html, replyTo, thread);
}

const escHtml = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export { escHtml };

// logo dourado com fundo transparente, servido pelo próprio site (public/email/logo-ficv.png)
const LOGO_URL = "https://portal.ficv.edu.br/email/logo-ficv.png";

/** Layout FICV (escuro + dourado, igual ao portal). `body` já é HTML. */
export function emailLayout(title: string, body: string, cta?: { label: string; url: string }, canReply = false) {
    return `<!doctype html><html><body style="margin:0;background:#0A0C10;font-family:Arial,Helvetica,sans-serif;color:#F0EDE8">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#0A0C10;padding:24px 12px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#13161D;border:1px solid #2A2D36;border-radius:12px">
<tr><td style="padding:24px 28px 8px;border-bottom:1px solid #2A2D36">
  <img src="${LOGO_URL}" width="170" alt="Faculdade Internacional Cidade Viva" style="display:block;width:170px;max-width:60%;height:auto;border:0;margin:0 0 14px">
  <div style="font-size:11px;letter-spacing:2px;color:#C9A84C;font-weight:bold">PORTAL DO ALUNO</div>
  <div style="font-size:20px;font-weight:bold;margin:8px 0 12px;color:#F0EDE8">${escHtml(title)}</div>
</td></tr>
<tr><td style="padding:20px 28px;font-size:14px;line-height:1.6;color:#D8D4CC">${body}
${cta ? `<div style="margin:24px 0 8px"><a href="${cta.url}" style="background:#C9A84C;color:#0A0C10;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:8px;display:inline-block">${escHtml(cta.label)}</a></div>` : ""}
</td></tr>
<tr><td style="padding:14px 28px 22px;font-size:11px;color:#8A8A9A;border-top:1px solid #2A2D36">
  Faculdade Internacional Cidade Viva · ${canReply ? "Você pode responder este e-mail — sua resposta entra direto no chamado." : "Este é um e-mail automático — para responder, use o Portal do Aluno."}
</td></tr></table></td></tr></table></body></html>`;
}

export const PORTAL_URL_DEFAULT = "https://ficv-sales.vercel.app/aluno";
/** Endereço público do Portal do Aluno (Integrações > Resend > "Endereço do Portal"),
 *  ex.: https://portal.ficv.edu.br — padrão: domínio da Vercel. */
export async function portalUrl(): Promise<string> {
    return ((await getSecret("PORTAL_URL")).trim().replace(/\/$/, "")) || PORTAL_URL_DEFAULT;
}

// ── resposta por e-mail (Resend inbound) ───────────────────────────────────
// Cada chamado tem um endereço de resposta próprio, assinado:
//   chamado-<id>-<assinatura>@<RESEND_INBOUND_DOMAIN>
// A assinatura (HMAC com app_internal.inbound_key) impede responder em chamado alheio
// trocando o número. Sem RESEND_INBOUND_DOMAIN configurado → sem reply-to (só portal).
async function hmac(key: string, msg: string) {
    const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
    return [...sig.slice(0, 6)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function inboundKey(db: any): Promise<string | null> {
    return (await db.from("app_internal").select("value").eq("key", "inbound_key").maybeSingle()).data?.value ?? null;
}
export async function ticketReplyAddress(db: any, ticketId: number): Promise<string | null> {
    const domain = (await getSecret("RESEND_INBOUND_DOMAIN")).trim().replace(/^@/, "");
    const key = await inboundKey(db);
    if (!domain || !key) return null;
    return `chamado-${ticketId}-${await hmac(key, `ticket:${ticketId}`)}@${domain}`;
}
/** Confere um endereço chamado-<id>-<sig>@… e devolve o id do chamado (ou null). */
export async function parseTicketReplyAddress(db: any, address: string): Promise<number | null> {
    const m = String(address).toLowerCase().match(/chamado-(\d+)-([0-9a-f]{12})@/);
    if (!m) return null;
    const key = await inboundKey(db);
    return key && (await hmac(key, `ticket:${m[1]}`)) === m[2] ? Number(m[1]) : null;
}
// Mesmo esquema pro lead (conversa comercial, quando o WhatsApp não entrega): lead-<id>-<sig>@…
export async function leadReplyAddress(db: any, leadId: number): Promise<string | null> {
    const domain = (await getSecret("RESEND_INBOUND_DOMAIN")).trim().replace(/^@/, "");
    const key = await inboundKey(db);
    if (!domain || !key) return null;
    return `lead-${leadId}-${await hmac(key, `lead:${leadId}`)}@${domain}`;
}
export async function parseLeadReplyAddress(db: any, address: string): Promise<number | null> {
    const m = String(address).toLowerCase().match(/lead-(\d+)-([0-9a-f]{12})@/);
    if (!m) return null;
    const key = await inboundKey(db);
    return key && (await hmac(key, `lead:${m[1]}`)) === m[2] ? Number(m[1]) : null;
}
