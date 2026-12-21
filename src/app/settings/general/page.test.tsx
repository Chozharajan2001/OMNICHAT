import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A brand-new account gets { preferences: null } from GET /api/preferences.
// That used to be treated as a failure, which hid the whole form - and the
// form was the only way to create the row, so the settings screen was a dead
// end for every fresh install until a row existed by some other route.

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

import GeneralSettingsPage from "./page";
import { usePersonalizationStore } from "@/stores/personalization-store";

beforeEach(() => {
    saved.row = null;
    saved.update.mockReset();
    saved.update.mockResolvedValue(undefined);
});

afterEach(() => {
    cleanup();
    usePersonalizationStore.setState({ language: "en-US" });
});

describe("general settings page", () => {
    it("renders the defaults instead of an error when no row was ever saved", () => {
        render(<GeneralSettingsPage />);

        expect(screen.queryByText(/Preferences unavailable/i)).toBeNull();
        expect(screen.getByText(/Workspace defaults/i)).toBeTruthy();
    });

    it("says document language and stores the assistive-tech choice, not a translation", () => {
        render(<GeneralSettingsPage />);

        expect(screen.getByText("Document language")).toBeTruthy();
        expect(screen.getByText(/Interface text stays English/)).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: /Tamil \(India\)/ }));
        expect(usePersonalizationStore.getState().language).toBe("ta-IN");
    });

    it("saves only the two chat defaults it owns", async () => {
        render(<GeneralSettingsPage />);

        fireEvent.click(screen.getByRole("switch", { name: /Show token count/ }));

        const save = screen.getByRole("button", { name: /Save changes/i });
        expect((save as HTMLButtonElement).disabled).toBe(false);

        fireEvent.click(save);

        expect(saved.update).toHaveBeenCalledWith({
            sendWithEnter: true,
            showTokenCount: true,
        });
    });

    it("links to the privacy screen that belongs to this section", () => {
        render(<GeneralSettingsPage />);

        const link = screen.getByRole("link", { name: /Privacy disclosure/i });
        expect(link.getAttribute("href")).toBe("/settings/privacy");
    });
});
