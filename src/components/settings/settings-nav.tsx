"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SettingsSubLink {
    href: string;
    label: string;
}

export interface SettingsSection {
    href: string;
    label: string;
    description: string;
    icon: LucideIcon;
    /** Screens that belong to a section without being one themselves. */
    children?: SettingsSubLink[];
}

function SettingsNavItem({
    section,
    pathname,
}: {
    section: SettingsSection;
    pathname: string;
}) {
    const Icon = section.icon;
    const isActive = pathname === section.href;
    const children = section.children ?? [];

    return (
        <div>
            <Link
                href={section.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                    "flex min-w-[220px] items-start gap-3 rounded-[1.5rem] border px-4 py-4 transition-colors lg:min-w-0",
                    isActive
                        ? "border-primary/30 bg-primary/12 text-foreground"
                        : "border-transparent bg-background/20 text-muted-foreground hover:border-border/70 hover:bg-background/40 hover:text-foreground"
                )}
            >
                <div
                    className={cn(
                        "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl",
                        isActive ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                    )}
                >
                    <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                    <div className="font-medium">{section.label}</div>
                    <div className="mt-1 text-xs leading-5 text-muted-foreground">
                        {section.description}
                    </div>
                </div>
            </Link>
            {children.length > 0 ? (
                <div className="mt-2 space-y-1 pl-4 lg:pl-[3.75rem]">
                    {children.map((child) => (
                        <Link
                            key={child.href}
                            href={child.href}
                            aria-current={pathname === child.href ? "page" : undefined}
                            className={cn(
                                "block rounded-full px-3 py-2 text-sm transition-colors",
                                pathname === child.href
                                    ? "bg-primary/12 font-medium text-foreground"
                                    : "text-muted-foreground hover:bg-background/40 hover:text-foreground"
                            )}
                        >
                            {child.label}
                        </Link>
                    ))}
                </div>
            ) : null}
        </div>
    );
}

/**
 * The settings navigation. It is a component of its own because the layout
 * around it spends its complexity budget on the page shell, and a section
 * with sub-screens adds branches that do not belong there.
 */
export function SettingsNav({ sections }: { sections: SettingsSection[] }) {
    const pathname = usePathname();

    return (
        <nav className="flex gap-3 overflow-x-auto pb-2 lg:block lg:space-y-2 lg:overflow-visible lg:pb-0">
            {sections.map((section) => (
                <SettingsNavItem key={section.href} section={section} pathname={pathname} />
            ))}
        </nav>
    );
}
