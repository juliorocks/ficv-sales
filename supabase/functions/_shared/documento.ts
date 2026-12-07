// Emissão de documento oficial com autenticidade (código público, hash SHA-256, IP, quem emitiu): tabela documentos_emitidos.
// Qualquer documento novo (certificado de matrícula, contrato, declarações...) chama `registrarDocumento` e imprime o código/hash/QR.
// Quem importa: documento-emitir, documento-verificar.
export const TIPOS_DOCUMENTO: Record<string, string> = {
    historico_escolar: "Histórico escolar",
    certificado_matricula: "Certificado de matrícula",
    declaracao_matricula: "Declaração de matrícula",
    declaracao_falta: "Declaração de falta",
    declaracao_provas: "Declaração de provas",
    contrato_matricula: "Contrato de matrícula",
};
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem 0/O/1/I

export const canonico = (v: unknown): string =>
    Array.isArray(v) ? `[${v.map(canonico).join(",")}]`
    : v && typeof v === "object" ? `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonico((v as any)[k])}`).join(",")}}`
    : JSON.stringify(v ?? null);
export const sha256 = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const novoCodigo = () => {
    const c = [...crypto.getRandomValues(new Uint8Array(12))].map((x) => ALFABETO[x % ALFABETO.length]).join("");
    return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}`;
};

export type NovoDocumento = { tipo: string; alunoId?: number | null; alunoNome: string; curso?: string | null; conteudo: Record<string, unknown>; emitidoPor?: string | null; emitidoPorNome?: string | null; ip?: string | null; agente?: string | null };

export async function registrarDocumento(db: any, d: NovoDocumento): Promise<{ ok: true; codigo: string; hash: string; emitido_em: string } | { ok: false; error: string; status: number }> {
    if (!TIPOS_DOCUMENTO[d.tipo]) return { ok: false, error: "Tipo de documento desconhecido.", status: 400 };
    const texto = canonico(d.conteudo);
    if (texto.length > 400_000) return { ok: false, error: "Documento grande demais.", status: 413 };
    const hash = await sha256(texto);
    for (let i = 0; i < 5; i++) {
        const { data, error } = await db.from("documentos_emitidos").insert({
            codigo: novoCodigo(), tipo: d.tipo, aluno_id: d.alunoId ?? null, aluno_nome: d.alunoNome.slice(0, 200) || "—", curso: d.curso?.slice(0, 200) ?? null,
            conteudo: d.conteudo, hash, emitido_por: d.emitidoPor ?? null, emitido_por_nome: d.emitidoPorNome ?? null, ip: d.ip ?? null, agente: d.agente?.slice(0, 300) ?? null,
        }).select("codigo, hash, emitido_em").single();
        if (!error && data) return { ok: true, ...data };
        if (!/duplicate|unique/i.test(error?.message ?? "")) return { ok: false, error: "Não foi possível registrar o documento.", status: 500 };
    }
    return { ok: false, error: "Não foi possível gerar o código.", status: 500 };
}
