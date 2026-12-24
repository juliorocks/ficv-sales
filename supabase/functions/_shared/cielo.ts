// Cielo: cartão (Silent Order Post), Pix e boleto pela API E-commerce. Credenciais por empresa no Vault:
// CIELO_<EMPRESA>_MERCHANT_ID, CIELO_<EMPRESA>_MERCHANT_KEY, CIELO_<EMPRESA>_SOP_CLIENT_ID, CIELO_<EMPRESA>_SOP_CLIENT_SECRET
// (EMPRESA = FACULDADE | ESCOLA). Opcionais: CIELO_PIX_PROVIDER (padrão Cielo2), CIELO_BOLETO_PROVIDER
// (padrão Bradesco2 em produção e Simulado no sandbox). Confirmação de pagamento: SEMPRE consultando a venda (consultarVenda).
import { getSecret } from "./secrets.ts";

export type Ambiente = "sandbox" | "producao";
const HOSTS = {
    sandbox: { venda: "https://apisandbox.cieloecommerce.cielo.com.br", consulta: "https://apiquerysandbox.cieloecommerce.cielo.com.br", auth: "https://authsandbox.braspag.com.br", sop: "https://transactionsandbox.pagador.com.br" },
    producao: { venda: "https://api.cieloecommerce.cielo.com.br", consulta: "https://apiquery.cieloecommerce.cielo.com.br", auth: "https://auth.braspag.com.br", sop: "https://transaction.pagador.com.br" },
};

export type Cred = { empresa: string; ambiente: Ambiente; merchantId: string; merchantKey: string; sopId: string; sopSecret: string };

export async function credenciais(empresa: string, ambiente: Ambiente): Promise<Cred | null> {
    const e = empresa === "escola" ? "ESCOLA" : "FACULDADE";
    const [merchantId, merchantKey, sopId, sopSecret] = await Promise.all(
        ["MERCHANT_ID", "MERCHANT_KEY", "SOP_CLIENT_ID", "SOP_CLIENT_SECRET"].map(k => getSecret(`CIELO_${e}_${k}`)));
    if (!merchantId || !merchantKey) return null;
    return { empresa, ambiente, merchantId, merchantKey, sopId, sopSecret };
}

async function http(url: string, init: RequestInit): Promise<{ ok: boolean; status: number; data: any }> {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(25_000) });
    const t = await r.text();
    let data: any = null;
    try { data = t ? JSON.parse(t) : null; } catch { data = { raw: t.slice(0, 500) }; }
    return { ok: r.ok, status: r.status, data };
}

const cab = (c: Cred) => ({ "Content-Type": "application/json", MerchantId: c.merchantId, MerchantKey: c.merchantKey });

/** AccessToken do Silent Order Post: vale 20 min e para UM cartão. O navegador usa no script do SOP. */
export async function sopAccessToken(c: Cred): Promise<{ ok: boolean; token?: string; error?: string }> {
    if (!c.sopId || !c.sopSecret) return { ok: false, error: "SOP não configurado." };
    const h = HOSTS[c.ambiente];
    const oauth = await http(`${h.auth}/oauth2/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: `Basic ${btoa(`${c.sopId}:${c.sopSecret}`)}` },
        body: "grant_type=client_credentials",
    });
    if (!oauth.ok || !oauth.data?.access_token) return { ok: false, error: `OAuth ${oauth.status}` };
    const r = await http(`${h.sop}/post/api/public/v2/accesstoken`, { method: "POST", headers: { MerchantId: c.merchantId, Authorization: `Bearer ${oauth.data.access_token}` } });
    if (!r.ok || !r.data?.AccessToken) return { ok: false, error: `SOP ${r.status}` };
    return { ok: true, token: r.data.AccessToken };
}

export type Cliente = { nome: string; cpf: string; email: string; nascimento?: string; endereco?: { logradouro?: string; numero?: string; complemento?: string; bairro?: string; cidade?: string; uf?: string; cep?: string } };
const so = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const cent = (v: number) => Math.round(v * 100);
function customer(p: Cliente, comEndereco: boolean) {
    const e = p.endereco ?? {};
    return {
        Name: p.nome.slice(0, 61), Identity: so(p.cpf), IdentityType: "CPF", Email: p.email, ...(p.nascimento ? { Birthdate: p.nascimento } : {}),
        ...(comEndereco ? { Address: { Street: e.logradouro, Number: e.numero, Complement: e.complemento, ZipCode: so(e.cep), District: e.bairro, City: e.cidade, State: e.uf, Country: "BRA" } } : {}),
    };
}

export type Venda = { ok: boolean; status?: number; paymentId?: string; payment?: any; erro?: string };
async function criar(c: Cred, corpo: unknown): Promise<Venda> {
    const r = await http(`${HOSTS[c.ambiente].venda}/1/sales`, { method: "POST", headers: cab(c), body: JSON.stringify(corpo) });
    const p = r.data?.Payment;
    if (!r.ok || !p) return { ok: false, status: r.status, erro: Array.isArray(r.data) ? r.data.map((x: any) => x.Message).join("; ") : `HTTP ${r.status}` };
    return { ok: true, status: p.Status, paymentId: p.PaymentId, payment: p };
}

/** ref = MerchantOrderId (até 20 caracteres, não repetir em 24 h) */
export async function cobrarCartao(c: Cred, ref: string, p: Cliente, valor: number, parcelas: number, paymentToken: string, bandeira?: string, descricao = "FICV") {
    return criar(c, { MerchantOrderId: ref.slice(0, 20), Customer: customer(p, false), Payment: { Type: "CreditCard", Amount: cent(valor), Installments: parcelas, Capture: true, SoftDescriptor: descricao.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 13), CreditCard: { PaymentToken: paymentToken, ...(bandeira ? { Brand: bandeira } : {}) } } });
}

export async function cobrarPix(c: Cred, ref: string, p: Cliente, valor: number, expiraSeg = 1800) {
    const provider = (await getSecret("CIELO_PIX_PROVIDER")) || "Cielo2";
    return criar(c, { MerchantOrderId: ref.slice(0, 20), Customer: customer(p, false), Payment: { Type: "Pix", Provider: provider, Amount: cent(valor), QrCode: { Expiration: expiraSeg } } });
}

export async function cobrarBoleto(c: Cred, ref: string, p: Cliente, valor: number, vencimento: string, instrucoes = "Matricula FICV") {
    const provider = (await getSecret("CIELO_BOLETO_PROVIDER")) || (c.ambiente === "sandbox" ? "Simulado" : "Bradesco2");
    return criar(c, { MerchantOrderId: ref.slice(0, 20), Customer: customer(p, true), Payment: { Type: "Boleto", Provider: provider, Amount: cent(valor), BoletoNumber: ref.slice(0, 15), Assignor: "FICV", Demonstrative: instrucoes.slice(0, 255), ExpirationDate: vencimento, Identification: so(p.cpf), Instructions: instrucoes.slice(0, 450) } });
}

export async function consultarVenda(c: Cred, paymentId: string): Promise<Venda> {
    const r = await http(`${HOSTS[c.ambiente].consulta}/1/sales/${encodeURIComponent(paymentId)}`, { headers: cab(c) });
    const p = r.data?.Payment;
    if (!r.ok || !p) return { ok: false, status: r.status, erro: `HTTP ${r.status}` };
    return { ok: true, status: p.Status, paymentId: p.PaymentId, payment: p };
}

export type SituacaoCielo = "pago" | "pendente" | "recusado" | "cancelado" | "estornado";
/** 0 NotFinished, 1 Authorized, 2 PaymentConfirmed, 3 Denied, 10 Voided, 11 Refunded, 12 Pending, 13 Aborted, 20 Scheduled */
export function situacao(status: number | undefined, tipo: string): SituacaoCielo {
    if (status === 2) return "pago";
    // status 1 (só autorizado, sem captura) NÃO é dinheiro: fica pendente. `tipo` reservado p/ regras por meio.
    void tipo;
    if (status === 3) return "recusado";
    if (status === 10 || status === 13) return "cancelado";
    if (status === 11) return "estornado";
    return "pendente";
}
