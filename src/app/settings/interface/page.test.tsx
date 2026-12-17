import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const saved = vi.hoisted(() => ({ row: null as unknown, update: vi.fn() }));

vi.mock("@/hooks/usePreferences", () => ({
    usePreferences: () => ({
        preferences: saved.row,
        loading: false,
        error: null,
        updatePreferences: saved.update,
        refresh: vi.fn(),
    }),
}));

import InterfaceSettingsPage from "./page";

// jsdom gives no usable localStorage here and the theme control writes to it
// on mount; back it with a map.
const memoryStore = new Map<string, string>();
Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
        getItem: (key: string) => memoryStore.get(key) ?? null,
        setItem: (key: string, value: string) => {
            memoryStore.set(key, value);
        },
        removeItem: (key: string) => {
            memoryStore.delete(key);
        },
        clear: () => memoryStore.clear(),
        key: (index: number) => [...memoryStore.keys()][index] ?? null,
        get length() {
            return memoryStore.size;
        },
    },
});

// jsdom has no matchMedia; the theme control subscribes to "system" on mount.
window.matchMedia = () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
}) as unknown as MediaQueryList;

beforeEach(() => {
    saved.row = {
        defaultProviderId: "openai",
        defaultModelId: "gpt-4o",
        defaultSystemPrompt: "You are a helpful assistant.",
        theme: "system",
        sendWithEnter: true,
        showTokenCount: false,
    };
    saved.update.mockReset();
    saved.update.mockResolvedValue(undefined);
    memoryStore.clear();
});

afterEach(cleanup);

describe("interface settings page", () => {
    it("applies the theme the moment it is picked", () => {
        render(<InterfaceSettingsPage />);

        fireEvent.click(screen.getByRole("button", { name: "dark" }));

        expect(document.documentElement.dataset.theme).toBe("dark");
        expect(memoryStore.get("omnichat-theme")).toBe("dark");
    });

    it("saves the theme to the account only when it changed", () => {
        render(<InterfaceSettingsPage />);

        const save = screen.getByRole("button", { name: /Save changes/i });
        expect((save as HTMLButtonElement).disabled).toBe(true);

        fireEvent.click(screen.getByRole("button", { name: "light" }));
        expect((save as HTMLButtonElement).disabled).toBe(false);

        fireEvent.click(save);
        expect(saved.update).toHaveBeenCalledWith({ theme: "light" });
    });

    it("keeps the density and sidebar choices in this browser, with no save", () => {
        render(<InterfaceSettingsPage />);

        fireEvent.click(screen.getByRole("button", { name: "compact" }));

        expect((screen.getByRole("button", { name: /Save changes/i }) as HTMLButtonElement).disabled).toBe(
            true
        );
    });
});
