import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useRealtimeTabela } from "@/hooks/useRealtimeTabela";

/** Sino do portal: pisca quando a equipe mandou mensagem que o responsável ainda não abriu. */
export function SinoNotificacoes() {
    const [aberto, setAberto] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    const { data } = useQuery({
        queryKey: ["portal-nao-lidas"],
        queryFn: async () => {
            const { data: rows, error } = await supabase.rpc("portal_nao_lidas");
            if (error) throw error;
            return rows;
        },
    });

    useRealtimeTabela("portal-sino", [
        { tabela: "conversa_mensagens", queryKey: ["portal-nao-lidas"] },
        { tabela: "conversas", queryKey: ["portal-nao-lidas"] },
    ]);

    // Fecha o painel ao clicar fora.
    useEffect(() => {
        function fechar(e: MouseEvent) {
            if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false);
        }
        document.addEventListener("mousedown", fechar);
        return () => document.removeEventListener("mousedown", fechar);
    }, []);

    const total = (data ?? []).reduce((soma, c) => soma + c.total, 0);

    return (
        <div ref={ref} className="relative">
            <button
                type="button"
                onClick={() => setAberto((v) => !v)}
                aria-label={total > 0 ? `${total} mensagem(ns) nova(s)` : "Notificações"}
                className="relative flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--bg-card-hover)]"
            >
                <Bell className="h-5 w-5" />
                {total > 0 && (
                    <>
                        <span className="absolute right-1.5 top-1.5 flex h-2.5 w-2.5">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#dc2626] opacity-75" />
                            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#dc2626]" />
                        </span>
                    </>
                )}
            </button>

            {aberto && (
                <div className="absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-card)] shadow-lg">
                    <p className="border-b border-[var(--border)] px-4 py-2.5 text-sm font-semibold">
                        {total > 0 ? `${total} mensagem(ns) nova(s)` : "Sem mensagens novas"}
                    </p>
                    <div className="max-h-72 overflow-y-auto">
                        {(data ?? []).map((c) => (
                            <Link
                                key={c.conversa_id}
                                to={`/portal/conversas/${c.conversa_id}`}
                                onClick={() => setAberto(false)}
                                className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-[var(--bg-card-hover)]"
                            >
                                <span className="min-w-0">
                                    <span className="block font-mono text-[11px] text-[var(--primary)]">CONV-{String(c.numero).padStart(4, "0")}</span>
                                    <span className="block truncate">{c.assunto}</span>
                                </span>
                                <span className="shrink-0 rounded-full bg-[#dc2626] px-2 py-0.5 text-xs font-semibold text-white">{c.total}</span>
                            </Link>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
