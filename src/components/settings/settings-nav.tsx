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

/**
 * Whether a section owns the screen being shown. A screen that hangs under
 * a section -- Privacy under General -- keeps its section lit, so the reader
 * can still see where they are.
 */
function sectionIsActive(section: SettingsSection, pathname: string): boolean {
    if (pathname === section.href) return true;
    return (section.children ?? []).some((child) => child.href === pathname);
}

function SettingsNavItem({
    section,
    pathname,
}: {
    section: SettingsSection;
    pathname: string;
}) {
    const Icon = section.icon;
    const isActive = sectionIsActive(section, pathname);
    const children = section.children ?? [];

    return (
        <div>
            <Link
                href={section.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                    // A phone gets a chip: the label alone, in a row that
                    // wraps. The wide screen gets the card with its
                    // description.
                    "flex items-center gap-2 rounded-full border px-3 py-2 transition-colors",
                    "lg:min-w-0 lg:items-start lg:gap-3 lg:rounded-[1.5rem] lg:px-4 lg:py-4",
                    isActive
                        ? "border-primary/30 bg-primary/12 text-foreground"
                        : "border-transparent bg-background/20 text-muted-foreground hover:border-border/70 hover:bg-background/40 hover:text-foreground"
                )}
            >
                <div
                    className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                        "lg:mt-0.5 lg:h-10 lg:w-10 lg:rounded-2xl",
                        isActive ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                    )}
                >
                    <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                    <div className="text-sm font-medium lg:text-base">{section.label}</div>
                    {/* The description is the wide layout's luxury; the chip
                        row has to fit, and the page itself says what the
                        section is for. */}
                    <div className="mt-1 hidden text-xs leading-5 text-muted-foreground lg:block">
                        {section.description}
                    </div>
                </div>
            </Link>
            {/* The sub-screens are reached from the page that owns them --
                General links Privacy, Chats links Projects -- so the phone
                layout does not repeat them here. */}
            {children.length > 0 ? (
                <div className="mt-2 hidden space-y-1 pl-4 lg:block lg:pl-[3.75rem]">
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

    // The chips wrap, so a phone never has to scroll sideways to find a
    // section; the wide screen keeps the vertical list.
    return (
        <nav className="flex flex-wrap gap-2 pb-1 lg:block lg:space-y-2 lg:pb-0">
            {sections.map((section) => (
                <SettingsNavItem key={section.href} section={section} pathname={pathname} />
            ))}
        </nav>
    );
}
