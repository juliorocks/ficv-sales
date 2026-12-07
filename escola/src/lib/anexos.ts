import { supabase } from "@/lib/supabase";

export const BUCKET_ANEXOS = "escola-conversas-anexos";
export const TAMANHO_MAXIMO_ANEXO = 20 * 1024 * 1024;

export interface AnexoEnviado {
    path: string;
    nome: string;
    tipo: string;
    tamanho: number;
}

/** Envia o arquivo para a pasta da conversa e devolve os dados para gravar na mensagem. */
export async function enviarAnexo(conversaId: string, arquivo: File): Promise<AnexoEnviado> {
    if (arquivo.size > TAMANHO_MAXIMO_ANEXO) {
        throw new Error("O arquivo passa de 20 MB.");
    }
    const nomeSeguro = arquivo.name.replace(/[^\w.\-]+/g, "_");
    const path = `${conversaId}/${crypto.randomUUID()}-${nomeSeguro}`;
    const { error } = await supabase.storage
        .from(BUCKET_ANEXOS)
        .upload(path, arquivo, { contentType: arquivo.type || "application/octet-stream", upsert: false });
    if (error) throw error;
    return { path, nome: arquivo.name, tipo: arquivo.type || "application/octet-stream", tamanho: arquivo.size };
}

/** Link temporário (1 hora) para abrir ou tocar o anexo. */
export async function urlDoAnexo(path: string) {
    const { data, error } = await supabase.storage.from(BUCKET_ANEXOS).createSignedUrl(path, 3600);
    if (error) throw error;
    return data.signedUrl;
}

export function tamanhoLegivel(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
