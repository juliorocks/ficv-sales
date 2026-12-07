import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { PERIOD_PRESETS, type PeriodPreset } from "@/lib/date-ranges";

interface PeriodPickerProps {
    preset: PeriodPreset;
    onPresetChange: (p: PeriodPreset) => void;
    customStart: string;
    customEnd: string;
    onCustomChange: (start: string, end: string) => void;
}

export function PeriodPicker({ preset, onPresetChange, customStart, customEnd, onCustomChange }: PeriodPickerProps) {
    return (
        <div className="flex flex-wrap items-center gap-2">
            <Select value={preset} onValueChange={(v) => onPresetChange(v as PeriodPreset)}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                    {PERIOD_PRESETS.map((p) => (
                        <SelectItem key={p} value={p}>{p}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
            {preset === "Personalizado" && (
                <>
                    <Input
                        type="date"
                        value={customStart}
                        onChange={(e) => onCustomChange(e.target.value, customEnd)}
                        className="h-10 w-40"
                    />
                    <span className="text-sm text-[var(--text-muted)]">até</span>
                    <Input
                        type="date"
                        value={customEnd}
                        onChange={(e) => onCustomChange(customStart, e.target.value)}
                        className="h-10 w-40"
                    />
                </>
            )}
        </div>
    );
}
