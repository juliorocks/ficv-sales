import { useEffect } from "react"
import { supabase } from "@/lib/supabase"
import { showSuccess } from "@/utils/toast"
import { playNewLeadSound } from "@/utils/notificationSound"

// Avisa a equipe (não a recepção) quando chega um pré-cadastro que quer atendimento.
export function usePreCadastroAviso(ativo: boolean, userId: string | undefined) {
    useEffect(() => {
        if (!ativo || !userId) return
        const canal = supabase
            .channel("pre-cadastros-aviso")
            .on("postgres_changes", { event: "INSERT", schema: "public", table: "pre_cadastros" }, (payload) => {
                const p = payload.new as { nome?: string; quer_atendimento?: boolean; created_by?: string }
                if (p.created_by === userId || !p.quer_atendimento) return
                showSuccess(`Recepção: ${p.nome ?? "visitante"} aguarda atendimento`)
                playNewLeadSound()
            })
            .subscribe()
        return () => { supabase.removeChannel(canal) }
    }, [ativo, userId])
}
