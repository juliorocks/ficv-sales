// Menu "Polos": cadastro dos polos e parceiros, link próprio de matrícula, comissão por venda, conferência (aceite),
// repasse pelo Contas a Pagar, indicadores e materiais de divulgação. Só admin.
import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { BarChart3, Building2, Megaphone, Percent, UserCheck } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { withTimeout } from "@/utils/withTimeout"
import { PolosDashboard } from "./PolosDashboard"
import { PolosCadastro } from "./PolosCadastro"
import { PolosComissoes } from "./PolosComissoes"
import { PolosMateriais } from "./PolosMateriais"
import { PolosSupervisores } from "./PolosSupervisores"

type Aba = "painel" | "polos" | "comissoes" | "supervisores" | "materiais"

export function PolosPainel() {
    const [aba, setAba] = useState<Aba>("painel")
    const { data: pend } = useQuery({
        queryKey: ["polo-comissoes-pendentes"], refetchInterval: 60_000,
        queryFn: async () => {
            const { count } = await withTimeout(supabase.from("polo_comissoes").select("id", { count: "exact", head: true }).eq("status", "a_conferir"), 12000, "Comissões")
            return count ?? 0
        },
    })
    const ABAS: [Aba, string, React.ReactNode][] = [
        ["painel", "Painel", <BarChart3 key="p" className="h-4 w-4" />],
        ["polos", "Polos", <Building2 key="o" className="h-4 w-4" />],
        ["comissoes", "Comissões", <Percent key="c" className="h-4 w-4" />],
        ["supervisores", "Supervisores", <UserCheck key="s" className="h-4 w-4" />],
        ["materiais", "Materiais", <Megaphone key="m" className="h-4 w-4" />],
    ]
    return (
        <div className="space-y-5">
            <div>
                <h2 className="text-xl font-semibold text-[var(--text-main)]">Polos e parceiros</h2>
                <p className="text-sm text-[var(--text-muted)]">Cada polo tem o seu link de matrícula. A venda entra na comissão dele, você confere e aprova, e o repasse sai pelo Contas a pagar.</p>
            </div>
            <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-[var(--border)]">
                {ABAS.map(([k, nome, ic]) => (
                    <button key={k} type="button" role="tab" aria-selected={aba === k} onClick={() => setAba(k)}
                        className={`-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${aba === k ? "border-primary text-primary" : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]"}`}>
                        {ic}{nome}
                        {k === "comissoes" && !!pend && <span className="rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-white">{pend}</span>}
                    </button>
                ))}
            </div>
            {aba === "painel" && <PolosDashboard irParaComissoes={() => setAba("comissoes")} irParaPolos={() => setAba("polos")} />}
            {aba === "polos" && <PolosCadastro />}
            {aba === "comissoes" && <PolosComissoes />}
            {aba === "supervisores" && <PolosSupervisores />}
            {aba === "materiais" && <PolosMateriais />}
        </div>
    )
}
