import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface SettingsToggleProps {
    label: string;
    description: string;
    checked: boolean;
    onChange: (next: boolean) => void;
    icon?: LucideIcon;
}

/**
 * One on/off setting. It is a switch, so the state is exposed to assistive
 * technology rather than being implied by the knob's position.
 */
export function SettingsToggle({
    label,
    description,
    checked,
    onChange,
    icon: Icon,
}: SettingsToggleProps) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            onClick={() => onChange(!checked)}
            className="flex w-full items-center justify-between gap-4 rounded-[1.25rem] border border-border/70 bg-background/30 px-4 py-4 text-left transition-colors hover:border-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
            <div className="flex min-w-0 items-center gap-3">
                {Icon ? <Icon className="h-4 w-4 shrink-0 text-primary" /> : null}
                <div className="min-w-0">
                    <div className="font-medium">{label}</div>
                    <div className="text-sm text-muted-foreground">{description}</div>
                </div>
            </div>
            <div
                className={cn(
                    "h-6 w-11 shrink-0 rounded-full p-1",
                    checked ? "bg-primary" : "bg-muted"
                )}
            >
                <div
                    className={cn(
                        "h-4 w-4 rounded-full bg-white transition-transform",
                        checked ? "translate-x-5" : "translate-x-0"
                    )}
                />
            </div>
        </button>
    );
}
