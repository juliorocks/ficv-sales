// Mensagens do Amazon SNS entregues por HTTPS: confere a assinatura (certificado da própria AWS)
// e se o tópico é um dos nossos (segredo SES_SNS_TOPICOS, ARNs separados por vírgula; sem ele, recusa tudo).
import { getSecret } from "./secrets.ts";

export type SnsMsg = Record<string, string>;
const certs = new Map<string, CryptoKey>();

type Tlv = { tag: number; start: number; end: number };
function tlv(b: Uint8Array, off: number): Tlv {
    let p = off + 1, len = b[p++];
    if (len & 0x80) { const n = len & 0x7f; len = 0; for (let i = 0; i < n; i++) len = len * 256 + b[p++]; }
    return { tag: b[off], start: p, end: p + len };
}
/** Pega o SubjectPublicKeyInfo de um certificado X.509 (DER). */
function spkiDoCert(der: Uint8Array): Uint8Array {
    const cert = tlv(der, 0), tbs = tlv(der, cert.start);
    let p = tbs.start, t = tlv(der, p);
    if (t.tag === 0xa0) { p = t.end; }              // versão (opcional)
    for (let i = 0; i < 5; i++) { t = tlv(der, p); p = t.end; } // serial, algoritmo, emissor, validade, titular
    const spki = tlv(der, p);
    return der.slice(p, spki.end);
}
async function chave(url: string, hash: string): Promise<CryptoKey> {
    const id = `${url}|${hash}`;
    const c = certs.get(id);
    if (c) return c;
    const pem = await (await fetch(url, { signal: AbortSignal.timeout(10000) })).text();
    const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\s/g, "")), (ch) => ch.charCodeAt(0));
    const k = await crypto.subtle.importKey("spki", spkiDoCert(der), { name: "RSASSA-PKCS1-v1_5", hash }, false, ["verify"]);
    certs.set(id, k);
    return k;
}
const CAMPOS: Record<string, string[]> = {
    Notification: ["Message", "MessageId", "Subject", "Timestamp", "TopicArn", "Type"],
    SubscriptionConfirmation: ["Message", "MessageId", "SubscribeURL", "Timestamp", "Token", "TopicArn", "Type"],
    UnsubscribeConfirmation: ["Message", "MessageId", "SubscribeURL", "Timestamp", "Token", "TopicArn", "Type"],
};
const HOST_SNS = /^sns\.[a-z0-9-]+\.amazonaws\.com(\.cn)?$/;

/** Devolve a mensagem se a assinatura e o tópico conferem; senão null. */
export async function lerSns(texto: string, certFetch?: (url: string, hash: string) => Promise<CryptoKey>): Promise<SnsMsg | null> {
    let m: SnsMsg;
    try { m = JSON.parse(texto); } catch { return null; }
    const campos = CAMPOS[m.Type];
    if (!campos || !m.Signature || !m.SigningCertURL) return null;
    const permitidos = (await getSecret("SES_SNS_TOPICOS")).split(",").map((s) => s.trim()).filter(Boolean);
    if (!permitidos.includes(m.TopicArn)) return null;
    let u: URL;
    try { u = new URL(m.SigningCertURL); } catch { return null; }
    if (u.protocol !== "https:" || !HOST_SNS.test(u.hostname) || !u.pathname.endsWith(".pem")) return null;
    const hash = m.SignatureVersion === "2" ? "SHA-256" : "SHA-1";
    const str = campos.filter((c) => m[c] !== undefined).map((c) => `${c}\n${m[c]}\n`).join("");
    try {
        const k = await (certFetch ?? chave)(m.SigningCertURL, hash);
        const sig = Uint8Array.from(atob(m.Signature), (ch) => ch.charCodeAt(0));
        const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", k, sig, new TextEncoder().encode(str));
        return ok ? m : null;
    } catch (e) { console.error("sns: verificação falhou:", (e as Error).message); return null; }
}

/** Confirma a assinatura do tópico (só aceita endereço de confirmação da própria AWS). */
export async function confirmarSns(m: SnsMsg): Promise<boolean> {
    try {
        const u = new URL(m.SubscribeURL);
        if (u.protocol !== "https:" || !HOST_SNS.test(u.hostname)) return false;
        return (await fetch(u.toString(), { signal: AbortSignal.timeout(10000) })).ok;
    } catch { return false; }
}
