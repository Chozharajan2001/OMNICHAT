import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import PrivacySettingsPage from "./page";

// The disclosure is the product here: it states where the keys and the
// transcript live and what the provider receives. A copy change that drops
// one of those claims is a regression, so the claims are pinned.
describe("privacy settings page", () => {
    it("names what is stored, what leaves, and what is not done", () => {
        render(<PrivacySettingsPage />);

        expect(screen.getByText(/What stays here, and what leaves/)).toBeTruthy();
        expect(screen.getByText(/Encrypted at rest with AES-256-GCM/)).toBeTruthy();
        expect(screen.getByText(/No analytics, no third-party trackers/)).toBeTruthy();
        expect(screen.getByText(/Private chat mode/)).toBeTruthy();
        expect(screen.getByText(/Delete all conversations/)).toBeTruthy();
    });
});
