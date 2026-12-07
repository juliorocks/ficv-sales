import { useState, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { LogoIcon } from "@/components/LogoMark";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SERIES, TURNOS, PRIORIDADES } from "@/lib/lista-espera-options";
import { cn } from "@/lib/utils";
import type { ListaEsperaInsert } from "@/types/database";

type Values = {
    nome_aluno: string;
    nome_responsavel: string;
    telefone: string;
    email: string;
    serie: string;
    turno: string;
    ano_letivo: string;
    prioridade: string;
    observacoes: string;
};

const INITIAL: Values = {
    nome_aluno: "",
    nome_responsavel: "",
    telefone: "",
    email: "",
    serie: "",
    turno: "Qualquer",
    ano_letivo: String(new Date().getFullYear() + 1),
    prioridade: "Não tem prioridade",
    observacoes: "",
};

type Step =
    | { key: keyof Values; kind: "text"; question: string; hint?: string; inputType?: string; required: boolean }
    | { key: keyof Values; kind: "choice"; question: string; options: readonly string[]; required: boolean }
    | { key: keyof Values; kind: "textarea"; question: string; hint?: string; required: boolean };

const STEPS: Step[] = [
    { key: "nome_aluno", kind: "text", question: "Qual é o nome completo do aluno?", required: true },
    { key: "nome_responsavel", kind: "text", question: "E o nome do responsável?", required: true },
    { key: "telefone", kind: "text", question: "Qual o telefone para contato?", hint: "Com DDD", inputType: "tel", required: true },
    { key: "email", kind: "text", question: "E-mail do responsável", hint: "Opcional", inputType: "email", required: false },
    { key: "serie", kind: "choice", question: "Para qual série/turma o aluno está se inscrevendo?", options: SERIES, required: true },
    { key: "turno", kind: "choice", question: "Qual turno você prefere?", options: TURNOS, required: true },
    { key: "ano_letivo", kind: "choice", question: "Para qual ano letivo?", options: ["2027", "2028", "2029"], required: true },
    { key: "prioridade", kind: "choice", question: "Existe alguma prioridade?", options: PRIORIDADES, required: true },
    { key: "observacoes", kind: "textarea", question: "Quer deixar alguma observação?", hint: "Opcional", required: false },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(step: Step, value: string): string | null {
    const v = value.trim();
    if (step.required && !v) return "Esse campo é obrigatório";
    if (step.key === "email" && v && !EMAIL_RE.test(v)) return "Confira o e-mail";
    return null;
}

export default function ListaEsperaForm() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { profile } = useAuth();
    const [values, setValues] = useState<Values>(INITIAL);
    const [index, setIndex] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [done, setDone] = useState(false);

    const total = STEPS.length;
    const isReview = index >= total;
    const step = STEPS[index];
    const progress = Math.round((Math.min(index, total) / total) * 100);

    function setField(key: keyof Values, value: string) {
        setValues((prev) => ({ ...prev, [key]: value }));
        setError(null);
    }

    function next() {
        if (!isReview) {
            const err = validate(step, values[step.key]);
            if (err) {
                setError(err);
                return;
            }
        }
        setError(null);
        setIndex((i) => i + 1);
    }

    function back() {
        setError(null);
        setIndex((i) => Math.max(0, i - 1));
    }

    // Enter avança; na observação só avança com Ctrl/Cmd+Enter (Enter quebra linha).
    function handleKey(e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
        if (e.key !== "Enter") return;
        const isTextarea = e.currentTarget instanceof HTMLTextAreaElement;
        if (isTextarea && !(e.metaKey || e.ctrlKey)) return;
        e.preventDefault();
        next();
    }

    async function enviar() {
        setSubmitting(true);
        const payload: ListaEsperaInsert = {
            nome_aluno: values.nome_aluno.trim(),
            nome_responsavel: values.nome_responsavel.trim() || null,
            telefone: values.telefone.trim() || null,
            email: values.email.trim() || null,
            serie: values.serie,
            turno: values.turno,
            ano_letivo: Number(values.ano_letivo),
            prioridade: values.prioridade,
            observacoes: values.observacoes.trim() || null,
            status: "Ativo",
            contato_status: "Não contatado",
            adicionado_por: profile?.full_name ?? profile?.email ?? null,
        };
        const { error: insertError } = await supabase.from("lista_espera").insert(payload);
        setSubmitting(false);
        if (insertError) {
            toast.error("Não foi possível salvar", { description: insertError.message });
            return;
        }
        queryClient.invalidateQueries({ queryKey: ["lista-espera"] });
        queryClient.invalidateQueries({ queryKey: ["lista-espera-anos"] });
        setDone(true);
    }

    if (done) {
        return (
            <div className="flex min-h-[70vh] flex-col items-center justify-center gap-6 text-center animate-fade-in">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#DCFCE7] text-[#166534]">
                    <Check className="h-8 w-8" />
                </div>
                <div className="space-y-2">
                    <h1 className="text-3xl">Inscrição registrada</h1>
                    <p className="text-[var(--text-muted)]">
                        {values.nome_aluno} entrou na lista de espera de {values.serie}.
                    </p>
                </div>
                <div className="flex gap-3">
                    <Button className="rounded-full" onClick={() => { setValues(INITIAL); setIndex(0); setDone(false); }}>
                        Nova inscrição
                    </Button>
                    <Link to="/matriculas/lista-espera" className={buttonVariants({ variant: "outline", className: "rounded-full" })}>
                        Ver lista
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="mx-auto flex min-h-[78vh] max-w-2xl flex-col">
            <div className="space-y-4">
                <div className="flex items-center gap-3">
                    <LogoIcon />
                    <div>
                        <p className="text-sm font-semibold text-[var(--text-main)]">Cidade Viva Academy</p>
                        <p className="text-xs text-[var(--text-muted)]">Lista de espera · Inscrição</p>
                    </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
                    <div
                        className="h-full rounded-full bg-[var(--primary)] transition-all duration-500"
                        style={{ width: `${progress}%` }}
                    />
                </div>
            </div>

            <div className="flex flex-1 flex-col justify-center py-10">
                {!isReview && (
                    <div key={index} className="animate-fade-in space-y-6">
                        <div className="space-y-2">
                            <p className="text-sm font-medium text-[var(--primary)]">
                                {index + 1} <span className="text-[var(--text-muted)]">de {total}</span>
                            </p>
                            <h1 className="text-3xl leading-tight md:text-4xl">{step.question}</h1>
                            {step.kind !== "choice" && step.hint && (
                                <p className="text-sm text-[var(--text-muted)]">{step.hint}</p>
                            )}
                        </div>

                        {step.kind === "text" && (
                            <Input
                                autoFocus
                                type={step.inputType ?? "text"}
                                value={values[step.key]}
                                onChange={(e) => setField(step.key, e.target.value)}
                                onKeyDown={handleKey}
                                className="h-14 text-lg"
                            />
                        )}

                        {step.kind === "textarea" && (
                            <Textarea
                                autoFocus
                                rows={4}
                                value={values[step.key]}
                                onChange={(e) => setField(step.key, e.target.value)}
                                onKeyDown={handleKey}
                                className="text-lg"
                            />
                        )}

                        {step.kind === "choice" && (
                            <div className="grid max-h-[50vh] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                                {step.options.map((opt) => {
                                    const selected = values[step.key] === opt;
                                    return (
                                        <button
                                            key={opt}
                                            type="button"
                                            onClick={() => {
                                                setField(step.key, opt);
                                                setIndex((i) => i + 1);
                                            }}
                                            className={cn(
                                                "flex items-center justify-between rounded-xl border px-4 py-3 text-left text-base transition-colors",
                                                selected
                                                    ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                                                    : "border-[var(--border)] bg-[var(--bg-card)] hover:border-[var(--primary)] text-[var(--text-main)]",
                                            )}
                                        >
                                            <span>{opt}</span>
                                            {selected && <Check className="h-4 w-4" />}
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {error && <p className="text-sm text-destructive">{error}</p>}
                    </div>
                )}

                {isReview && (
                    <div className="animate-fade-in space-y-6">
                        <h1 className="text-3xl leading-tight md:text-4xl">Confira antes de enviar</h1>
                        <dl className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-card)]">
                            {STEPS.map((s) => (
                                <div key={s.key} className="flex items-start justify-between gap-4 px-4 py-3">
                                    <dt className="text-sm text-[var(--text-muted)]">{s.question}</dt>
                                    <dd className="max-w-[55%] text-right text-sm font-medium text-[var(--text-main)]">
                                        {values[s.key] || "—"}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                )}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
                <Button variant="ghost" className="rounded-full" onClick={back} disabled={index === 0 || submitting}>
                    <ArrowLeft className="h-4 w-4" />
                    Voltar
                </Button>
                {isReview ? (
                    <Button className="rounded-full px-6" onClick={enviar} disabled={submitting}>
                        {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                        Enviar inscrição
                    </Button>
                ) : step.kind !== "choice" ? (
                    <Button className="rounded-full px-6" onClick={next}>
                        {index === total - 1 ? "Revisar" : "Continuar"}
                        <ArrowRight className="h-4 w-4" />
                    </Button>
                ) : (
                    <span className="text-xs text-[var(--text-muted)]">Escolha uma opção</span>
                )}
            </div>
        </div>
    );
}
