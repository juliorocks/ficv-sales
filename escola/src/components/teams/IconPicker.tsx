import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { TEAM_ICON_NAMES } from "@/lib/team-icons";
import { TeamIcon } from "@/components/teams/TeamIcon";
import { cn } from "@/lib/utils";

interface IconPickerProps {
    value: string;
    onChange: (name: string) => void;
    color: string;
}

export function IconPicker({ value, onChange, color }: IconPickerProps) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        function handleClickOutside(e: MouseEvent) {
            if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    return (
        <div ref={rootRef} className="relative">
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="flex h-10 w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-sm"
            >
                <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                    style={{ backgroundColor: `${color}1A`, color }}
                >
                    <TeamIcon name={value} className="h-4 w-4" />
                </span>
                <span className="flex-1 text-left text-[var(--text-muted)]">{value}</span>
                <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
            </button>

            {open && (
                <div className="absolute z-50 mt-1 grid w-full grid-cols-6 gap-1 rounded-md border border-border bg-popover p-2 shadow-md">
                    {TEAM_ICON_NAMES.map((name) => (
                        <button
                            key={name}
                            type="button"
                            title={name}
                            onClick={() => {
                                onChange(name);
                                setOpen(false);
                            }}
                            className={cn(
                                "flex h-9 w-9 items-center justify-center rounded-md hover:bg-[var(--bg-card-hover)]",
                                name === value && "ring-2 ring-[var(--primary)]",
                            )}
                        >
                            <TeamIcon name={name} className="h-4 w-4" />
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
