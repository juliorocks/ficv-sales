import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { Database, RefreshCw, Unplug, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { IntegrationCard } from "@/components/integrations/IntegrationCard";
import { SponteConnectDialog } from "@/components/integrations/SponteConnectDialog";
import type { IntegrationSummary } from "@/types/database";

async function fetchIntegrations(): Promise<IntegrationSummary[]> {
    const { data, error } = await supabase.functions.invoke("integrations-list");
    if (error) throw error;
    return data.integrations;
}

export default function Integrations() {
    const queryClient = useQueryClient();
    const { data: integrations, isLoading } = useQuery({
        queryKey: ["integrations"],
        queryFn: fetchIntegrations,
    });

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ["integrations"] });

    const syncMutation = useMutation({
        mutationFn: async () => {
            const { data, error } = await supabase.functions.invoke("sponte-sync", { body: {} });
            if (error || !data?.ok) throw new Error(data?.error ?? error?.message ?? "Falha ao sincronizar");
            return data;
        },
        onSuccess: () => {
            toast.success("Sincronização com o Sponte concluída");
            invalidate();
        },
        onError: (error: Error) => toast.error("Falha ao sincronizar", { description: error.message }),
    });

    const disconnectMutation = useMutation({
        mutationFn: async () => {
            const { data, error } = await supabase.functions.invoke("sponte-connect", {
                body: { action: "disconnect" },
            });
            if (error || !data?.ok) throw new Error(data?.error ?? error?.message);
            return data;
        },
        onSuccess: () => {
            toast.success("Sponte desconectado");
            invalidate();
        },
        onError: (error: Error) => toast.error("Falha ao desconectar", { description: error.message }),
    });

    const sponte = integrations?.find((i) => i.provider === "sponte");

    return (
        <div className="mx-auto max-w-3xl space-y-8">
            <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">Conexões de API</p>
                <h1 className="mt-1 text-2xl">Integrações</h1>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                    Conecte o Connect Academy aos sistemas usados pela Cidade Viva para trazer os dados automaticamente.
                </p>
            </div>

            {isLoading && <Skeleton className="h-40 w-full rounded-[var(--card-radius)]" />}

            {sponte && (
                <IntegrationCard
                    integration={sponte}
                    description="Matrículas e financeiro do CRM acadêmico"
                    icon={<Database className="h-5 w-5 text-[var(--primary)]" />}
                    actions={
                        <>
                            <SponteConnectDialog connected={sponte.status === "connected"} onConnected={invalidate} />
                            {sponte.status === "connected" && (
                                <>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="rounded-full"
                                        onClick={() => syncMutation.mutate()}
                                        disabled={syncMutation.isPending}
                                    >
                                        {syncMutation.isPending ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                            <RefreshCw className="h-3.5 w-3.5" />
                                        )}
                                        Sincronizar agora
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        className="rounded-full text-destructive hover:text-destructive"
                                        onClick={() => disconnectMutation.mutate()}
                                        disabled={disconnectMutation.isPending}
                                    >
                                        <Unplug className="h-3.5 w-3.5" />
                                        Desconectar
                                    </Button>
                                </>
                            )}
                        </>
                    }
                />
            )}
        </div>
    );
}
