import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { ResponsavelDialog } from "@/components/responsaveis/ResponsavelDialog";
import type { Responsavel } from "@/types/database";

/** Abre o cadastro do responsável (dados e acessos ao portal) a partir da agenda. */
export function EditarResponsavelButton({ responsavelId, nome }: { responsavelId: string; nome: string }) {
    const [aberto, setAberto] = useState(false);

    const { data } = useQuery({
        queryKey: ["responsavel-editar", responsavelId],
        enabled: aberto,
        queryFn: async () => {
            const { data: r, error } = await supabase.from("responsaveis").select("*").eq("id", responsavelId).single();
            if (error) throw error;
            return r as Responsavel;
        },
    });

    return (
        <>
            <button
                type="button"
                onClick={() => setAberto(true)}
                className="inline-flex items-center gap-1 text-xs text-[var(--primary)] hover:underline"
                title={`Editar cadastro de ${nome}`}
            >
                <Pencil className="h-3 w-3" /> Editar
            </button>
            {aberto && data && (
                <ResponsavelDialog open={aberto} onOpenChange={setAberto} responsavel={data} />
            )}
        </>
    );
}
