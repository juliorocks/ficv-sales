// cielo-webhook — URL de Notificação da Cielo (pública; a Cielo não manda cabeçalho de autenticação).
// Por isso o corpo NUNCA é confiado: só serve para achar o pagamento; a baixa vem da CONSULTA à API (sincronizarPagamento).
// Corpo: { PaymentId, ChangeType, RecurrentPaymentId? }
import { pg } from "../_shared/db.ts";
import { sincronizarPagamento } from "../_shared/cieloBaixa.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async (req) => {
    if (req.method !== "POST") return new Response("ok");
    const db = pg();
    const corpo = await req.json().catch(() => null);
    const paymentId = String(corpo?.PaymentId ?? "");
    const { data: ev } = await db.from("cielo_eventos").insert({ payment_id: paymentId || null, tipo_mudanca: Number(corpo?.ChangeType) || null, payload: corpo }).select("id").single();
    let resultado = "ignorado";
    try {
        if (UUID.test(paymentId)) {
            const { data: pag } = await db.from("mat_pagamentos").select("*").eq("provedor", "cielo").eq("provedor_id", paymentId).maybeSingle();
            if (pag) { const r = await sincronizarPagamento(db, pag); resultado = r.ok ? r.situacao : `erro: ${r.error}`; }
            else resultado = "pagamento desconhecido";
        }
    } catch (e) { resultado = `erro: ${(e as Error).message}`; console.error("cielo-webhook:", (e as Error).message); }
    if (ev?.id) await db.from("cielo_eventos").update({ resultado }).eq("id", ev.id);
    return new Response("ok");
});
