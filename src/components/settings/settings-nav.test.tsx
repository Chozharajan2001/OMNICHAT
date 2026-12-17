import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
    usePathname: () => "/settings/models",
}));

import { SettingsNav } from "./settings-nav";
import { settingsSections } from "./settings-sections";

describe("settings navigation", () => {
    afterEach(cleanup);

    it("lists the sections of the taxonomy in order, with their sub-screens under them", () => {
        render(<SettingsNav sections={settingsSections} />);

        const hrefs = screen
            .getAllByRole("link")
            .map((link) => link.getAttribute("href"));

        expect(hrefs).toEqual([
            "/settings/general",
            "/settings/privacy",
            "/settings/interface",
            "/settings/models",
            "/settings/chats",
            "/settings/projects",
            "/settings/personalization",
            "/settings/account",
            "/settings/about",
        ]);
    });

    it("marks exactly the section the user is on", () => {
        render(<SettingsNav sections={settingsSections} />);

        const current = screen
            .getAllByRole("link")
            .filter((link) => link.getAttribute("aria-current") === "page");

        expect(current).toHaveLength(1);
        expect(current[0].getAttribute("href")).toBe("/settings/models");
    });

    it("names every section of the taxonomy", () => {
        render(<SettingsNav sections={settingsSections} />);

        expect(settingsSections.map((section) => section.label)).toEqual([
            "General",
            "Interface",
            "Models",
            "Chats",
            "Personalization",
            "Account",
            "About",
        ]);
    });
});
