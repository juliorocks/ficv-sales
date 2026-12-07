import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export interface SponteSignal {
    matriculado: boolean;
    /** "adimplente" | "inadimplente" | null (sem parcela sincronizada pra esse aluno) */
    financeiro: "adimplente" | "inadimplente" | null;
}

/**
 * Dado um lote de `sponte_aluno_id` (os vínculos da página atual da Lista de
 * Espera), busca em batch (não N+1) o sinal mais recente do Sponte pra cada
 * um: se já existe matrícula vigente, e a situação financeira. É só leitura
 * — nada aqui escreve de volta em `lista_espera`, é sempre um sinal pro
 * staff decidir, nunca uma automação silenciosa do funil.
 */
export function useSponteEnrichment(alunoIds: number[]) {
    const uniqueIds = [...new Set(alunoIds)].filter((id): id is number => id != null);

    return useQuery({
        queryKey: ["sponte-enrichment", uniqueIds],
        queryFn: async () => {
            const [matriculasRes, parcelasRes] = await Promise.all([
                supabase.from("sponte_matriculas").select("aluno_id, situacao").in("aluno_id", uniqueIds),
                supabase.from("sponte_parcelas").select("aluno_id, vencimento, data_pagamento").in("aluno_id", uniqueIds),
            ]);
            if (matriculasRes.error) throw matriculasRes.error;
            if (parcelasRes.error) throw parcelasRes.error;

            const today = new Date().toISOString().slice(0, 10);
            const signals = new Map<number, SponteSignal>();

            for (const id of uniqueIds) {
                const matriculas = matriculasRes.data.filter((m) => m.aluno_id === id);
                const parcelas = parcelasRes.data.filter((p) => p.aluno_id === id);

                const matriculado = matriculas.some((m) => m.situacao === "Vigente");
                const temAtraso = parcelas.some((p) => p.vencimento && p.vencimento < today && !p.data_pagamento);
                const financeiro: SponteSignal["financeiro"] =
                    parcelas.length === 0 ? null : temAtraso ? "inadimplente" : "adimplente";

                signals.set(id, { matriculado, financeiro });
            }
            return signals;
        },
        enabled: uniqueIds.length > 0,
    });
}
