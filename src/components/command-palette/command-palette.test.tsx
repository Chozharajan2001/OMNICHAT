import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
    usePathname: () => "/chat",
    useRouter: () => router,
}));

import { CommandPalette } from "./command-palette";

function openPalette() {
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    return screen.getByLabelText("Search commands");
}

beforeEach(() => {
    router.push.mockReset();
    document.documentElement.dataset.theme = "dark";
});

afterEach(() => {
    cleanup();
    document.body.innerHTML = "";
});

describe("command palette", () => {
    it("opens with Ctrl+K and lists the commands", () => {
        render(<CommandPalette />);

        expect(screen.queryByLabelText("Search commands")).toBeNull();

        const input = openPalette();

        expect(input).toBeTruthy();
        expect(screen.getByText("New chat")).toBeTruthy();
        expect(screen.getByText("Regenerate the last answer")).toBeTruthy();
    });

    it("runs the matching command with Enter", () => {
        render(<CommandPalette />);
        const input = openPalette();

        fireEvent.change(input, { target: { value: "general settings" } });
        fireEvent.keyDown(input, { key: "Enter" });

        expect(router.push).toHaveBeenCalledWith("/settings/general");
    });

    it("narrows the list as the query is typed", () => {
        render(<CommandPalette />);
        const input = openPalette();

        fireEvent.change(input, { target: { value: "regenerate" } });

        expect(screen.getByText("Regenerate the last answer")).toBeTruthy();
        expect(screen.queryByText("New chat")).toBeNull();
    });

    it("applies a theme command in this browser straight away", () => {
        render(<CommandPalette />);
        const input = openPalette();

        fireEvent.change(input, { target: { value: "theme: dark" } });
        fireEvent.keyDown(input, { key: "Enter" });

        expect(document.documentElement.dataset.theme).toBe("dark");
    });

    it("focuses the chat search with the / shortcut", async () => {
        const field = document.createElement("input");
        field.id = "conversation-search";
        document.body.appendChild(field);

        render(<CommandPalette />);

        fireEvent.keyDown(window, { key: "/" });

        await waitFor(() => expect(document.activeElement).toBe(field));
    });
});
