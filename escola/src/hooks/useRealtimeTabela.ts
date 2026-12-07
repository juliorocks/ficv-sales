import { useEffect } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

/** Ao mudar linhas das tabelas indicadas, recarrega as consultas informadas. */
export function useRealtimeTabela(nomeCanal: string, inscricoes: { tabela: string; queryKey: QueryKey }[]) {
    const queryClient = useQueryClient();

    useEffect(() => {
        let canal = supabase.channel(nomeCanal);
        for (const { tabela, queryKey } of inscricoes) {
            canal = canal.on("postgres_changes", { event: "*", schema: "escola", table: tabela }, () => {
                queryClient.invalidateQueries({ queryKey });
            });
        }
        canal.subscribe();
        return () => {
            supabase.removeChannel(canal);
        };
        // inscricoes é estável por tela; a chave do canal identifica a tela.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nomeCanal, queryClient]);
}
