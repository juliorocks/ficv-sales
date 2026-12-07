import { useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2, Mic, Paperclip, Send, Settings2, Square, X, Zap } from "lucide-react";
import { toast } from "sonner";
import { enviarAnexo, tamanhoLegivel, type AnexoEnviado } from "@/lib/anexos";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface ComposerProps {
    conversaId: string;
    /** Envia o texto e/ou o anexo. Devolve true se gravou (aí o campo é limpo). */
    onEnviar: (dados: { corpo: string; anexo: AnexoEnviado | null }) => Promise<boolean>;
    enviando: boolean;
    placeholder?: string;
    /** Nota interna: destaca o campo em amarelo. */
    nota?: boolean;
    /** Controles extras na mesma linha (ex.: modo resposta/nota). */
    barraExtra?: ReactNode;
    /** Respostas rápidas disponíveis para inserir no texto. */
    rapidas?: { id: string; atalho: string; corpo: string }[];
    onGerenciarRapidas?: () => void;
}

function formatarTempo(segundos: number) {
    const m = Math.floor(segundos / 60);
    const s = segundos % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Campo de mensagem do chat: texto, anexo de arquivo/imagem e áudio gravado. */
export function Composer({ conversaId, onEnviar, enviando, placeholder, nota, barraExtra, rapidas, onGerenciarRapidas }: ComposerProps) {
    const [texto, setTexto] = useState("");
    const [rapidasAbertas, setRapidasAbertas] = useState(false);
    const [anexo, setAnexo] = useState<AnexoEnviado | null>(null);
    const [subindo, setSubindo] = useState(false);
    const [gravando, setGravando] = useState(false);
    const [segundos, setSegundos] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);
    const gravadorRef = useRef<MediaRecorder | null>(null);
    const pedacosRef = useRef<Blob[]>([]);

    useEffect(() => {
        setTexto("");
        setAnexo(null);
    }, [conversaId]);

    useEffect(() => {
        if (!gravando) return;
        const id = setInterval(() => setSegundos((s) => s + 1), 1000);
        return () => clearInterval(id);
    }, [gravando]);

    async function subir(arquivo: File) {
        setSubindo(true);
        try {
            setAnexo(await enviarAnexo(conversaId, arquivo));
        } catch (err) {
            toast.error("Não foi possível enviar o arquivo", { description: (err as Error).message });
        } finally {
            setSubindo(false);
        }
    }

    async function alternarGravacao() {
        if (gravando) {
            gravadorRef.current?.stop();
            setGravando(false);
            return;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const gravador = new MediaRecorder(stream);
            pedacosRef.current = [];
            gravador.ondataavailable = (e) => {
                if (e.data.size > 0) pedacosRef.current.push(e.data);
            };
            gravador.onstop = async () => {
                stream.getTracks().forEach((t) => t.stop());
                const tipo = gravador.mimeType || "audio/webm";
                const blob = new Blob(pedacosRef.current, { type: tipo });
                const ext = tipo.includes("ogg") ? "ogg" : tipo.includes("mp4") ? "m4a" : "webm";
                await subir(new File([blob], `audio-${new Date().toISOString().slice(11, 19).replace(/:/g, "")}.${ext}`, { type: tipo }));
            };
            gravador.start();
            gravadorRef.current = gravador;
            setSegundos(0);
            setGravando(true);
        } catch {
            toast.error("Não foi possível acessar o microfone. Verifique a permissão do navegador.");
        }
    }

    async function enviar() {
        if (subindo || gravando) return;
        if (!texto.trim() && !anexo) return;
        const ok = await onEnviar({ corpo: texto, anexo });
        if (ok) {
            setTexto("");
            setAnexo(null);
        }
    }

    return (
        <div className="space-y-2">
            {(anexo || subindo) && (
                <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 py-2 text-xs">
                    {subindo ? (
                        <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Enviando arquivo…
                        </>
                    ) : (
                        anexo && (
                            <>
                                <Paperclip className="h-3.5 w-3.5" />
                                <span className="min-w-0 truncate">{anexo.nome}</span>
                                <span className="text-[var(--text-muted)]">{tamanhoLegivel(anexo.tamanho)}</span>
                                <button type="button" className="ml-auto" aria-label="Remover anexo" onClick={() => setAnexo(null)}>
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            </>
                        )
                    )}
                </div>
            )}

            <div className="flex items-center gap-1.5">
                <button
                    type="button"
                    aria-label="Anexar arquivo ou imagem"
                    onClick={() => inputRef.current?.click()}
                    disabled={subindo || gravando}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] hover:bg-[var(--bg-card-hover)] disabled:opacity-50"
                >
                    <Paperclip className="h-4 w-4" />
                </button>
                <input
                    ref={inputRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                        const arquivo = e.target.files?.[0];
                        if (arquivo) subir(arquivo);
                        e.target.value = "";
                    }}
                />
                <button
                    type="button"
                    aria-label={gravando ? "Parar gravação" : "Gravar áudio"}
                    onClick={alternarGravacao}
                    disabled={subindo}
                    className={cn(
                        "flex h-9 w-9 items-center justify-center rounded-full border",
                        gravando ? "border-red-500 bg-red-500 text-white animate-pulse" : "border-[var(--border)] hover:bg-[var(--bg-card-hover)]",
                    )}
                >
                    {gravando ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                {gravando && <span className="font-mono text-xs text-red-500">Gravando {formatarTempo(segundos)}</span>}
                <div className="ml-auto flex items-center gap-1">
                    {barraExtra}
                    {rapidas && (
                        <button
                            type="button"
                            onClick={() => setRapidasAbertas((v) => !v)}
                            className="flex items-center gap-1 rounded-full border border-[var(--border)] px-3 py-1 text-xs"
                        >
                            <Zap className="h-3 w-3" /> Respostas rápidas
                        </button>
                    )}
                </div>
            </div>

            {rapidasAbertas && rapidas && (
                <div className="grid max-h-40 gap-1.5 overflow-y-auto rounded-lg border border-[var(--border)] p-2 sm:grid-cols-2">
                    {rapidas.map((r) => (
                        <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                                setTexto((t) => (t ? `${t}\n${r.corpo}` : r.corpo));
                                setRapidasAbertas(false);
                            }}
                            className="rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-card-hover)]"
                        >
                            <span className="font-semibold">{r.atalho}</span>
                            <span className="block truncate text-[var(--text-muted)]">{r.corpo}</span>
                        </button>
                    ))}
                    {rapidas.length === 0 && <p className="text-xs text-[var(--text-muted)]">Nenhuma resposta rápida cadastrada.</p>}
                    {onGerenciarRapidas && (
                        <button type="button" onClick={onGerenciarRapidas} className="col-span-full flex items-center gap-1 pt-1 text-left text-xs text-[var(--primary)] hover:underline">
                            <Settings2 className="h-3 w-3" /> Gerenciar respostas rápidas…
                        </button>
                    )}
                </div>
            )}

            <div className="flex items-end gap-2">
                <Textarea
                    rows={2}
                    className={cn(nota && "border-[#d97706] bg-[#FFFBEB]")}
                    placeholder={gravando ? "Grave ou pare a gravação para enviar…" : placeholder}
                    value={texto}
                    disabled={gravando}
                    onChange={(e) => setTexto(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            enviar();
                        }
                    }}
                />
                <Button
                    type="button"
                    onClick={enviar}
                    disabled={enviando || subindo || gravando || (!texto.trim() && !anexo)}
                    className={cn("h-10 rounded-full", nota && "bg-[#d97706] hover:bg-[#b45309]")}
                >
                    {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    {nota ? "Salvar nota" : "Enviar"}
                </Button>
            </div>
        </div>
    );
}
