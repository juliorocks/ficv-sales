import { TEAM_ICONS, DEFAULT_TEAM_ICON } from "@/lib/team-icons";
import { cn } from "@/lib/utils";

export function TeamIcon({ name, className }: { name: string; className?: string }) {
    const Icon = TEAM_ICONS[name] ?? TEAM_ICONS[DEFAULT_TEAM_ICON];
    return <Icon className={cn("h-5 w-5", className)} />;
}
