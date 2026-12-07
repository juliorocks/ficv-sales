import { useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TRANSFERENCIA_STATUS, TRANSFERENCIA_RESULTADO } from "@/lib/transferencias-options";
import { useMotivosTransferencia, motivosAtivos } from "@/hooks/useMotivosTransferencia";
import { SponteResultados, ultimaTurmaRegular } from "@/components/transferencias/SponteResultados";
import type { Transferencia } from "@/types/database";

const schema = z.object({
    aluno_nome: z.string().trim().min(2, "Informe o nome do aluno"),
    ra: z.string().trim().optional(),
    ultima_turma: z.string().trim().optional(),
    responsavel_nome: z.string().trim().optional(),
    telefone: z.string().trim().optional(),
    ano_letivo: z.coerce.number().int().min(2020).max(2100),
    ano_ingresso: z.coerce.number().int().min(1990).max(2100).optional().or(z.literal("")),
    data_solicitacao: z.string().min(1, "Informe a data da solicitação"),
    status: z.string().min(1),
    motivo: z.string().trim().optional(),
    desconto_atual: z.coerce.number().min(0).max(100).optional().or(z.literal("")),
    observacoes: z.string().trim().optional(),
    feedback_coordenacao: z.string().trim().optional(),
    resultado: z.string().optional(),
    responsavel_caso: z.string().trim().optional(),
});

type FormInput = z.input<typeof schema>;
type FormValues = z.output<typeof schema>;

interface TransferenciaDialogProps {
    entry?: Transferencia;
    onSaved: () => void;
}

export function TransferenciaDialog({ entry, onSaved }: TransferenciaDialogProps) {
    const isEdit = Boolean(entry);
    const { profile } = useAuth();
    const [open, setOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [sponteAlunoId, setSponteAlunoId] = useState<number | null>(entry?.sponte_aluno_id ?? null);
    const { data: motivos } = useMotivosTransferencia();
    const motivoOptions = motivosAtivos(motivos, entry?.motivo);

    const {
        register,
        handleSubmit,
        control,
        reset,
        watch,
        setValue,
        formState: { errors },
    } = useForm<FormInput, unknown, FormValues>({
        resolver: zodResolver(schema),
        defaultValues: {
            aluno_nome: entry?.aluno_nome ?? "",
            ra: entry?.ra ?? "",
            ultima_turma: entry?.ultima_turma ?? "",
            responsavel_nome: entry?.responsavel_nome ?? "",
            telefone: entry?.telefone ?? "",
            ano_letivo: entry?.ano_letivo ?? new Date().getFullYear() + 1,
            ano_ingresso: entry?.ano_ingresso ?? "",
            data_solicitacao: entry?.data_solicitacao ?? new Date().toISOString().slice(0, 10),
            status: entry?.status ?? "Em Produção",
            motivo: entry?.motivo ?? "",
            desconto_atual: entry?.desconto_atual ?? "",
            observacoes: entry?.observacoes ?? "",
            feedback_coordenacao: entry?.feedback_coordenacao ?? "",
            resultado: entry?.resultado ?? "",
            responsavel_caso: entry?.responsavel_caso ?? "",
        },
    });

    function handleOpenChange(next: boolean) {
        setOpen(next);
        if (next) {
            reset();
            setSponteAlunoId(entry?.sponte_aluno_id ?? null);
        }
    }

    async function onSubmit(values: FormValues) {
        setSubmitting(true);
        const payload = {
            aluno_nome: values.aluno_nome,
            ra: values.ra || null,
            ultima_turma: values.ultima_turma || null,
            responsavel_nome: values.responsavel_nome || null,
            telefone: values.telefone || null,
            ano_letivo: values.ano_letivo,
            ano_ingresso: values.ano_ingresso === "" || values.ano_ingresso == null ? null : values.ano_ingresso,
            data_solicitacao: values.data_solicitacao,
            status: values.status,
            motivo: values.motivo || null,
            desconto_atual: values.desconto_atual === "" || values.desconto_atual == null ? null : values.desconto_atual,
            observacoes: values.observacoes || null,
            feedback_coordenacao: values.feedback_coordenacao || null,
            resultado: values.resultado || null,
            responsavel_caso: values.responsavel_caso || null,
            sponte_aluno_id: sponteAlunoId,
            ...(isEdit ? {} : { adicionado_por: profile?.full_name ?? null }),
        };

        const { error } = isEdit
            ? await supabase.from("transferencias").update(payload).eq("id", entry!.id)
            : await supabase.from("transferencias").insert(payload);
        setSubmitting(false);

        if (error) {
            toast.error("Não foi possível salvar", { description: error.message });
            return;
        }
        toast.success(isEdit ? "Registro atualizado" : "Transferência registrada");
        setOpen(false);
        onSaved();
    }

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogTrigger asChild>
                {isEdit ? (
                    <Button size="icon" variant="ghost" title="Editar">
                        <Pencil className="h-4 w-4" />
                    </Button>
                ) : (
                    <Button className="rounded-full">
                        <Plus className="h-4 w-4" />
                        Nova transferência
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{isEdit ? "Editar transferência" : "Nova solicitação de transferência"}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="col-span-2 space-y-1.5">
                            <Label htmlFor="aluno_nome">Nome do aluno</Label>
                            <Input id="aluno_nome" {...register("aluno_nome")} error={errors.aluno_nome?.message} />
                            {!isEdit && (
                                <SponteResultados
                                    termo={watch("aluno_nome") ?? ""}
                                    onPick={async (a) => {
                                        const turma = await ultimaTurmaRegular(a.aluno_id);
                                        setValue("aluno_nome", a.nome, { shouldValidate: true });
                                        setValue("ra", a.ra);
                                        setValue("ultima_turma", turma ?? "");
                                        setValue("responsavel_nome", a.responsavel_nome);
                                        setValue("telefone", a.telefone);
                                        setSponteAlunoId(a.aluno_id);
                                    }}
                                />
                            )}
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="ra">RA</Label>
                            <Input id="ra" {...register("ra")} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="ultima_turma">Última turma</Label>
                            <Input id="ultima_turma" {...register("ultima_turma")} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="responsavel_nome">Responsável</Label>
                            <Input id="responsavel_nome" {...register("responsavel_nome")} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="telefone">Telefone</Label>
                            <Input id="telefone" {...register("telefone")} />
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="ano_letivo">Ano letivo</Label>
                            <Input id="ano_letivo" type="number" {...register("ano_letivo")} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="ano_ingresso">Ano de ingresso</Label>
                            <Input id="ano_ingresso" type="number" {...register("ano_ingresso")} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="data_solicitacao">Data da solicitação</Label>
                            <Input id="data_solicitacao" type="date" {...register("data_solicitacao")} />
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        <div className="space-y-1.5">
                            <Label>Status</Label>
                            <Controller
                                name="status"
                                control={control}
                                render={({ field }) => (
                                    <Select value={field.value} onValueChange={field.onChange}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {TRANSFERENCIA_STATUS.map((s) => (
                                                <SelectItem key={s} value={s}>
                                                    {s}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Resultado</Label>
                            <Controller
                                name="resultado"
                                control={control}
                                render={({ field }) => (
                                    <Select value={field.value || undefined} onValueChange={field.onChange}>
                                        <SelectTrigger>
                                            <SelectValue placeholder="Em aberto" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {TRANSFERENCIA_RESULTADO.map((r) => (
                                                <SelectItem key={r} value={r}>
                                                    {r}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="desconto_atual">Desconto atual (%)</Label>
                            <Input id="desconto_atual" type="number" step="0.01" {...register("desconto_atual")} />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label>Motivo</Label>
                        <Controller
                            name="motivo"
                            control={control}
                            render={({ field }) => (
                                <Select value={field.value || undefined} onValueChange={field.onChange}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Selecione o motivo" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {motivoOptions.map((m) => (
                                            <SelectItem key={m} value={m}>
                                                {m}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="responsavel_caso">Responsável pelo caso (interno)</Label>
                        <Input id="responsavel_caso" {...register("responsavel_caso")} />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="observacoes">Observações</Label>
                        <Textarea id="observacoes" {...register("observacoes")} />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="feedback_coordenacao">Feedback da coordenação</Label>
                        <Textarea id="feedback_coordenacao" {...register("feedback_coordenacao")} />
                    </div>


                    <DialogFooter>
                        <Button type="submit" className="rounded-full" disabled={submitting}>
                            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                            Salvar
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
