// Dá baixa num mat_pagamentos de Cielo depois de CONSULTAR a venda na API (nunca confiar no corpo do aviso).
// Usada pela função de pagamento (cartão, polling de Pix/boleto) e pelo cielo-webhook. Idempotente.
import { confirmarPagamento } from "./matricula.ts";
import { consultarVenda, credenciais, situacao, type Ambiente } from "./cielo.ts";

export async function sincronizarPagamento(db: any, pag: any): Promise<{ ok: boolean; situacao: string; error?: string; conta_nova?: boolean }> {
    if (pag.status === "pago") return { ok: true, situacao: "pago" };
    if (!pag.provedor_id) return { ok: false, situacao: pag.status, error: "Cobrança sem identificador." };
    const c = await credenciais(pag.empresa ?? "faculdade", (pag.ambiente ?? "sandbox") as Ambiente);
    if (!c) return { ok: false, situacao: pag.status, error: "Credenciais da Cielo não configuradas." };
    const v = await consultarVenda(c, pag.provedor_id);
    if (!v.ok) return { ok: false, situacao: pag.status, error: v.erro };
    const sit = situacao(v.status, v.payment?.Type ?? "");
    if (sit === "pago") {
        const { data: m } = await db.from("mat_matriculas").select("id").eq("id", pag.matricula_id).single();
        const modo = pag.dados?.modo === "total" ? "total" : "matricula";
        const suf = modo === "total" ? "_total" : "";
        const forma = pag.forma === "cartao" ? `cartao_${pag.parcelas}x${suf}` : `${pag.forma}${suf}`;
        const valor = Number(v.payment?.Amount ?? Math.round(Number(pag.valor) * 100)) / 100;
        const r = await confirmarPagamento(db, m.id, forma, { modo, valor, desconto_pct: pag.dados?.desconto_pct ?? undefined });
        if (!r.ok) return { ok: false, situacao: "pago", error: r.error };
        await db.from("mat_pagamentos").update({ status: "pago", pago_em: new Date().toISOString() }).eq("id", pag.id).neq("status", "pago");
        return { ok: true, situacao: "pago", conta_nova: r.conta_nova };
    }
    if (sit !== "pendente" && sit !== pag.status) await db.from("mat_pagamentos").update({ status: sit }).eq("id", pag.id).eq("status", "pendente");
    return { ok: true, situacao: sit };
}
