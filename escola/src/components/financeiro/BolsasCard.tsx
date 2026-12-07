import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { SimpleRankingChart } from "@/components/charts/SimpleRankingChart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const ANOS = [2026, 2027] as const;

/** Bolsas mais concedidas no ano. Clicar numa faixa lista os alunos que têm aquela bolsa. */
export function BolsasCard({ anoInicial = 2026, onFechar }: { anoInicial?: number; onFechar?: () => void }) {
    const [ano, setAno] = useState<number>(anoInicial);
    const [bolsa, setBolsa] = useState<string | null>(null);

    const { data: ranking, isLoading } = useQuery({
        queryKey: ["bolsas-mensalidade", ano],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_bolsas_mensalidade", { p_ano: ano });
            if (error) throw error;
            return data;
        },
    });

    const { data: alunos, isLoading: carregandoAlunos } = useQuery({
        queryKey: ["alunos-com-bolsa", ano, bolsa],
        enabled: bolsa != null,
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_alunos_com_bolsa", { p_ano: ano, p_bolsa: bolsa! });
            if (error) throw error;
            return data;
        },
    });

    const linhas = (ranking ?? []).map((r) => ({ label: r.bolsa ?? "—", total: r.alunos }));
    const totalComBolsa = linhas.reduce((s, r) => s + r.total, 0);

    return (
        <Card>
            <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
                <div>
                    <CardTitle className="text-base">Bolsas mais concedidas</CardTitle>
                    <CardDescription>
                        {totalComBolsa} alunos com bolsa em {ano}. Clique numa faixa para ver quem tem.
                    </CardDescription>
                </div>
                <div className="inline-flex shrink-0 rounded-full border border-[var(--border)] p-1">
                    {ANOS.map((a) => (
                        <button
                            key={a}
                            type="button"
                            onClick={() => {
                                setAno(a);
                                setBolsa(null);
                            }}
                            className={`rounded-full px-3 py-1 text-xs ${ano === a ? "bg-[var(--primary)] text-white" : ""}`}
                        >
                            {a}
                        </button>
                    ))}
                </div>
                {onFechar && (
                    <Button variant="ghost" size="icon" aria-label="Fechar bolsas" onClick={onFechar}>
                        <X className="h-4 w-4" />
                    </Button>
                )}
            </CardHeader>
            <CardContent className="space-y-4">
                {isLoading ? (
                    <Skeleton className="h-48 w-full" />
                ) : (
                    <SimpleRankingChart data={linhas} limit={10} onSelect={(label) => setBolsa(label)} />
                )}

                {bolsa && (
                    <div className="rounded-lg border border-[var(--border)] p-3">
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold">
                                {bolsa} <span className="font-normal text-[var(--text-muted)]">· {alunos?.length ?? 0} aluno(s) em {ano}</span>
                            </p>
                            <Button variant="ghost" size="icon" aria-label="Fechar lista" onClick={() => setBolsa(null)}>
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                        {carregandoAlunos ? (
                            <Skeleton className="h-24 w-full" />
                        ) : (
                            <div className="max-h-72 overflow-y-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Aluno</TableHead>
                                            <TableHead className="text-right">Parcelas</TableHead>
                                            <TableHead className="text-right">Mensalidade média</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {(alunos ?? []).map((a) => (
                                            <TableRow key={a.aluno_id}>
                                                <TableCell>{a.aluno ?? `Aluno ${a.aluno_id}`}</TableCell>
                                                <TableCell className="text-right">{a.parcelas}</TableCell>
                                                <TableCell className="text-right">{a.mensalidade_media != null ? BRL.format(Number(a.mensalidade_media)) : "—"}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
