import { cleanup, render, screen } from "@testing-library/react";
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

vi.mock("@/hooks/useApiKeys", () => ({
    useApiKeys: () => ({
        keys: [],
        loading: false,
        error: null,
        addKey: vi.fn(),
        removeKey: vi.fn(),
        validateKey: vi.fn(),
        refresh: vi.fn(),
    }),
}));

vi.mock("@/hooks/useProviders", () => ({
    useProviders: () => ({
        providers: [],
        loading: false,
        error: null,
        refresh: vi.fn(),
    }),
}));

import ModelsSettingsPage from "./page";
import { getProvider } from "@/lib/mastra/providers";

// Read from the real registry: pinning an id here would make the case pass for
// the wrong reason the next time a default model changes.
function defaultModelIdFor(providerId: string): string {
    const models = getProvider(providerId)?.models ?? [];
    return (models.find((model) => model.isDefault) ?? models[0]).id;
}

beforeEach(() => {
    saved.row = null;
});

afterEach(cleanup);

describe("models settings page", () => {
    it("picks provider and model with the shared Select, not a native one", () => {
        // M-5: the preferences page had raw <select>s while every other picker
        // in the app is the Radix one, so the trigger, the focus ring and the
        // option list all rendered differently per OS.
        render(<ModelsSettingsPage />);

        expect(document.querySelectorAll("select")).toHaveLength(0);
        expect(screen.getByLabelText("Provider").getAttribute("role")).toBe("combobox");
        expect(screen.getByLabelText("Model").getAttribute("role")).toBe("combobox");
    });

    it("opens clean when the stored model is the one the registry resolves to", () => {
        saved.row = {
            defaultProviderId: "openai",
            defaultModelId: defaultModelIdFor("openai"),
            defaultSystemPrompt: "Answer briefly.",
            theme: "system",
            sendWithEnter: true,
            showTokenCount: false,
        };
        render(<ModelsSettingsPage />);

        expect(screen.queryByText(/Unsaved changes/i)).toBeNull();
        expect(screen.getByRole("button", { name: /Save default model/i })).toBeTruthy();
    });

    it("does not report unsaved changes when the stored model no longer resolves", () => {
        // The card shows the registry default for a model id that is missing or
        // unknown, so the saved side has to derive it the same way. Comparing
        // the raw column against the derived field reported "Unsaved changes" on
        // every mount for such a row, and Save was live without the user
        // touching anything.
        saved.row = {
            defaultProviderId: "openai",
            defaultModelId: "gpt-3.5-turbo-instruct",
            defaultSystemPrompt: null,
            theme: "system",
            sendWithEnter: true,
            showTokenCount: false,
        };
        render(<ModelsSettingsPage />);

        expect(screen.queryByText(/Unsaved changes/i)).toBeNull();
    });
});
