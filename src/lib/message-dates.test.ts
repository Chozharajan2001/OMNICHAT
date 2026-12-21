import { describe, expect, it } from "vitest";

import { dayKeyOfIso, groupByDay } from "./message-dates";

describe("groupByDay", () => {
    it("groups the messages by the day they were sent", () => {
        const groups = groupByDay([
            { id: "m1", createdAt: "2026-12-01T12:00:00.000Z" },
            { id: "m2", createdAt: "2026-12-01T12:00:00.000Z" },
            { id: "m3", createdAt: "2026-12-05T12:00:00.000Z" },
        ]);

        expect(groups).toHaveLength(2);
        expect(groups[0].items.map((item) => item.message.id)).toEqual(["m1", "m2"]);
        expect(groups[1].items.map((item) => item.message.id)).toEqual(["m3"]);
    });

    it("keeps the index in the whole thread, not in the day", () => {
        // The bubble rules ("only the last answer can be asked again") are
        // about the position in the thread, so the index has to survive the
        // grouping.
        const groups = groupByDay([
            { id: "m1", createdAt: "2026-12-01T12:00:00.000Z" },
            { id: "m2", createdAt: "2026-12-05T12:00:00.000Z" },
        ]);

        expect(groups[0].items[0].index).toBe(0);
        expect(groups[1].items[0].index).toBe(1);
    });

    it("puts a message without a timestamp in a group of its own", () => {
        const groups = groupByDay([
            { id: "m1", createdAt: "2026-12-01T12:00:00.000Z" },
            { id: "m2" },
        ]);

        expect(groups).toHaveLength(2);
        expect(groups[1].label).toBe("");
    });

    it("reads no day from a timestamp that is not a date", () => {
        expect(dayKeyOfIso("not a date")).toBe("");
        expect(dayKeyOfIso(undefined)).toBe("");
    });
});
