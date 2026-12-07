import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, Pencil, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { canDeleteRecords } from "@/lib/roles";
import { isoLocal } from "@/lib/agenda";
import { AtendenteDialog } from "@/components/agenda/AtendenteDialog";
import { ProximosHorarios } from "@/components/agenda/ProximosHorarios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Atendente } from "@/types/database";

const DIAS = [
    { n: 1, label: "Seg" },
    { n: 2, label: "Ter" },
    { n: 3, label: "Qua" },
    { n: 4, label: "Qui" },
    { n: 5, label: "Sex" },
    { n: 6, label: "Sáb" },
];
const MAX_DIAS_GERADOS = 120;

function diasEntre(inicio: string, fim: string) {
    const dias: Date[] = [];
    const d = new Date(`${inicio}T12:00:00`);
    const f = new Date(`${fim}T12:00:00`);
    while (d <= f) {
        dias.push(new Date(d));
        d.setDate(d.getDate() + 1);
    }
    return dias;
}

export default function AgendaConfiguracao() {
    const { profile } = useAuth();
    const queryClient = useQueryClient();

    const [dialogAtendente, setDialogAtendente] = useState(false);
    const [editandoAtendente, setEditandoAtendente] = useState<Atendente | null>(null);

    const [selecionados, setSelecionados] = useState<string[]>([]);
    const [inicio, setInicio] = useState(() => isoLocal(new Date()));
    const [fim, setFim] = useState(() => {
        const d = new Date();
        d.setDate(d.getDate() + 14);
        return isoLocal(d);
    });
    const [horarios, setHorarios] = useState("08:00, 08:30, 09:00, 09:30, 10:00");
    const [duracao, setDuracao] = useState("30");
    const [diasSemana, setDiasSemana] = useState<number[]>([1, 2, 3, 4, 5]);
    const [gerando, setGerando] = useState(false);

    const { data: atendentes } = useQuery({
        queryKey: ["atendentes-todos"],
        queryFn: async () => {
            const { data, error } = await supabase.from("atendentes").select("*").order("nome");
            if (error) throw error;
            return data as Atendente[];
        },
    });

    async function excluirAtendente(a: Atendente) {
        if (!window.confirm(`Excluir ${a.nome}? Os horários dele também serão removidos.`)) return;
        const { error } = await supabase.from("atendentes").delete().eq("id", a.id);
        if (error) {
            toast.error("Não foi possível excluir", { description: error.message });
            return;
        }
        toast.success("Atendente excluído");
        queryClient.invalidateQueries({ queryKey: ["atendentes-todos"] });
        queryClient.invalidateQueries({ queryKey: ["agenda-horarios-proximos"] });
    }

    function alternarAtendente(id: string) {
        setSelecionados((atual) => (atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]));
    }

    function alternarDia(n: number) {
        setDiasSemana((atual) => (atual.includes(n) ? atual.filter((x) => x !== n) : [...atual, n]));
    }

    async function gerarHorarios() {
        const horas = horarios
            .split(",")
            .map((h) => h.trim())
            .filter((h) => /^\d{1,2}:\d{2}$/.test(h))
            .map((h) => `${h.padStart(5, "0")}:00`);

        if (selecionados.length === 0) return toast.error("Escolha ao menos um atendente.");
        if (horas.length === 0) return toast.error("Informe horários no formato 08:30, 09:00...");
        if (diasSemana.length === 0) return toast.error("Escolha ao menos um dia da semana.");
        if (fim < inicio) return toast.error("A data final é anterior à inicial.");

        const dias = diasEntre(inicio, fim);
        if (dias.length > MAX_DIAS_GERADOS) {
            return toast.error(`Gere no máximo ${MAX_DIAS_GERADOS} dias por vez.`);
        }

        const linhas = dias
            .filter((d) => diasSemana.includes(d.getDay() === 0 ? 7 : d.getDay()))
            .flatMap((d) =>
                selecionados.flatMap((atendente_id) =>
                    horas.map((hora_inicio) => ({
                        atendente_id,
                        data: isoLocal(d),
                        hora_inicio,
                        duracao_min: Number(duracao),
                    })),
                ),
            );

        if (linhas.length === 0) return toast.error("Nenhum dia da semana cai nesse período.");

        setGerando(true);
        const { error } = await supabase
            .from("agenda_horarios")
            .upsert(linhas, { onConflict: "atendente_id,data,hora_inicio", ignoreDuplicates: true });
        setGerando(false);

        if (error) {
            toast.error("Não foi possível gerar os horários", { description: error.message });
            return;
        }
        toast.success(`${linhas.length} horário(s) gerado(s)`, {
            description: "Horários já existentes foram mantidos como estavam.",
        });
        queryClient.invalidateQueries({ queryKey: ["agenda-horarios-proximos"] });
        queryClient.invalidateQueries({ queryKey: ["agenda-calendario"] });
    }

    return (
        <div className="space-y-6">
            <div>
                <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
                    <Link to="/agenda"><ArrowLeft className="h-4 w-4" /> Agendamentos</Link>
                </Button>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">Agenda</p>
                <h1 className="font-display text-2xl font-semibold text-[var(--text-main)]">Configurar atendimentos</h1>
                <p className="text-sm text-[var(--text-muted)]">
                    Cadastre os atendentes e os horários em que cada um recebe responsáveis.
                </p>
            </div>

            <Card>
                <CardHeader className="flex-row items-center justify-between space-y-0">
                    <div>
                        <CardTitle className="text-base">Atendentes</CardTitle>
                        <CardDescription>Quem atende as visitas. Cada atendente tem os próprios horários.</CardDescription>
                    </div>
                    <Button className="rounded-full" onClick={() => { setEditandoAtendente(null); setDialogAtendente(true); }}>
                        <Plus className="h-4 w-4" /> Novo atendente
                    </Button>
                </CardHeader>
                <CardContent>
                    <div className="overflow-hidden rounded-lg border border-[var(--border)]">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Nome</TableHead>
                                    <TableHead>Situação</TableHead>
                                    <TableHead className="w-24 text-right">Ações</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {(atendentes ?? []).length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={3} className="py-8 text-center text-[var(--text-muted)]">Nenhum atendente cadastrado.</TableCell>
                                    </TableRow>
                                )}
                                {(atendentes ?? []).map((a) => (
                                    <TableRow key={a.id}>
                                        <TableCell className="font-medium">{a.nome}</TableCell>
                                        <TableCell>
                                            {a.ativo ? <Badge variant="default">Ativo</Badge> : <Badge variant="secondary">Inativo</Badge>}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-1">
                                                <Button variant="ghost" size="icon" aria-label="Editar" onClick={() => { setEditandoAtendente(a); setDialogAtendente(true); }}>
                                                    <Pencil className="h-4 w-4" />
                                                </Button>
                                                {canDeleteRecords(profile?.role) && (
                                                    <Button variant="ghost" size="icon" aria-label="Excluir" onClick={() => excluirAtendente(a)}>
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Gerar horários</CardTitle>
                    <CardDescription>
                        Escolha os atendentes, o período e as horas. Se dois atendentes tiverem o mesmo horário, ele pode ser marcado duas vezes.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                    <div className="space-y-2">
                        <Label>Atendentes</Label>
                        <div className="flex flex-wrap gap-2">
                            {(atendentes ?? []).filter((a) => a.ativo).map((a) => {
                                const marcado = selecionados.includes(a.id);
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
                            {(atendentes ?? []).filter((a) => a.ativo).length === 0 && (
                                <p className="text-sm text-[var(--text-muted)]">Cadastre um atendente antes de gerar horários.</p>
                            )}
                        </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="ag-inicio">De</Label>
                            <Input id="ag-inicio" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="ag-fim">Até</Label>
                            <Input id="ag-fim" type="date" value={fim} onChange={(e) => setFim(e.target.value)} />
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

                    <div className="space-y-1.5">
                        <Label htmlFor="ag-horas">Horários de início (separados por vírgula)</Label>
                        <Input id="ag-horas" value={horarios} onChange={(e) => setHorarios(e.target.value)} />
                    </div>

                    <div className="space-y-2">
                        <Label>Dias da semana</Label>
                        <div className="flex flex-wrap gap-2">
                            {DIAS.map((d) => {
                                const marcado = diasSemana.includes(d.n);
                                return (
                                    <button
                                        key={d.n}
                                        type="button"
                                        onClick={() => alternarDia(d.n)}
                                        className={`rounded-full border px-3 py-1.5 text-sm ${marcado ? "border-[var(--primary)] bg-[var(--primary)] text-white" : "border-[var(--border)]"}`}
                                    >
                                        {d.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="flex justify-end">
                        <Button className="rounded-full" onClick={gerarHorarios} disabled={gerando}>
                            {gerando && <Loader2 className="h-4 w-4 animate-spin" />}
                            Gerar horários
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <ProximosHorarios />

            <AtendenteDialog open={dialogAtendente} onOpenChange={setDialogAtendente} atendente={editandoAtendente} />
        </div>
    );
}
