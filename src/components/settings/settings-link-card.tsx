import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";

interface SettingsLinkCardProps {
    href: string;
    title: string;
    description: string;
    icon: LucideIcon;
}

/**
 * A card that leads to another settings page. The sections of the settings
 * taxonomy are grouped, so a page that belongs to one section but has its own
 * screen is reached through a card like this.
 */
export function SettingsLinkCard({ href, title, description, icon: Icon }: SettingsLinkCardProps) {
    return (
        <Link
            href={href}
            className="group flex items-center justify-between gap-4 rounded-[1.25rem] border border-border/70 bg-background/30 px-4 py-4 transition-colors hover:border-primary/30 hover:bg-primary/8"
        >
            <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/14 text-primary">
                    <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                    <div className="font-medium">{title}</div>
                    <div className="text-sm text-muted-foreground">{description}</div>
                </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        </Link>
    );
}
