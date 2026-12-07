import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TeamDialog } from "@/components/teams/TeamDialog";
import { TeamIcon } from "@/components/teams/TeamIcon";
import { Trash2 } from "lucide-react";
import type { Team } from "@/types/database";

export default function Teams() {
    const queryClient = useQueryClient();

    const { data: teams, isLoading } = useQuery({
        queryKey: ["teams"],
        queryFn: async () => {
            const { data, error } = await supabase.from("teams").select("*").order("name");
            if (error) throw error;
            return data as Team[];
        },
    });

    const { data: memberCounts } = useQuery({
        queryKey: ["profiles-team-counts"],
        queryFn: async () => {
            const { data, error } = await supabase.from("profiles").select("team_id");
            if (error) throw error;
            const counts = new Map<string, number>();
            for (const row of data) {
                if (!row.team_id) continue;
                counts.set(row.team_id, (counts.get(row.team_id) ?? 0) + 1);
            }
            return counts;
        },
    });

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ["teams"] });

    async function handleDelete(team: Team) {
        if (!confirm(`Excluir a equipe "${team.name}"? Os usuários dela ficam sem equipe.`)) return;
        const { error } = await supabase.from("teams").delete().eq("id", team.id);
        if (error) {
            toast.error("Não foi possível excluir", { description: error.message });
            return;
        }
        toast.success("Equipe excluída");
        invalidate();
    }

    return (
        <div className="mx-auto max-w-4xl space-y-6">
            <div className="flex items-start justify-between">
                <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">Gestão</p>
                    <h1 className="mt-1 text-2xl">Equipes</h1>
                    <p className="mt-1 text-sm text-[var(--text-muted)]">
                        Como os usuários são agrupados dentro do Connect Academy.
                    </p>
                </div>
                <TeamDialog onSaved={invalidate} />
            </div>

            {isLoading && <Skeleton className="h-40 w-full rounded-[var(--card-radius)]" />}

            <div className="grid gap-4 sm:grid-cols-2">
                {teams?.map((team) => (
                    <Card key={team.id} className="animate-fade-in">
                        <CardContent className="flex items-start justify-between gap-3 p-5">
                            <div className="flex items-start gap-3">
                                <div
                                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                                    style={{ backgroundColor: `${team.color}1A`, color: team.color }}
                                >
                                    <TeamIcon name={team.icon} className="h-5 w-5" />
                                </div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <p className="font-display font-semibold text-[var(--text-main)]">{team.name}</p>
                                        {!team.active && <Badge variant="outline">Inativa</Badge>}
                                    </div>
                                    {team.description && (
                                        <p className="mt-0.5 text-sm text-[var(--text-muted)]">{team.description}</p>
                                    )}
                                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                                        {memberCounts?.get(team.id) ?? 0} usuário(s)
                                    </p>
                                </div>
                            </div>
                            <div className="flex shrink-0 gap-1">
                                <TeamDialog team={team} onSaved={invalidate} />
                                <Button size="icon" variant="ghost" title="Excluir" onClick={() => handleDelete(team)}>
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>
        </div>
    );
}
