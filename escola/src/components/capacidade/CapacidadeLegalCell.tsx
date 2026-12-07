import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Input } from "@/components/ui/input";

interface CapacidadeLegalCellProps {
    turmaId: number;
    value: number | null;
}

/** Único campo manual desta tela — a capacidade legal é regra da escola, não
 * vem do Sponte. Edição inline: salva no blur/Enter, sem dialog. */
export function CapacidadeLegalCell({ turmaId, value }: CapacidadeLegalCellProps) {
    const queryClient = useQueryClient();
    const [draft, setDraft] = useState(value != null ? String(value) : "");

    const mutation = useMutation({
        mutationFn: async (newValue: number) => {
            const { error } = await supabase
                .from("turma_capacidade_legal")
                .upsert({ turma_id: turmaId, capacidade_legal: newValue }, { onConflict: "turma_id" });
            if (error) throw error;
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["capacidade-turmas"] }),
        onError: (error: Error) => toast.error("Não foi possível salvar", { description: error.message }),
    });

    function commit() {
        const parsed = draft.trim() === "" ? null : Number(draft);
        if (parsed === value || (parsed === null && value == null)) return;
        if (parsed == null || Number.isNaN(parsed) || parsed < 0) {
            setDraft(value != null ? String(value) : "");
            return;
        }
        mutation.mutate(parsed);
    }

    return (
        <div className="flex items-center gap-1.5">
            <Input
                type="number"
                min={0}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                className="h-8 w-20 text-sm"
                placeholder="—"
            />
            {mutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--text-muted)]" />}
        </div>
    );
}
