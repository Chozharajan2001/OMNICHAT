import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface SettingsCardProps {
    title: string;
    description?: string;
    icon?: LucideIcon;
    children: React.ReactNode;
    className?: string;
}

/**
 * The card every settings section is built from. It is its own component so
 * the section pages do not each repeat the same header markup, and so a card
 * does not spend any of the page's own complexity budget.
 */
export function SettingsCard({
    title,
    description,
    icon: Icon,
    children,
    className,
}: SettingsCardProps) {
    return (
        <section
            className={cn(
                "rounded-[1.75rem] border border-border/70 bg-background/30 p-4 sm:p-6",
                className
            )}
        >
            <div className="mb-5 flex items-center gap-3">
                {Icon ? (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/14 text-primary">
                        <Icon className="h-5 w-5" />
                    </div>
                ) : null}
                <div>
                    <h3 className="text-xl font-semibold">{title}</h3>
                    {description ? (
                        <p className="text-sm text-muted-foreground">{description}</p>
                    ) : null}
                </div>
            </div>
            {children}
        </section>
    );
}
