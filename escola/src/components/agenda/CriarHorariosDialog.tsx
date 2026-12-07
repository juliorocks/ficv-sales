import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { formatarDataLonga } from "@/lib/agenda";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface CriarHorariosDialogProps {
    /** Dias em que os horários serão criados. Null = fechado. */
    datas: string[] | null;
    onOpenChange: (open: boolean) => void;
}

const HORARIOS_PADRAO = "08:00, 09:00, 10:00, 11:00, 12:00, 13:00, 14:00, 15:00, 16:00, 17:00";

/** Cria horários para os dias escolhidos (a partir do calendário), sem precisar ir à tela de configuração. */
export function CriarHorariosDialog({ datas, onOpenChange }: CriarHorariosDialogProps) {
    const queryClient = useQueryClient();
    const [atendentesEscolhidos, setAtendentesEscolhidos] = useState<string[]>([]);
    const [horarios, setHorarios] = useState(HORARIOS_PADRAO);
    const [duracao, setDuracao] = useState("60");
    const [salvando, setSalvando] = useState(false);

    const { data: atendentes } = useQuery({
        queryKey: ["atendentes-ativos-criar"],
        enabled: datas != null,
        queryFn: async () => {
            const { data, error } = await supabase.from("atendentes").select("id, nome").eq("ativo", true).order("nome");
            if (error) throw error;
            return data;
        },
    });

    useEffect(() => {
        if (datas) {
            setAtendentesEscolhidos([]);
            setHorarios(HORARIOS_PADRAO);
            setDuracao("60");
        }
    }, [datas]);

    function alternarAtendente(id: string) {
        setAtendentesEscolhidos((atual) => (atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]));
    }

    async function criar() {
        if (!datas) return;
        const horas = horarios
            .split(",")
            .map((h) => h.trim())
            .filter((h) => /^\d{1,2}:\d{2}$/.test(h))
            .map((h) => `${h.padStart(5, "0")}:00`);
        if (atendentesEscolhidos.length === 0) return toast.error("Escolha ao menos um atendente.");
        if (horas.length === 0) return toast.error("Informe os horários no formato 08:30, 09:00...");

        const linhas = datas.flatMap((data) =>
            atendentesEscolhidos.flatMap((atendente_id) =>
                horas.map((hora_inicio) => ({ atendente_id, data, hora_inicio, duracao_min: Number(duracao) })),
            ),
        );

        setSalvando(true);
        const { error } = await supabase
            .from("agenda_horarios")
            .upsert(linhas, { onConflict: "atendente_id,data,hora_inicio", ignoreDuplicates: true });
        setSalvando(false);
        if (error) {
            toast.error("Não foi possível criar os horários", { description: error.message });
            return;
        }
        toast.success(`${linhas.length} horário(s) criado(s)`, {
            description: "Horários que já existiam foram mantidos como estavam.",
        });
        queryClient.invalidateQueries({ queryKey: ["agenda-calendario"] });
        queryClient.invalidateQueries({ queryKey: ["agenda-horarios-proximos"] });
        queryClient.invalidateQueries({ queryKey: ["portal-horarios"] });
        onOpenChange(false);
    }

    const aberto = datas != null;
    return (
        <Dialog open={aberto} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>Criar horários</DialogTitle>
                    <DialogDescription>
                        {datas && (datas.length === 1
                            ? formatarDataLonga(datas[0])
                            : `${datas.length} dias selecionados`)}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    <div className="space-y-2">
                        <Label>Atendentes</Label>
                        <div className="flex flex-wrap gap-2">
                            {(atendentes ?? []).map((a) => {
                                const marcado = atendentesEscolhidos.includes(a.id);
                                return (
                                    <button
                                        key={a.id}
                                        type="button"
                                        onClick={() => alternarAtendente(a.id)}
                                        className={`rounded-full border px-3 py-1.5 text-sm ${marcado ? "border-[var(--primary)] bg-[var(--primary)] text-white" : "border-[var(--border)]"}`}
                                    >
                                        {a.nome}
                                    </button>
                                );
                            })}
                            {(atendentes ?? []).length === 0 && (
                                <p className="text-sm text-[var(--text-muted)]">Nenhum atendente ativo. Cadastre em Horários de atendimento.</p>
                            )}
                        </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="ch-horas">Horários de início</Label>
                            <Input id="ch-horas" value={horarios} onChange={(e) => setHorarios(e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Duração</Label>
                            <Select value={duracao} onValueChange={setDuracao}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="20">20 min</SelectItem>
                                    <SelectItem value="30">30 min</SelectItem>
                                    <SelectItem value="45">45 min</SelectItem>
                                    <SelectItem value="60">60 min</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </div>

                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
                    <Button type="button" onClick={criar} disabled={salvando}>
                        {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
                        Criar horários
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
