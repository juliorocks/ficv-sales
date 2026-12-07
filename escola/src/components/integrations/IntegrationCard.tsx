import type { ReactNode } from "react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AlertCircle, CheckCircle2, CircleDashed } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { IntegrationSummary } from "@/types/database";

const STATUS_CONFIG = {
    connected: { label: "Conectado", variant: "success" as const, icon: CheckCircle2 },
    error: { label: "Erro", variant: "destructive" as const, icon: AlertCircle },
    disconnected: { label: "Não conectado", variant: "secondary" as const, icon: CircleDashed },
};

interface IntegrationCardProps {
    integration: IntegrationSummary;
    icon: ReactNode;
    description: string;
    actions: ReactNode;
}

export function IntegrationCard({ integration, icon, description, actions }: IntegrationCardProps) {
    const status = STATUS_CONFIG[integration.status];
    const StatusIcon = status.icon;

    return (
        <Card className="animate-fade-in">
            <CardHeader className="flex-row items-start justify-between space-y-0 pb-4">
                <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-card-hover)]">
                        {icon}
                    </div>
                    <div>
                        <p className="font-display text-base font-semibold text-[var(--text-main)]">
                            {integration.display_name}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">{description}</p>
                    </div>
                </div>
                <Badge variant={status.variant} className="gap-1">
                    <StatusIcon className="h-3 w-3" />
                    {status.label}
                </Badge>
            </CardHeader>
            <CardContent className="space-y-4">
                {integration.status === "error" && integration.last_error && (
                    <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-destructive">
                        {integration.last_error}
                    </p>
                )}

                {integration.last_sync_at && (
                    <p className="text-xs text-[var(--text-muted)]">
                        Última sincronização{" "}
                        {formatDistanceToNow(new Date(integration.last_sync_at), { addSuffix: true, locale: ptBR })}
                        {integration.last_sync_status === "error" && (
                            <span className="ml-1 font-medium text-destructive">(falhou)</span>
                        )}
                    </p>
                )}

                <div className="flex flex-wrap items-center gap-2">{actions}</div>
            </CardContent>
        </Card>
    );
}
