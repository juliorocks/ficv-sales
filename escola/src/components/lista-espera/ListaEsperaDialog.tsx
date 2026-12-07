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
import { Switch } from "@/components/ui/switch";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SponteMatchPicker } from "@/components/lista-espera/SponteMatchPicker";
import { SERIES, TURNOS, PRIORIDADES, CONTATO_STATUS, COMO_CONHECEU } from "@/lib/lista-espera-options";
import type { ListaEspera } from "@/types/database";

const schema = z.object({
    nome_aluno: z.string().trim().min(2, "Informe o nome do aluno"),
    nome_responsavel: z.string().trim().optional(),
    telefone: z.string().trim().optional(),
    email: z.string().trim().email("E-mail inválido").optional().or(z.literal("")),
    serie: z.string().min(1, "Selecione a série/turma pretendida"),
    turno: z.string().min(1),
    ano_letivo: z.coerce.number().int().min(2020).max(2100),
    data_entrada: z.string().min(1, "Informe a data de entrada"),
    ativo: z.boolean(),
    prioridade: z.string().min(1),
    contato_status: z.string().min(1),
    observacoes: z.string().trim().optional(),
    escola_origem: z.string().trim().optional(),
    como_conheceu: z.string().optional(),
});

// `ano_letivo` usa z.coerce, então o tipo de entrada do form (string do input)
// difere do tipo de saída depois do resolver (number) — RHF precisa dos dois.
type FormInput = z.input<typeof schema>;
type FormValues = z.output<typeof schema>;

interface ListaEsperaDialogProps {
    entry?: ListaEspera;
    onSaved: () => void;
}

export function ListaEsperaDialog({ entry, onSaved }: ListaEsperaDialogProps) {
    const isEdit = Boolean(entry);
    const { profile } = useAuth();
    const [open, setOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [sponteAlunoId, setSponteAlunoId] = useState<number | null>(entry?.sponte_aluno_id ?? null);

    const {
        register,
        handleSubmit,
        control,
        reset,
        formState: { errors },
    } = useForm<FormInput, unknown, FormValues>({
        resolver: zodResolver(schema),
        defaultValues: {
            nome_aluno: entry?.nome_aluno ?? "",
            nome_responsavel: entry?.nome_responsavel ?? "",
            telefone: entry?.telefone ?? "",
            email: entry?.email ?? "",
            serie: entry?.serie ?? "",
            turno: entry?.turno ?? "Qualquer",
            ano_letivo: entry?.ano_letivo ?? new Date().getFullYear() + 1,
            data_entrada: entry?.data_entrada ?? new Date().toISOString().slice(0, 10),
            ativo: entry ? entry.status === "Ativo" : true,
            prioridade: entry?.prioridade ?? "Não tem prioridade",
            contato_status: entry?.contato_status ?? "Não contatado",
            observacoes: entry?.observacoes ?? "",
            escola_origem: entry?.escola_origem ?? "",
            como_conheceu: entry?.como_conheceu ?? "",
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
            nome_aluno: values.nome_aluno,
            nome_responsavel: values.nome_responsavel || null,
            telefone: values.telefone || null,
            email: values.email || null,
            serie: values.serie,
            turno: values.turno,
            ano_letivo: values.ano_letivo,
            data_entrada: values.data_entrada,
            status: values.ativo ? "Ativo" : "Inativo",
            prioridade: values.prioridade,
            contato_status: values.contato_status,
            observacoes: values.observacoes || null,
            escola_origem: values.escola_origem || null,
            como_conheceu: values.como_conheceu || null,
            sponte_aluno_id: sponteAlunoId,
            ...(isEdit ? {} : { adicionado_por: profile?.full_name ?? null }),
        };

        const { error } = isEdit
            ? await supabase.from("lista_espera").update(payload).eq("id", entry!.id)
            : await supabase.from("lista_espera").insert(payload);
        setSubmitting(false);

        if (error) {
            toast.error("Não foi possível salvar", { description: error.message });
            return;
        }
        toast.success(isEdit ? "Registro atualizado" : "Adicionado à lista de espera");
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
                        Adicionar à lista
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{isEdit ? "Editar registro" : "Novo registro na lista de espera"}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="col-span-2 space-y-1.5">
                            <Label htmlFor="nome_aluno">Nome do aluno</Label>
                            <Input id="nome_aluno" {...register("nome_aluno")} error={errors.nome_aluno?.message} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="nome_responsavel">Nome do responsável</Label>
                            <Input id="nome_responsavel" {...register("nome_responsavel")} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="telefone">Telefone</Label>
                            <Input id="telefone" {...register("telefone")} />
                        </div>
                        <div className="col-span-2 space-y-1.5">
                            <Label htmlFor="email">E-mail</Label>
                            <Input id="email" type="email" {...register("email")} error={errors.email?.message} />
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        <div className="col-span-2 space-y-1.5">
                            <Label>Série / turma pretendida</Label>
                            <Controller
                                name="serie"
                                control={control}
                                render={({ field }) => (
                                    <Select value={field.value} onValueChange={field.onChange}>
                                        <SelectTrigger>
                                            <SelectValue placeholder="Selecione" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {SERIES.map((s) => (
                                                <SelectItem key={s} value={s}>
                                                    {s}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            />
                            {errors.serie && <p className="text-sm text-destructive">{errors.serie.message}</p>}
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="ano_letivo">Ano letivo</Label>
                            <Input id="ano_letivo" type="number" {...register("ano_letivo")} />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label>Turno</Label>
                            <Controller
                                name="turno"
                                control={control}
                                render={({ field }) => (
                                    <Select value={field.value} onValueChange={field.onChange}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {TURNOS.map((t) => (
                                                <SelectItem key={t} value={t}>
                                                    {t}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="data_entrada">Data de entrada na lista</Label>
                            <Input id="data_entrada" type="date" {...register("data_entrada")} />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label>Prioridade</Label>
                            <Controller
                                name="prioridade"
                                control={control}
                                render={({ field }) => (
                                    <Select value={field.value} onValueChange={field.onChange}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {PRIORIDADES.map((p) => (
                                                <SelectItem key={p} value={p}>
                                                    {p}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Status de contato</Label>
                            <Controller
                                name="contato_status"
                                control={control}
                                render={({ field }) => (
                                    <Select value={field.value} onValueChange={field.onChange}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {CONTATO_STATUS.map((c) => (
                                                <SelectItem key={c} value={c}>
                                                    {c}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            />
                        </div>
                    </div>

                    <div className="flex items-center justify-between rounded-md border border-input px-3 py-2.5">
                        <div>
                            <p className="text-sm font-medium text-[var(--text-main)]">Ativo na lista</p>
                            <p className="text-xs text-[var(--text-muted)]">Desligue quando o registro sair da lista de espera (matriculado, desistiu, etc.)</p>
                        </div>
                        <Controller
                            name="ativo"
                            control={control}
                            render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="observacoes">Observações</Label>
                        <Textarea id="observacoes" {...register("observacoes")} />
                    </div>

                    <div className="space-y-3 rounded-md border border-dashed border-input p-3">
                        <p className="text-xs font-medium text-[var(--text-muted)]">
                            Aluno novo — preencha só quando o registro virar matrícula
                        </p>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="escola_origem">Escola de origem</Label>
                                <Input id="escola_origem" {...register("escola_origem")} />
                            </div>
                            <div className="space-y-1.5">
                                <Label>Como conheceu a escola</Label>
                                <Controller
                                    name="como_conheceu"
                                    control={control}
                                    render={({ field }) => (
                                        <Select value={field.value || undefined} onValueChange={field.onChange}>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Selecione" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {COMO_CONHECEU.map((c) => (
                                                    <SelectItem key={c} value={c}>
                                                        {c}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    )}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center justify-between rounded-md bg-[var(--bg-card-hover)] px-3 py-2 text-sm">
                        <span className="text-[var(--text-muted)]">Registrado por</span>
                        <span className="font-medium text-[var(--text-main)]">
                            {isEdit ? entry?.adicionado_por ?? "—" : profile?.full_name ?? profile?.email ?? "—"}
                        </span>
                    </div>

                    <div className="space-y-1.5">
                        <Label>Vínculo com o Sponte (opcional)</Label>
                        <SponteMatchPicker value={sponteAlunoId} onChange={setSponteAlunoId} />
                        <p className="text-xs text-[var(--text-muted)]">
                            Vincular mostra sinais do Sponte (matrícula vigente, adimplência) — não altera status ou contato automaticamente.
                        </p>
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
