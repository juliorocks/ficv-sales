// matricula-cielo — pagamento REAL da matrícula pela Cielo (público, sem JWT; o simulador segue em matricula-pagamento).
// opcoes { matricula_id }            -> { cielo:false } se a Cielo não está ligada (o front cai no simulador); senão valores e formas
// sop_token { matricula_id }         -> AccessToken do Silent Order Post (1 cartão, 20 min) para o navegador
// pagar { matricula_id, forma, modo, parcelas?, payment_token?, bandeira? } -> cobra (cartão com PaymentToken do SOP, Pix, boleto)
// status { pagamento_id }            -> consulta a Cielo e dá baixa (polling de Pix/boleto)
// O número do cartão NUNCA passa por aqui: o navegador o entrega direto à Cielo e nós só recebemos o PaymentToken.
import { pg } from "../_shared/db.ts";
import { cobrarBoleto, cobrarCartao, cobrarPix, credenciais, sopAccessToken, situacao, type Ambiente } from "../_shared/cielo.ts";
import { sincronizarPagamento } from "../_shared/cieloBaixa.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const j = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DESCONTO_PIX_PCT = 5;
const MAX_PARCELAS_CARTAO = 12;
const PARCELA_MINIMA = 5;

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    const db = pg();
    try {
        const body = await req.json().catch(() => ({}));
        const acao = body.action;
        const { data: cfg } = await db.from("mat_config").select("cielo_ativo, cielo_ambiente").eq("id", 1).maybeSingle();
        if (!cfg?.cielo_ativo) return j({ cielo: false });
        const ambiente = (cfg.cielo_ambiente === "producao" ? "producao" : "sandbox") as Ambiente;

        if (acao === "status") {
            if (!UUID.test(String(body.pagamento_id))) return j({ error: "Pagamento inválido." }, 400);
            const { data: pag } = await db.from("mat_pagamentos").select("*").eq("id", body.pagamento_id).eq("provedor", "cielo").maybeSingle();
            if (!pag) return j({ error: "Pagamento não encontrado." }, 404);
            const r = await sincronizarPagamento(db, pag);
            if (!r.ok) return j({ error: r.error ?? "Não foi possível consultar agora." }, 502);
            if (r.situacao !== "pago") return j({ situacao: r.situacao });
            const { data: m } = await db.from("mat_matriculas").select("aluno, numero").eq("id", pag.matricula_id).single();
            return j({ situacao: "pago", acesso: { usuario: `${String(m.aluno.cpf).replace(/\D/g, "")}@aluno.ficv.br`, cpf: String(m.aluno.cpf).replace(/\D/g, "") }, forma: pag.forma, parcelas: pag.parcelas, valor_parcela: Math.round((Number(pag.valor) / pag.parcelas) * 100) / 100 });
        }

        if (!UUID.test(String(body.matricula_id))) return j({ error: "Matrícula inválida." }, 400);
        const { data: m } = await db.from("mat_matriculas").select("*").eq("id", body.matricula_id).maybeSingle();
        if (!m) return j({ error: "Matrícula não encontrada." }, 404);
        if (m.status === "ativa") return j({ estado: "ativa", numero: m.numero });
        if (m.status !== "aguardando_pagamento") return j({ error: "Assine o contrato antes de pagar." }, 409);

        const { data: of0 } = await db.from("mat_ofertas").select("empresa").eq("id", m.oferta_id).maybeSingle();
        const empresa = of0?.empresa === "escola" ? "escola" : "faculdade";
        const cred = await credenciais(empresa, ambiente);
        if (!cred) return j({ error: "Pagamento online ainda não está disponível. Nossa equipe entra em contato." }, 409);

        const of = m.condicoes?.oferta ?? {};
        const matSeparada = Number(of.valor_matricula ?? 0) > 0;
        const valorMatricula = matSeparada ? Number(of.valor_matricula) : Number(of.valor_parcela ?? 0);
        const valorTotal = Math.round((Number(of.valor_total ?? 0) + (matSeparada ? valorMatricula : 0)) * 100) / 100;
        const nParcelas = Math.min(MAX_PARCELAS_CARTAO, Math.max(1, Number(of.num_parcelas ?? 1)));
        if (!(valorMatricula > 0) || !(valorTotal > 0)) return j({ error: "Valores da matrícula não cadastrados." }, 409);
        const rotuloTotal = of.nivel === "pos" ? "curso" : "semestre";

        if (acao === "opcoes") return j({ cielo: true, ambiente, numero: m.numero, curso: of.curso, valor_matricula: valorMatricula, valor_total: valorTotal, rotulo_total: rotuloTotal, max_parcelas: nParcelas, desconto_pix_pct: DESCONTO_PIX_PCT });

        if (acao === "sop_token") {
            const t = await sopAccessToken(cred);
            if (!t.ok) { console.error("sop_token:", t.error); return j({ error: "Não foi possível iniciar o pagamento com cartão agora." }, 502); }
            return j({ access_token: t.token, ambiente });
        }

        if (acao === "pagar") {
            const forma = String(body.forma);
            if (!["pix", "boleto", "cartao"].includes(forma)) return j({ error: "Forma de pagamento inválida." }, 400);
            const modo = body.modo === "total" ? "total" : "matricula";
            const valorCheio = modo === "total" ? valorTotal : valorMatricula;
            const descPct = forma === "pix" ? DESCONTO_PIX_PCT : 0;
            const valor = Math.round(valorCheio * (1 - descPct / 100) * 100) / 100;
            const parcelas = forma === "cartao" && modo === "total" ? Math.min(nParcelas, Math.max(1, Math.floor(Number(body.parcelas) || 1))) : 1;
            if (parcelas > 1 && valor / parcelas < PARCELA_MINIMA) return j({ error: "Parcela abaixo do mínimo de R$ 5,00." }, 400);
            if (forma === "cartao" && !/^[0-9a-f-]{36}$/i.test(String(body.payment_token ?? ""))) return j({ error: "Dados do cartão não recebidos. Tente de novo." }, 400);

            await db.from("mat_pagamentos").update({ status: "cancelado" }).eq("matricula_id", m.id).eq("status", "pendente");
            // linha primeiro (id vira a referência da Cielo), depois a cobrança
            const { data: pag, error } = await db.from("mat_pagamentos").insert({ matricula_id: m.id, forma, parcelas, valor, status: "pendente", simulado: false, provedor: "cielo", empresa, ambiente, dados: { modo, ...(descPct ? { desconto_pct: descPct, valor_cheio: valorCheio } : {}) } }).select("*").single();
            if (error || !pag) return j({ error: "Não foi possível criar a cobrança." }, 500);
            // MerchantOrderId: número da matrícula + sufixo da tentativa (a Cielo não aceita repetir em 24 h)
            const ref = `${m.numero}${String(pag.id).replace(/-/g, "").slice(0, 8)}`.slice(0, 20);
            const e = m.aluno ?? {};
            const cli = { nome: String(e.nome ?? ""), cpf: String(e.cpf ?? ""), email: String(e.email ?? ""), nascimento: e.nascimento, endereco: { logradouro: e.logradouro, numero: e.numero, complemento: e.complemento, bairro: e.bairro, cidade: e.cidade, uf: e.uf, cep: e.cep } };
            let v;
            if (forma === "cartao") v = await cobrarCartao(cred, ref, cli, valor, parcelas, String(body.payment_token), body.bandeira ? String(body.bandeira) : undefined);
            else if (forma === "pix") v = await cobrarPix(cred, ref, cli, valor);
            else v = await cobrarBoleto(cred, ref, cli, valor, new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10), `Matricula FICV ${m.numero}`);
            if (!v.ok) {
                console.error("cielo pagar:", forma, v.status, v.erro);
                await db.from("mat_pagamentos").update({ status: "cancelado", provedor_ref: ref, dados: { ...pag.dados, erro: v.erro } }).eq("id", pag.id);
                return j({ error: forma === "cartao" ? "Não foi possível processar o cartão. Confira os dados ou use outro meio de pagamento." : "Não foi possível gerar a cobrança agora. Tente de novo." }, 502);
            }
            const p = v.payment;
            const extra: Record<string, unknown> = forma === "pix" ? { copia_cola: p.QrCodeString, qr_base64: p.QrCodeBase64Image }
                : forma === "boleto" ? { linha: p.DigitableLine, url: p.Url, vencimento: p.ExpirationDate }
                : { bandeira: p.CreditCard?.Brand, final: String(p.CreditCard?.CardNumber ?? "").slice(-4) };
            await db.from("mat_pagamentos").update({ provedor_id: v.paymentId, provedor_ref: ref, dados: { ...pag.dados, ...extra } }).eq("id", pag.id);
            const sit = situacao(v.status, p.Type);
            if (sit === "recusado") { await db.from("mat_pagamentos").update({ status: "recusado" }).eq("id", pag.id); return j({ error: "Cartão recusado pela operadora. Tente outro cartão ou outra forma de pagamento." }, 402); }
            if (forma === "cartao") {
                const r = await sincronizarPagamento(db, { ...pag, provedor_id: v.paymentId });
                if (r.situacao === "pago") return j({ situacao: "pago", pagamento_id: pag.id, forma, parcelas, valor_parcela: Math.round((valor / parcelas) * 100) / 100, acesso: { usuario: `${String(e.cpf).replace(/\D/g, "")}@aluno.ficv.br`, cpf: String(e.cpf).replace(/\D/g, "") } });
                return j({ error: "O pagamento não foi aprovado. Tente outro cartão ou outra forma de pagamento." }, 402);
            }
            return j({ pagamento_id: pag.id, forma, valor, valor_cheio: valorCheio, desconto_pct: descPct, dados: extra });
        }
        return j({ error: "Ação inválida." }, 400);
    } catch (e) {
        console.error("matricula-cielo:", (e as Error).message);
        return j({ error: "Erro interno." }, 500);
    }
});
