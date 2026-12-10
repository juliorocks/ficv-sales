// matricula-pagamento — endpoint PÚBLICO (sem JWT) do pagamento da matrícula, em modo SIMULADOR (sem gateway).
//   opcoes             { matricula_id }                       -> valor a pagar agora, formas e parcelas do cartão
//   pagar              { matricula_id, forma, modo: "matricula"|"total", parcelas?, cartao? } -> cria a cobrança simulada
//                        pix: código copia-e-cola fictício; boleto: linha digitável fictícia; cartão: aprova na hora
//                        (cartão 4000000000000002 é recusado, para mostrar o erro na demonstração)
//   confirmar_simulado { pagamento_id }                       -> "já paguei" de PIX/boleto no simulador
// Só funciona com mat_config.simulador_pagamento = true. Número do cartão NUNCA é guardado (só bandeira e final).
// Quando o gateway existir, ele chama a mesma confirmarPagamento do _shared/matricula.ts e este arquivo sai.
import { pg } from "../_shared/db.ts";
import { confirmarPagamento } from "../_shared/matricula.ts";

const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const j = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DESCONTO_PIX_PCT = 5;           // desconto para quem paga no PIX (decisão comercial de 2026-12-10, "por enquanto")
const MAX_PARCELAS_CARTAO = 12;   // teto; o parcelamento só existe no pagamento do semestre/curso inteiro e nunca passa do nº de parcelas da oferta
const digitos = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join("");

function bandeira(n: string): string {
    if (/^4/.test(n)) return "Visa";
    if (/^(5[1-5]|2[2-7])/.test(n)) return "Mastercard";
    if (/^3[47]/.test(n)) return "Amex";
    if (/^(636368|438935|504175|451416|636297|5067|4576|4011|506699)/.test(n)) return "Elo";
    return "Cartão";
}
function luhn(n: string): boolean {
    let s = 0, alt = false;
    for (let i = n.length - 1; i >= 0; i--) { let d = Number(n[i]); if (alt) { d *= 2; if (d > 9) d -= 9; } s += d; alt = !alt; }
    return s % 10 === 0;
}

/** o que o aluno acessa depois de pagar (demonstração: AVA liberado para ver os cursos) */
async function liberarAcessos(db: any, m: any) {
    const d = String(m.aluno.cpf).replace(/\D/g, "");
    const { data: a } = await db.from("alunos").select("id").eq("cpf", `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`).maybeSingle();
    if (a?.id) await db.from("ava_liberados").upsert({ aluno_id: a.id, obs: "matrícula simulada (demonstração): todos" }, { onConflict: "aluno_id" });
    return { usuario: `${d}@aluno.ficv.br`, cpf: d };
}

async function concluir(db: any, pag: any, m: any) {
    const modo = pag.dados?.modo === "total" ? "_total" : "";
    const forma = pag.forma === "cartao" ? `cartao_${pag.parcelas}x${modo}_simulado` : `${pag.forma}${modo}_simulado`;
    const r = await confirmarPagamento(db, m.id, forma, { modo: pag.dados?.modo === "total" ? "total" : "matricula", valor: Number(pag.valor), desconto_pct: pag.dados?.desconto_pct ?? undefined });
    if (!r.ok) return { ok: false, error: r.error };
    await db.from("mat_pagamentos").update({ status: "pago", pago_em: new Date().toISOString() }).eq("id", pag.id);
    const ac = await liberarAcessos(db, m);
    return { ok: true, conta_nova: !!r.conta_nova, acesso: ac };
}

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    const db = pg();
    try {
        const body = await req.json().catch(() => ({}));
        const acao = body.action;
        const { data: cfg } = await db.from("mat_config").select("simulador_pagamento").eq("id", 1).maybeSingle();
        if (!cfg?.simulador_pagamento) return j({ error: "Pagamento online ainda não está disponível. Nossa equipe entra em contato." }, 409);

        if (acao === "confirmar_simulado") {
            if (!UUID.test(String(body.pagamento_id))) return j({ error: "Pagamento inválido." }, 400);
            const { data: pag } = await db.from("mat_pagamentos").select("*").eq("id", body.pagamento_id).maybeSingle();
            if (!pag) return j({ error: "Pagamento não encontrado." }, 404);
            const { data: m } = await db.from("mat_matriculas").select("*").eq("id", pag.matricula_id).single();
            if (pag.status === "pago" && m.status === "ativa") return j({ ok: true, ja_pago: true, acesso: await liberarAcessos(db, m) });
            if (pag.status !== "pendente") return j({ error: "Esta cobrança não está mais disponível." }, 409);
            const r = await concluir(db, pag, m);
            return r.ok ? j(r) : j({ error: r.error }, 409);
        }

        if (!UUID.test(String(body.matricula_id))) return j({ error: "Matrícula inválida." }, 400);
        const { data: m } = await db.from("mat_matriculas").select("*").eq("id", body.matricula_id).maybeSingle();
        if (!m) return j({ error: "Matrícula não encontrada." }, 404);
        if (m.status === "ativa") return j({ estado: "ativa", numero: m.numero });
        if (m.status !== "aguardando_pagamento") return j({ error: "Assine o contrato antes de pagar." }, 409);

        // Duas formas de pagar: só a matrícula (1ª parcela, À VISTA: nunca se parcela uma mensalidade) ou o semestre (graduação)
        // / curso (pós) inteiro, que é o único que pode ser parcelado no cartão.
        const of = m.condicoes?.oferta ?? {};
        // Com valor_matricula (vem do plano do curso) a matrícula é cobrança à parte e o semestre/curso todo a inclui;
        // sem ele, a matrícula é a 1ª parcela da oferta (comportamento antigo).
        const matSeparada = Number(of.valor_matricula ?? 0) > 0;
        const valorMatricula = matSeparada ? Number(of.valor_matricula) : Number(of.valor_parcela ?? 0);
        const valorTotal = Math.round((Number(of.valor_total ?? 0) + (matSeparada ? valorMatricula : 0)) * 100) / 100;
        const nParcelas = Math.min(MAX_PARCELAS_CARTAO, Math.max(1, Number(of.num_parcelas ?? 1)));
        if (!(valorMatricula > 0) || !(valorTotal > 0)) return j({ error: "Valores da matrícula não cadastrados." }, 409);
        const rotuloTotal = of.nivel === "pos" ? "curso" : "semestre";

        if (acao === "opcoes") {
            return j({ numero: m.numero, curso: of.curso, valor_matricula: valorMatricula, valor_total: valorTotal, rotulo_total: rotuloTotal, max_parcelas: nParcelas, desconto_pix_pct: DESCONTO_PIX_PCT, simulado: true });
        }
        const modo = body.modo === "total" ? "total" : "matricula";
        const valorCheio = modo === "total" ? valorTotal : valorMatricula;

        if (acao === "pagar") {
            const forma = String(body.forma);
            const descPct = forma === "pix" ? DESCONTO_PIX_PCT : 0;
            const valor = Math.round(valorCheio * (1 - descPct / 100) * 100) / 100;
            if (!["pix", "boleto", "cartao"].includes(forma)) return j({ error: "Forma de pagamento inválida." }, 400);
            let parcelas = 1, dados: Record<string, unknown> = {}, status = "pendente";
            if (forma === "pix") {
                dados = { copia_cola: `00020126580014br.gov.bcb.pix0136SIMULADO-${digitos(12)}5204000053039865802BR5920FICV SIMULACAO6009JOAO PESSOA62070503***6304${digitos(4)}`, expira_min: 30 };
            } else if (forma === "boleto") {
                const venc = new Date(Date.now() + 3 * 86400_000);
                dados = { linha: `${digitos(5)}.${digitos(5)} ${digitos(5)}.${digitos(6)} ${digitos(5)}.${digitos(6)} ${digitos(1)} ${digitos(14)}`, vencimento: venc.toISOString().slice(0, 10) };
            } else {
                parcelas = modo === "total" ? Math.min(nParcelas, Math.max(1, Math.floor(Number(body.parcelas) || 1))) : 1;
                const c = body.cartao ?? {};
                const num = String(c.numero ?? "").replace(/\D/g, "");
                const val = String(c.validade ?? "").replace(/\D/g, "");
                const cvv = String(c.cvv ?? "").replace(/\D/g, "");
                const nome = String(c.nome ?? "").trim();
                if (num.length < 13 || num.length > 19 || !luhn(num)) return j({ error: "Número do cartão inválido." }, 400);
                const mm = Number(val.slice(0, 2)), aa = Number(val.slice(2, 4));
                const agora = new Date();
                if (val.length !== 4 || mm < 1 || mm > 12 || 2000 + aa < agora.getFullYear() || (2000 + aa === agora.getFullYear() && mm < agora.getMonth() + 1)) return j({ error: "Validade do cartão inválida." }, 400);
                if (cvv.length < 3 || cvv.length > 4) return j({ error: "CVV inválido." }, 400);
                if (nome.split(/\s+/).length < 2) return j({ error: "Informe o nome como está no cartão." }, 400);
                dados = { bandeira: bandeira(num), final: num.slice(-4) };
                status = num.endsWith("0002") ? "recusado" : "pago_pendente";
            }
            // cancela cobranças pendentes anteriores desta matrícula
            await db.from("mat_pagamentos").update({ status: "cancelado" }).eq("matricula_id", m.id).eq("status", "pendente");
            const { data: pag, error } = await db.from("mat_pagamentos").insert({ matricula_id: m.id, forma, parcelas, valor, status: status === "pago_pendente" ? "pendente" : status, dados: { ...dados, modo, ...(descPct ? { desconto_pct: descPct, valor_cheio: valorCheio } : {}) } }).select("*").single();
            if (error || !pag) return j({ error: "Não foi possível criar a cobrança." }, 500);
            if (status === "recusado") return j({ error: "Cartão recusado pela operadora (simulação). Tente outro cartão ou outra forma de pagamento." }, 402);
            if (forma === "cartao") {
                const r = await concluir(db, pag, m);
                return r.ok ? j({ ...r, pagamento_id: pag.id, forma, parcelas, valor_parcela: Math.round((valor / parcelas) * 100) / 100 }) : j({ error: r.error }, 409);
            }
            return j({ pagamento_id: pag.id, forma, valor, valor_cheio: valorCheio, desconto_pct: descPct, dados });
        }
        return j({ error: "Ação inválida." }, 400);
    } catch (e) {
        console.error("matricula-pagamento:", (e as Error).message);
        return j({ error: "Erro interno." }, 500);
    }
});
