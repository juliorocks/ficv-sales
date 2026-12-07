import { useEffect, useState } from "react";
import { Copy, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatarDataHora } from "@/lib/agenda";

/** Registro que controla o acesso: um convite (criar conta) ou um link de agendamento. */
export interface RegistroAcesso {
    tabela: "convites_responsavel" | "links_agendamento";
    id: string;
}

interface AcessoDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    titulo: string;
    descricao: string;
    url: string | null;
    expiraEm: string | null;
    registro: RegistroAcesso | null;
    onPrazoAlterado: (novaExpiracao: string) => void;
    /** Só para convites: se o link de agendamento já fica disponível ao criar a conta. */
    incluiAgendamento: boolean | null;
    onIncluiAgendamentoAlterado: (valor: boolean) => void;
}

/** Converte ISO para o valor de "datetime-local" no fuso do navegador. */
function paraCampoLocal(iso: string) {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Mostra o link gerado para copiar e permite ajustar até quando ele vale. */
export function AcessoDialog({
    open,
    onOpenChange,
    titulo,
    descricao,
    url,
    expiraEm,
    registro,
    onPrazoAlterado,
    incluiAgendamento,
    onIncluiAgendamentoAlterado,
}: AcessoDialogProps) {
    const [copiado, setCopiado] = useState(false);
    const [salvandoToggle, setSalvandoToggle] = useState(false);
    const [editandoPrazo, setEditandoPrazo] = useState(false);
    const [campoPrazo, setCampoPrazo] = useState("");
    const [salvando, setSalvando] = useState(false);

    useEffect(() => {
        if (expiraEm) setCampoPrazo(paraCampoLocal(expiraEm));
        setEditandoPrazo(false);
    }, [expiraEm, open]);

    async function copiar() {
        if (!url) return;
        try {
            await navigator.clipboard.writeText(url);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
        } catch {
            toast.error("Não foi possível copiar. Selecione o link e copie manualmente.");
        }
    }

    async function alterarIncluiAgendamento(valor: boolean) {
        if (!registro) return;
        setSalvandoToggle(true);
        const { error } = await supabase
            .from("convites_responsavel")
            .update({ gerar_link_agendamento: valor })
            .eq("id", registro.id);
        setSalvandoToggle(false);
        if (error) {
            toast.error("Não foi possível alterar", { description: error.message });
            return;
        }
        onIncluiAgendamentoAlterado(valor);
    }

    async function salvarPrazo() {
        if (!registro || !campoPrazo) return;
        const novo = new Date(campoPrazo);
        if (Number.isNaN(novo.getTime()) || novo.getTime() <= Date.now()) {
            toast.error("Escolha uma data e hora no futuro.");
            return;
        }
        setSalvando(true);
        const { error } = await supabase
            .from(registro.tabela)
            .update({ expira_em: novo.toISOString() })
            .eq("id", registro.id);
        setSalvando(false);
        if (error) {
            toast.error("Não foi possível alterar o prazo", { description: error.message });
            return;
        }
        toast.success("Prazo atualizado");
        onPrazoAlterado(novo.toISOString());
        setEditandoPrazo(false);
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>{titulo}</DialogTitle>
                    <DialogDescription>{descricao}</DialogDescription>
                </DialogHeader>
                <div className="flex gap-2">
                    <Input readOnly value={url ?? ""} onFocus={(e) => e.currentTarget.select()} />
                    <Button type="button" variant="outline" onClick={copiar}>
                        {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        {copiado ? "Copiado" : "Copiar"}
                    </Button>
                </div>

                {expiraEm && !editandoPrazo && (
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-sm text-[var(--text-muted)]">Válido até {formatarDataHora(expiraEm)}.</p>
                        {registro && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => setEditandoPrazo(true)}>
                                Alterar prazo
                            </Button>
                        )}
                    </div>
                )}

                {incluiAgendamento !== null && (
                    <div className="flex items-center justify-between gap-4 rounded-lg border border-[var(--border)] p-3">
                        <div>
                            <p className="text-sm font-medium">Liberar agendamento ao entrar</p>
                            <p className="text-xs text-[var(--text-muted)]">
                                {incluiAgendamento
                                    ? "Ao criar a conta, o responsável já recebe um link para escolher o horário (36h)."
                                    : "A conta é criada sem link de agendamento. Você envia um link depois."}
                            </p>
                        </div>
                        <Switch
                            checked={incluiAgendamento}
                            disabled={salvandoToggle}
                            onCheckedChange={alterarIncluiAgendamento}
                        />
                    </div>
                )}

                {editandoPrazo && (
                    <div className="space-y-3 rounded-lg border border-[var(--border)] p-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="acesso-prazo">Válido até</Label>
                            <Input
                                id="acesso-prazo"
                                type="datetime-local"
                                value={campoPrazo}
                                onChange={(e) => setCampoPrazo(e.target.value)}
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button type="button" variant="ghost" size="sm" onClick={() => { setEditandoPrazo(false); if (expiraEm) setCampoPrazo(paraCampoLocal(expiraEm)); }}>
                                Cancelar
                            </Button>
                            <Button type="button" size="sm" onClick={salvarPrazo} disabled={salvando}>
                                {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
                                Salvar prazo
                            </Button>
                        </div>
                    </div>
                )}

                <DialogFooter>
                    <Button type="button" onClick={() => onOpenChange(false)}>Fechar</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
