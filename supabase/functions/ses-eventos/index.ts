// ses-eventos — retorno do Amazon SES pelo tópico SNS `ficv-ses-eventos` (Configuration Set ficv-sistema).
// Bounce permanente e reclamação entram em `email_supressao` (o sendEmail deixa de enviar a esse endereço);
// todo evento fica em `email_eventos`. A origem é provada pela assinatura do SNS (sem chave na URL).
import { createClient } from "npm:@supabase/supabase-js@2.47.10";
import { confirmarSns, lerSns } from "../_shared/sns.ts";

const j = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
    if (req.method !== "POST") return j({ ok: true });
    const sns = await lerSns(await req.text());
    if (!sns) return j({ error: "unauthorized" }, 401);
    if (sns.Type !== "Notification") return j({ ok: await confirmarSns(sns) });

    let ev: any;
    try { ev = JSON.parse(sns.Message); } catch { return j({ ignored: "mensagem não é JSON" }); }
    const tipo = String(ev.eventType ?? ev.notificationType ?? "");
    if (!tipo) return j({ ignored: "sem tipo" });
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

    let emails: string[] = (ev.mail?.destination ?? []).map((e: string) => String(e).toLowerCase());
    let detalhe: Record<string, unknown> = {};
    let suprimir: { tipo: string; texto: string } | null = null;
    if (tipo === "Bounce") {
        const b = ev.bounce ?? {};
        emails = (b.bouncedRecipients ?? []).map((r: any) => String(r.emailAddress).toLowerCase());
        detalhe = { bounceType: b.bounceType, bounceSubType: b.bounceSubType, diagnostico: b.bouncedRecipients?.[0]?.diagnosticCode };
        if (b.bounceType === "Permanent") suprimir = { tipo: "bounce", texto: `${b.bounceSubType ?? ""} ${detalhe.diagnostico ?? ""}`.trim() };
    } else if (tipo === "Complaint") {
        const c = ev.complaint ?? {};
        emails = (c.complainedRecipients ?? []).map((r: any) => String(r.emailAddress).toLowerCase());
        detalhe = { tipo: c.complaintFeedbackType };
        suprimir = { tipo: "complaint", texto: String(c.complaintFeedbackType ?? "") };
    } else if (tipo === "Reject") detalhe = { motivo: ev.reject?.reason };
    else if (tipo === "DeliveryDelay") detalhe = { motivo: ev.deliveryDelay?.delayType };

    const linhas = (emails.length ? emails : [null]).map((email, i) => ({
        sns_id: `${sns.MessageId}${i ? `#${i}` : ""}`, tipo, email, message_id: ev.mail?.messageId ?? null, detalhe,
    }));
    const { error } = await db.from("email_eventos").insert(linhas);
    if (error && error.code === "23505") return j({ ignored: "evento repetido" });
    if (error) return j({ error: error.message }, 500);
    if (suprimir) {
        const { error: e2 } = await db.from("email_supressao").upsert(
            emails.map((email) => ({ email, tipo: suprimir!.tipo, detalhe: suprimir!.texto })), { onConflict: "email" });
        if (e2) return j({ error: e2.message }, 500);
    }
    return j({ ok: true, tipo, enderecos: emails.length });
});
