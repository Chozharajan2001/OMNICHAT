"use client";

import { useEffect, useRef } from "react";

export interface Shortcut {
    /** The key, compared without case. */
    key: string;
    /** Ctrl on Windows and Linux, Cmd on macOS. */
    mod?: boolean;
    shift?: boolean;
    alt?: boolean;
    /**
     * Whether the shortcut still fires while a text field has focus. Off by
     * default: a single letter must never be stolen from a half-typed answer.
     */
    allowInInput?: boolean;
    run: (event: KeyboardEvent) => void;
}

function isTextEntry(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable) return true;
    return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
}

function matches(shortcut: Shortcut, event: KeyboardEvent): boolean {
    if (shortcut.key.toLowerCase() !== event.key.toLowerCase()) return false;
    const mod = event.metaKey || event.ctrlKey;
    if (Boolean(shortcut.mod) !== mod) return false;
    if (Boolean(shortcut.shift) !== event.shiftKey) return false;
    if (Boolean(shortcut.alt) !== event.altKey) return false;
    return true;
}

/**
 * The global keyboard layer. Every shortcut is matched against one keydown
 * listener, and the listener is attached once no matter how often the
 * shortcut list changes: the handlers live in a ref, so a component that
 * builds its list on every render does not re-bind the listener with it.
 */
export function useKeyboardShortcuts(shortcuts: Shortcut[]): void {
    const handlers = useRef(shortcuts);

    useEffect(() => {
        handlers.current = shortcuts;
    }, [shortcuts]);

    useEffect(() => {
        function onKeyDown(event: KeyboardEvent) {
            for (const shortcut of handlers.current) {
                if (!matches(shortcut, event)) continue;
                if (!shortcut.allowInInput && isTextEntry(event.target)) continue;
                event.preventDefault();
                shortcut.run(event);
                return;
            }
        }

        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, []);
}
