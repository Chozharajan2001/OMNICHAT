"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
    EyeOff,
    FolderKanban,
    KeyRound,
    MonitorCog,
    Moon,
    Paintbrush,
    PanelLeft,
    RotateCcw,
    Search,
    ShieldCheck,
    Sparkles,
    SquarePen,
    Sun,
    UserRound,
    Wand2,
    type LucideIcon,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useChatStore } from "@/stores/chat-store";
import { usePersonalizationStore } from "@/stores/personalization-store";
import { getChatActions } from "@/lib/chat-actions";
import { cn } from "@/lib/utils";

export interface Command {
    id: string;
    label: string;
    /** The heading the command is listed under. */
    group: string;
    icon: LucideIcon;
    /** Extra words the search matches, so "new" finds "New chat". */
    keywords?: string;
    /** The shortcut shown on the right of the row. */
    shortcut?: string;
    run: () => void;
}

// The screens that are not part of the workspace. The palette is a workspace
// tool, so it stays out of the way on the way to signing in.
const AUTH_ROUTES = new Set(["/login", "/register", "/verify-email"]);

const SETTINGS_TARGETS: { id: string; label: string; group: string; href: string; icon: LucideIcon }[] = [
    { id: "settings-general", label: "General settings", group: "Settings", href: "/settings/general", icon: Wand2 },
    { id: "settings-interface", label: "Interface settings", group: "Settings", href: "/settings/interface", icon: Paintbrush },
    { id: "settings-models", label: "Models and providers", group: "Settings", href: "/settings/models", icon: KeyRound },
    { id: "settings-chats", label: "Chat settings", group: "Settings", href: "/settings/chats", icon: Sparkles },
    { id: "settings-personalization", label: "Personalization settings", group: "Settings", href: "/settings/personalization", icon: UserRound },
    { id: "settings-account", label: "Account settings", group: "Settings", href: "/settings/account", icon: UserRound },
    { id: "settings-projects", label: "Projects", group: "Settings", href: "/settings/projects", icon: FolderKanban },
    { id: "settings-privacy", label: "Privacy and data", group: "Settings", href: "/settings/privacy", icon: ShieldCheck },
];

function filterCommands(commands: Command[], query: string): Command[] {
    const needle = query.trim().toLowerCase();
    if (!needle) return commands;
    return commands.filter((command) =>
        `${command.label} ${command.group} ${command.keywords ?? ""}`
            .toLowerCase()
            .includes(needle)
    );
}

/**
 * The theme is applied in this browser first and pushed to the account
 * afterwards: a palette that only changed the server copy would repaint the
 * app on the next reload, which reads as a broken shortcut.
 */
async function applyTheme(theme: "light" | "dark" | "system"): Promise<void> {
    window.localStorage.setItem("omnichat-theme", theme);
    const resolved =
        theme === "system"
            ? window.matchMedia("(prefers-color-scheme: dark)").matches
                ? "dark"
                : "light"
            : theme;
    document.documentElement.dataset.theme = resolved;

    try {
        await fetch("/api/preferences", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ theme }),
        });
    } catch {
        // The browser already has the new theme; the account copy is best effort.
    }
}

/**
 * The search field lives in the sidebar, and a closed sidebar marks it inert,
 * so it cannot be focused until the sidebar is open again.
 */
function focusConversationSearch(): void {
    const store = useChatStore.getState();
    if (!store.isSidebarOpen) store.setSidebarOpen(true);

    window.setTimeout(() => {
        const input = document.getElementById("conversation-search");
        if (input instanceof HTMLInputElement) input.focus();
    }, 0);
}

function useCommands(): Command[] {
    const router = useRouter();
    const { clearMessages, toggleSidebar, isSidebarOpen } = useChatStore();
    const { privateChatMode, setPrivateChatMode } = usePersonalizationStore();

    return useMemo(() => {
        const settings: Command[] = SETTINGS_TARGETS.map((target) => ({
            id: target.id,
            label: target.label,
            group: target.group,
            icon: target.icon,
            keywords: "settings preferences",
            run: () => router.push(target.href),
        }));

        return [
            {
                id: "new-chat",
                label: "New chat",
                group: "Chat",
                icon: SquarePen,
                keywords: "conversation start fresh",
                run: () => {
                    clearMessages();
                    router.push("/chat");
                },
            },
            {
                id: "search-chats",
                label: "Search chats",
                group: "Chat",
                icon: Search,
                shortcut: "/",
                keywords: "find conversation history",
                run: focusConversationSearch,
            },
            {
                id: "regenerate",
                label: "Regenerate the last answer",
                group: "Chat",
                icon: RotateCcw,
                keywords: "ask again retry",
                run: () => getChatActions().regenerate?.(),
            },
            {
                id: "toggle-private",
                label: privateChatMode ? "Leave private mode" : "Enter private mode",
                group: "Chat",
                icon: EyeOff,
                keywords: "temporary not saved",
                run: () => setPrivateChatMode(!privateChatMode),
            },
            {
                id: "toggle-sidebar",
                label: isSidebarOpen ? "Hide the sidebar" : "Show the sidebar",
                group: "Chat",
                icon: PanelLeft,
                keywords: "navigation collapse expand",
                run: toggleSidebar,
            },
            {
                id: "theme-system",
                label: "Theme: follow the system",
                group: "Appearance",
                icon: MonitorCog,
                keywords: "appearance light dark",
                run: () => void applyTheme("system"),
            },
            {
                id: "theme-light",
                label: "Theme: light",
                group: "Appearance",
                icon: Sun,
                keywords: "appearance",
                run: () => void applyTheme("light"),
            },
            {
                id: "theme-dark",
                label: "Theme: dark",
                group: "Appearance",
                icon: Moon,
                keywords: "appearance",
                run: () => void applyTheme("dark"),
            },
            ...settings,
        ];
    }, [router, clearMessages, toggleSidebar, isSidebarOpen, privateChatMode, setPrivateChatMode]);
}

function CommandResults({
    commands,
    activeIndex,
    onHover,
    onRun,
}: {
    commands: Command[];
    activeIndex: number;
    onHover: (index: number) => void;
    onRun: (command: Command) => void;
}) {
    if (commands.length === 0) {
        return (
            <div className="rounded-2xl border border-dashed border-border/70 bg-background/20 p-4 text-sm text-muted-foreground">
                No command matches that search.
            </div>
        );
    }

    return (
        <ul className="max-h-[55vh] space-y-1 overflow-y-auto">
            {commands.map((command, index) => {
                const Icon = command.icon;
                const isActive = index === activeIndex;
                return (
                    <li key={command.id}>
                        <button
                            type="button"
                            onMouseEnter={() => onHover(index)}
                            onClick={() => onRun(command)}
                            className={cn(
                                "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                                isActive
                                    ? "bg-primary/12 text-foreground"
                                    : "text-muted-foreground hover:bg-background/40 hover:text-foreground"
                            )}
                        >
                            <Icon className="h-4 w-4 shrink-0" />
                            <span className="min-w-0 flex-1 truncate">{command.label}</span>
                            <span className="shrink-0 text-xs uppercase tracking-wide text-muted-foreground">
                                {command.group}
                            </span>
                            {command.shortcut ? (
                                <kbd className="shrink-0 rounded-md border border-border/70 bg-background/40 px-1.5 py-0.5 text-xs">
                                    {command.shortcut}
                                </kbd>
                            ) : null}
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}

/**
 * The command palette: one keyboard surface for the actions that used to need
 * a click and a scroll. It opens with Ctrl+K (Cmd+K on macOS) and every
 * command it lists is reachable with the arrow keys and Enter alone.
 */
export function CommandPalette() {
    const pathname = usePathname();
    const commands = useCommands();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [activeIndex, setActiveIndex] = useState(0);

    useKeyboardShortcuts([
        {
            key: "k",
            mod: true,
            // The palette has to open even while a message is being typed:
            // that is exactly when someone reaches for a command.
            allowInInput: true,
            run: () => setOpen((value) => !value),
        },
        {
            key: "/",
            run: focusConversationSearch,
        },
    ]);

    const filtered = useMemo(() => filterCommands(commands, query), [commands, query]);

    if (AUTH_ROUTES.has(pathname)) return null;

    const close = () => {
        setOpen(false);
        setQuery("");
    };

    const runCommand = (command: Command) => {
        close();
        command.run();
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        const count = Math.max(filtered.length, 1);
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex((index) => (index + 1) % count);
            return;
        }
        if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((index) => (index - 1 + count) % count);
            return;
        }
        if (event.key === "Enter") {
            event.preventDefault();
            const command = filtered[activeIndex];
            if (command) runCommand(command);
        }
    };

    return (
        <Modal
            open={open}
            title="Command palette"
            onClose={close}
            showCloseButton
            className="max-w-lg"
        >
            <div className="space-y-3">
                <input
                    type="text"
                    value={query}
                    onChange={(event) => {
                        // The selection follows the query: the highlighted row
                        // is always the first match, never a leftover from the
                        // previous search.
                        setQuery(event.target.value);
                        setActiveIndex(0);
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder="Search commands"
                    aria-label="Search commands"
                    // The dialog's own focus trap leaves the focus alone when
                    // it already lands inside the panel, so the field is the
                    // first thing the user can type into.
                    autoFocus
                    className="h-11 w-full rounded-xl border border-input bg-background/60 px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <CommandResults
                    commands={filtered}
                    activeIndex={activeIndex}
                    onHover={setActiveIndex}
                    onRun={runCommand}
                />
                <p className="text-xs text-muted-foreground">
                    Arrow keys to move, Enter to run, Escape to close.
                </p>
            </div>
        </Modal>
    );
}
