// Chamada assinada (AWS SigV4) sem SDK. Usada pelo envio de e-mail (SES) e pela leitura de e-mails
// recebidos (S3).
const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256hex = async (d: string | Uint8Array) => hex(await crypto.subtle.digest("SHA-256", typeof d === "string" ? enc.encode(d) : d));
async function hmacRaw(key: ArrayBuffer | Uint8Array, msg: string): Promise<ArrayBuffer> {
    const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return crypto.subtle.sign("HMAC", k, enc.encode(msg));
}
/** Codifica um segmento de caminho como a AWS exige (RFC 3986). */
export const awsEnc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());

export async function awsFetch(o: {
    service: string; region: string; host: string; path: string; akid: string; secret: string;
    method?: string; query?: Record<string, string>; body?: string; headers?: Record<string, string>; signal?: AbortSignal;
}): Promise<Response> {
    const method = o.method ?? "GET", body = o.body ?? "";
    const payloadHash = await sha256hex(body);
    const amzDate = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""), day = amzDate.slice(0, 8);
    const h: Record<string, string> = {};
    for (const [k, v] of Object.entries(o.headers ?? {})) h[k.toLowerCase()] = v;
    h["host"] = o.host; h["x-amz-date"] = amzDate; h["x-amz-content-sha256"] = payloadHash;
    const names = Object.keys(h).sort();
    const q = Object.entries(o.query ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${awsEnc(k)}=${awsEnc(v)}`).join("&");
    const canonical = [method, o.path, q, names.map((n) => `${n}:${h[n].trim()}\n`).join(""), names.join(";"), payloadHash].join("\n");
    const scope = `${day}/${o.region}/${o.service}/aws4_request`;
    const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256hex(canonical)].join("\n");
    let k: ArrayBuffer | Uint8Array = enc.encode(`AWS4${o.secret}`);
    for (const part of [day, o.region, o.service, "aws4_request"]) k = await hmacRaw(k, part);
    const signature = hex(await hmacRaw(k, toSign));
    const send: Record<string, string> = { ...h, Authorization: `AWS4-HMAC-SHA256 Credential=${o.akid}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}` };
    delete send["host"];
    return fetch(`https://${o.host}${o.path}${q ? "?" + q : ""}`, { method, headers: send, body: method === "GET" ? undefined : body, signal: o.signal });
}
