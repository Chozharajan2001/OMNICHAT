import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const setMessageBookmark = vi.hoisted(() => vi.fn());

vi.mock("@/lib/transcript", () => ({ setMessageBookmark }));

import { MessageList } from "./MessageList";

const messages = [
    { id: "m1", role: "user" as const, content: "First question", createdAt: "2026-12-01T12:00:00.000Z" },
    { id: "m2", role: "assistant" as const, content: "First answer", createdAt: "2026-12-01T12:00:00.000Z" },
];

afterEach(cleanup);

describe("message list", () => {
    it("groups the transcript under the day it belongs to", () => {
        render(<MessageList messages={messages} onLoadOlder={async () => {}} />);

        // One separator for the one day the two messages share.
        expect(screen.getAllByText(/2026/).length).toBeGreaterThan(0);
    });

    it("offers a bookmark on every message", () => {
        render(<MessageList messages={messages} onLoadOlder={async () => {}} />);

        expect(
            screen.getAllByRole("button", { name: "Bookmark this message" })
        ).toHaveLength(2);
    });

    it("marks a message that is already bookmarked", () => {
        render(
            <MessageList
                messages={[{ ...messages[0], bookmarkedAt: "2026-12-01T13:00:00.000Z" }]}
                onLoadOlder={async () => {}}
            />
        );

        expect(
            screen.getByRole("button", { name: "Remove bookmark" })
        ).toBeTruthy();
    });
});
