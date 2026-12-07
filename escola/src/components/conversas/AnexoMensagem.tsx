import { useQuery } from "@tanstack/react-query";
import { Download, FileText } from "lucide-react";
import { tamanhoLegivel, urlDoAnexo } from "@/lib/anexos";

interface AnexoMensagemProps {
    path: string;
    nome: string;
    tipo: string;
    tamanho: number | null;
}

/** Mostra o anexo da mensagem: imagem, áudio, vídeo ou arquivo para baixar. */
export function AnexoMensagem({ path, nome, tipo, tamanho }: AnexoMensagemProps) {
    const { data: url, isError } = useQuery({
        queryKey: ["anexo-url", path],
        queryFn: () => urlDoAnexo(path),
        staleTime: 30 * 60 * 1000,
    });

    if (isError) return <p className="text-xs text-red-500">Não foi possível abrir o anexo.</p>;
    if (!url) return <div className="h-12 w-48 animate-pulse rounded-md bg-[var(--bg-card-hover)]" />;

    if (tipo.startsWith("image/")) {
        return (
            <a href={url} target="_blank" rel="noreferrer" className="block">
                <img src={url} alt={nome} className="max-h-60 max-w-full rounded-lg" />
            </a>
        );
    }
    if (tipo.startsWith("audio/")) {
        return <audio controls preload="metadata" src={url} className="w-64 max-w-full" />;
    }
    if (tipo.startsWith("video/")) {
        return <video controls preload="metadata" src={url} className="max-h-60 max-w-full rounded-lg" />;
    }
    return (
        <a
            href={url}
            download={nome}
            className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-main)] hover:bg-[var(--bg-card-hover)]"
        >
            <FileText className="h-4 w-4 shrink-0" />
            <span className="min-w-0 truncate">{nome}</span>
            {tamanho != null && <span className="shrink-0 text-[var(--text-muted)]">{tamanhoLegivel(tamanho)}</span>}
            <Download className="ml-auto h-3.5 w-3.5 shrink-0" />
        </a>
    );
}
