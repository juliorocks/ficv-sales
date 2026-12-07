import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { formatarDataCurta, formatarDataLonga, formatarHora, horarioPassou, isoLocal } from "@/lib/agenda";
import { gerarConviteResponsavel, type AcessoGerado } from "@/lib/responsaveis-acesso";
import { AcessoDialog } from "@/components/responsaveis/AcessoDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export interface HorarioParaAgendar {
    id: string;
    data: string;
    hora_inicio: string;
    atendente: string;
}

interface AgendarManualDialogProps {
    /** Aberto a partir de um horário específico (clique no calendário). Null = escolher o horário no próprio dialog. */
    horario: HorarioParaAgendar | null;
    aberto: boolean;
    onOpenChange: (open: boolean) => void;
}

interface ResponsavelOpcao {
    id: string;
    nome: string;
    user_id: string | null;
}

interface HorarioLivre {
    id: string;
    data: string;
    hora_inicio: string;
    atendentes: { nome: string; ativo: boolean };
    agendamentos: { status: string }[];
}

/** A equipe marca a visita em nome de um responsável. Se ele ainda não tem conta, gera o link para criar a senha. */
export function AgendarManualDialog({ horario, aberto, onOpenChange }: AgendarManualDialogProps) {
    const queryClient = useQueryClient();
    const [responsavelId, setResponsavelId] = useState("");
    const [horarioId, setHorarioId] = useState("");
    const [alunoNome, setAlunoNome] = useState("");
    const [motivo, setMotivo] = useState("");
    const [salvando, setSalvando] = useState(false);
    const [convite, setConvite] = useState<{ nome: string; acesso: AcessoGerado } | null>(null);
    const [cadastrandoNovo, setCadastrandoNovo] = useState(false);
    const [nomeNovo, setNomeNovo] = useState("");
    const [emailNovo, setEmailNovo] = useState("");
    const [telefoneNovo, setTelefoneNovo] = useState("");

    const escolherHorario = horario == null;

    const { data: responsaveis } = useQuery({
        queryKey: ["responsaveis-para-agendar"],
        enabled: aberto,
        queryFn: async () => {
            const { data, error } = await supabase.from("responsaveis").select("id, nome, user_id").order("nome").limit(1000);
            if (error) throw error;
            return data as ResponsavelOpcao[];
        },
    });

    const { data: horariosLivres } = useQuery({
        queryKey: ["horarios-livres-para-agendar"],
        enabled: aberto && escolherHorario,
        queryFn: async () => {
            const { data, error } = await supabase
                .from("agenda_horarios")
                .select("id, data, hora_inicio, bloqueado, atendentes(nome, ativo), agendamentos(status)")
                .gte("data", isoLocal(new Date()))
                .order("data", { ascending: true })
                .order("hora_inicio", { ascending: true })
                .limit(500);
            if (error) throw error;
            return (data as unknown as (HorarioLivre & { bloqueado: boolean })[])
                .filter((h) => !h.bloqueado && h.atendentes.ativo && !h.agendamentos.some((a) => a.status === "agendado"));
        },
    });

    // Só horários que ainda não começaram.
    const opcoesHorario = useMemo(
        () => (horariosLivres ?? []).filter((h) => !horarioPassou(h.data, h.hora_inicio)),
        [horariosLivres],
    );

    useEffect(() => {
        if (aberto) {
            setResponsavelId("");
            setHorarioId("");
            setAlunoNome("");
            setMotivo("");
            setCadastrandoNovo(false);
            setNomeNovo("");
            setEmailNovo("");
            setTelefoneNovo("");
        }
    }, [aberto, horario]);

    const horarioFinal = horario?.id ?? horarioId;

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!cadastrandoNovo && !responsavelId) return toast.error("Escolha o responsável.");
        if (cadastrandoNovo && (!nomeNovo.trim() || !emailNovo.trim())) return toast.error("Informe o nome e o e-mail do responsável.");
        if (!horarioFinal) return toast.error("Escolha o horário.");
        if (horario && horarioPassou(horario.data, horario.hora_inicio)) return toast.error("Este horário já passou.");
        setSalvando(true);

        // Responsável novo: cadastra antes de agendar.
        let responsavel: ResponsavelOpcao | undefined;
        if (cadastrandoNovo) {
            const { data: criado, error: erroCadastro } = await supabase
                .from("responsaveis")
                .insert({ nome: nomeNovo.trim(), email: emailNovo.trim().toLowerCase(), telefone: telefoneNovo.trim() || null })
                .select("id, nome, user_id")
                .single();
            if (erroCadastro) {
                setSalvando(false);
                const duplicado = erroCadastro.message.includes("responsaveis_email_key");
                toast.error(duplicado ? "Já existe um responsável com este e-mail" : "Não foi possível cadastrar o responsável", {
                    description: duplicado ? "Escolha-o na lista em vez de cadastrar de novo." : erroCadastro.message,
                });
                return;
            }
            responsavel = criado as ResponsavelOpcao;
            queryClient.invalidateQueries({ queryKey: ["responsaveis"] });
        } else {
            responsavel = (responsaveis ?? []).find((r) => r.id === responsavelId);
        }
        const idResponsavel = responsavel!.id;

        const { error } = await supabase.from("agendamentos").insert({
            horario_id: horarioFinal,
            responsavel_id: idResponsavel,
            aluno_nome: alunoNome.trim() || null,
            motivo: motivo.trim() || null,
            status: "agendado",
        });
        if (error) {
            setSalvando(false);
            const ocupado = error.message.includes("agendamentos_horario_ativo");
            toast.error(ocupado ? "Este horário já tem um agendamento ativo" : "Não foi possível agendar", {
                description: ocupado ? undefined : error.message,
            });
            return;
        }
        queryClient.invalidateQueries({ queryKey: ["agenda-calendario"] });
        queryClient.invalidateQueries({ queryKey: ["agenda-lista"] });
        queryClient.invalidateQueries({ queryKey: ["portal-horarios"] });
        queryClient.invalidateQueries({ queryKey: ["horarios-livres-para-agendar"] });

        // Sem conta, o responsável não vê a visita no portal: gera o link para ele criar a senha.
        if (responsavel && !responsavel.user_id) {
            try {
                const acesso = await gerarConviteResponsavel(responsavel.id, "criar_conta");
                setConvite({ nome: responsavel.nome, acesso });
                onOpenChange(false);
            } catch (err) {
                toast.error("Visita agendada, mas não foi possível gerar o link", { description: (err as Error).message });
                onOpenChange(false);
            }
        } else {
            toast.success("Visita agendada");
            onOpenChange(false);
        }
        setSalvando(false);
    }

    const descricao = horario
        ? `${formatarDataLonga(horario.data)} às ${formatarHora(horario.hora_inicio)} com ${horario.atendente}.`
        : "Escolha o responsável e um horário livre.";

    return (
        <>
            <Dialog open={aberto} onOpenChange={onOpenChange}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Agendar visita</DialogTitle>
                        <DialogDescription>{descricao}</DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleSubmit} className="space-y-4">
                        {cadastrandoNovo ? (
                            <div className="space-y-3 rounded-lg border border-[var(--border)] p-3">
                                <div className="flex items-center justify-between">
                                    <p className="text-sm font-medium">Novo responsável</p>
                                    <button type="button" className="text-xs text-[var(--primary)] hover:underline" onClick={() => setCadastrandoNovo(false)}>
                                        Escolher da lista
                                    </button>
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="am-nome-resp">Nome</Label>
                                    <Input id="am-nome-resp" required value={nomeNovo} onChange={(e) => setNomeNovo(e.target.value)} />
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="am-email-resp">E-mail</Label>
                                        <Input id="am-email-resp" type="email" required value={emailNovo} onChange={(e) => setEmailNovo(e.target.value)} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="am-tel-resp">Telefone</Label>
                                        <Input id="am-tel-resp" value={telefoneNovo} onChange={(e) => setTelefoneNovo(e.target.value)} />
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <Label>Responsável</Label>
                                    <button type="button" className="text-xs text-[var(--primary)] hover:underline" onClick={() => setCadastrandoNovo(true)}>
                                        + Cadastrar novo
                                    </button>
                                </div>
                                <Select value={responsavelId} onValueChange={setResponsavelId}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Escolha o responsável" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {(responsaveis ?? []).map((r) => (
                                            <SelectItem key={r.id} value={r.id}>
                                                {r.nome}{r.user_id ? "" : " (sem conta)"}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}

                        {escolherHorario && (
                            <div className="space-y-1.5">
                                <Label>Horário livre</Label>
                                <Select value={horarioId} onValueChange={setHorarioId}>
                                    <SelectTrigger>
                                        <SelectValue placeholder={opcoesHorario.length ? "Escolha o horário" : "Nenhum horário livre"} />
                                    </SelectTrigger>
                                    <SelectContent className="max-h-72">
                                        {opcoesHorario.map((h) => (
                                            <SelectItem key={h.id} value={h.id}>
                                                {formatarDataCurta(h.data)} · {formatarHora(h.hora_inicio)} · {h.atendentes.nome}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}

                        <div className="space-y-1.5">
                            <Label htmlFor="am-aluno">Nome do aluno</Label>
                            <Input id="am-aluno" value={alunoNome} onChange={(e) => setAlunoNome(e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="am-motivo">Motivo</Label>
                            <Textarea id="am-motivo" rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
                            <Button type="submit" disabled={salvando}>
                                {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
                                Agendar
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <AcessoDialog
                open={convite != null}
                onOpenChange={(o) => {
                    if (!o) {
                        setConvite(null);
                        onOpenChange(false);
                    }
                }}
                titulo="Visita agendada — link para o responsável"
                descricao={convite ? `Envie este link para ${convite.nome}. Ele cria a senha e acompanha a visita pelo portal.` : ""}
                url={convite?.acesso.url ?? null}
                expiraEm={convite?.acesso.expiraEm ?? null}
                registro={null}
                onPrazoAlterado={() => {}}
                incluiAgendamento={null}
                onIncluiAgendamentoAlterado={() => {}}
            />
        </>
    );
}
