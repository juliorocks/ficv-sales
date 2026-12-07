import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import type { MotivoTransferencia } from "@/types/database";

/** Todos os motivos cadastrados (ativos e inativos), em ordem alfabética. */
export function useMotivosTransferencia() {
    return useQuery({
        queryKey: ["motivos-transferencia"],
        queryFn: async () => {
            const { data, error } = await supabase.from("motivos_transferencia").select("*").order("nome");
            if (error) throw error;
            return data as MotivoTransferencia[];
        },
    });
}

/** Só os motivos ativos — o que aparece nos formulários. */
export function motivosAtivos(motivos: MotivoTransferencia[] | undefined, atual?: string | null): string[] {
    const nomes = (motivos ?? []).filter((m) => m.ativo).map((m) => m.nome);
    // Mantém o motivo já gravado, mesmo se depois for desativado, para não perder o valor ao editar.
    if (atual && !nomes.includes(atual)) nomes.push(atual);
    return nomes;
}
