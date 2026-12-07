import { useState } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { caminhoLinkAgendamento, formatarDataHora, urlAbsoluta } from "@/lib/agenda";
import { gerarConviteResponsavel } from "@/lib/responsaveis-acesso";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Responsavel } from "@/types/database";

interface AcessoMostrado {
    titulo: string;
    url: string;
    expiraEm: string | null;
}

/** Ações de acesso de um responsável já cadastrado: convite, redefinir senha e link de agendamento. */
export function AcessosResponsavel({ responsavel }: { responsavel: Responsavel }) {
    const [gerando, setGerando] = useState<string | null>(null);
    const [mostrado, setMostrado] = useState<AcessoMostrado | null>(null);
    const [copiado, setCopiado] = useState(false);
    const temConta = responsavel.user_id != null;

    async function gerarConvite(tipo: "criar_conta" | "redefinir_senha") {
        setGerando(tipo);
        try {
            const acesso = await gerarConviteResponsavel(responsavel.id, tipo);
            setMostrado({
                titulo: tipo === "criar_conta" ? "Link de acesso ao portal (definir senha)" : "Link para redefinir a senha",
                url: acesso.url,
                expiraEm: acesso.expiraEm,
            });
        } catch (err) {
            toast.error("Não foi possível gerar o link", { description: (err as Error).message });
        } finally {
            setGerando(null);
        }
    }

    async function gerarLinkAgendamento() {
        setGerando("link");
        const { data, error } = await supabase
            .from("links_agendamento")
            .insert({ responsavel_id: responsavel.id })
            .select("token, expira_em")
            .single();
        setGerando(null);
        if (error) {
            toast.error("Não foi possível gerar o link", { description: error.message });
            return;
        }
        setMostrado({
            titulo: "Link de agendamento (36h)",
            url: urlAbsoluta(caminhoLinkAgendamento(data.token)),
            expiraEm: data.expira_em,
        });
    }

    async function copiar() {
        if (!mostrado) return;
        try {
            await navigator.clipboard.writeText(mostrado.url);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
        } catch {
            toast.error("Não foi possível copiar. Selecione o link e copie manualmente.");
        }
    }

    return (
        <div className="space-y-3 rounded-lg border border-[var(--border)] p-3">
            <p className="text-sm font-medium">Acesso ao portal</p>
            <p className="text-xs text-[var(--text-muted)]">
                Quem abre o link define a senha e entra no portal, onde aparecem os agendamentos dele.
            </p>
            <div className="flex flex-wrap gap-2">
                {!temConta && (
                    <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={gerando != null} onClick={() => gerarConvite("criar_conta")}>
                        {gerando === "criar_conta" && <Loader2 className="h-4 w-4 animate-spin" />} Link de acesso ao portal
                    </Button>
                )}
                {temConta && (
                    <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={gerando != null} onClick={() => gerarConvite("redefinir_senha")}>
                        {gerando === "redefinir_senha" && <Loader2 className="h-4 w-4 animate-spin" />} Redefinir senha
                    </Button>
                )}
                <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={gerando != null} onClick={gerarLinkAgendamento}>
                    {gerando === "link" && <Loader2 className="h-4 w-4 animate-spin" />} Link de agendamento
                </Button>
            </div>

            {mostrado && (
                <div className="space-y-2">
                    <p className="text-xs font-medium text-[var(--text-muted)]">{mostrado.titulo}</p>
                    <div className="flex gap-2">
                        <Input readOnly value={mostrado.url} onFocus={(e) => e.currentTarget.select()} />
                        <Button type="button" variant="outline" size="sm" onClick={copiar}>
                            {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                            {copiado ? "Copiado" : "Copiar"}
                        </Button>
                    </div>
                    {mostrado.expiraEm && <p className="text-xs text-[var(--text-muted)]">Válido até {formatarDataHora(mostrado.expiraEm)}.</p>}
                </div>
            )}
        </div>
    );
}
