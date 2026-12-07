// Cliente SOAP do Sponte CRM (WSAPIEdu). Cada escola tem seu próprio
// nCodigoCliente + sToken — guardados em `integrations.credentials`.

const SPONTE_URL = "https://api.sponteeducacional.net.br/WSAPIEdu.asmx";
const SPONTE_NS = "http://api.sponteeducacional.net.br/";

export interface SponteCredentials {
    codigo_cliente: string;
    token: string;
}

function soapEnvelope(method: string, creds: SponteCredentials, params: string) {
    return `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
               xmlns:xsd="http://www.w3.org/2001/XMLSchema"
               xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <${method} xmlns="${SPONTE_NS}">
      <nCodigoCliente>${creds.codigo_cliente}</nCodigoCliente>
      <sToken>${creds.token}</sToken>
      ${params}
    </${method}>
  </soap:Body>
</soap:Envelope>`;
}

export async function soapCall(method: string, creds: SponteCredentials, params: string): Promise<string> {
    const res = await fetch(SPONTE_URL, {
        method: "POST",
        headers: {
            "Content-Type": "text/xml; charset=utf-8",
            SOAPAction: `"${SPONTE_NS}${method}"`,
        },
        body: soapEnvelope(method, creds, params),
        signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`Sponte HTTP ${res.status}`);
    return new TextDecoder("utf-8").decode(await res.arrayBuffer());
}

export function extractAll(xml: string, tag: string): string[] {
    const re = new RegExp(`<${tag}>(.*?)<\/${tag}>`, "gs");
    const out: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(xml)) !== null) out.push(m[1]);
    return out;
}

/**
 * Desfaz a dupla codificação UTF-8 ("PrÃ©" → "Pré"). Texto já correto não muda:
 * só é refeito quando os bytes formam UTF-8 válido.
 */
export function corrigirDuplaCodificacao(texto: string): string {
    if (!/[\u00c2-\u00f4][\u0080-\u00bf]/.test(texto)) return texto;
    const bytes = new Uint8Array(texto.length);
    for (let i = 0; i < texto.length; i++) {
        const c = texto.charCodeAt(i);
        if (c > 255) return texto;
        bytes[i] = c;
    }
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
        return texto;
    }
}

export function extractFirst(xml: string, tag: string): string {
    const m = xml.match(new RegExp(`<${tag}>(.*?)<\/${tag}>`, "s"));
    return m ? corrigirDuplaCodificacao(m[1]) : "";
}

export function hasSoapFault(xml: string): string | null {
    if (!xml.includes("soap:Fault") && !xml.includes("<faultstring>")) return null;
    return extractFirst(xml, "faultstring") || "Falha SOAP desconhecida";
}

export function parseBrDate(s: string | null | undefined): string | null {
    if (!s) return null;
    const [d, mo, y] = s.split("/");
    if (!d || !mo || !y) return null;
    return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

export function parseBrNumber(s: string | null | undefined): number {
    if (!s) return 0;
    return parseFloat(s.replace(/\./g, "").replace(",", ".")) || 0;
}

/** Testa as credenciais com uma chamada leve (matrículas do dia). Lança erro se inválidas. */
export async function testConnection(creds: SponteCredentials): Promise<void> {
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, "/");
    const xml = await soapCall(
        "GetMatriculas",
        creds,
        `<sParametrosBusca>DataMatricula=${today} e ${today}</sParametrosBusca>`,
    );
    const fault = hasSoapFault(xml);
    if (fault) throw new Error(fault);
}
