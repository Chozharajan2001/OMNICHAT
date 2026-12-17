import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE } from "./route";

const mocks = vi.hoisted(() => ({
    getServerSession: vi.fn(),
    deleteMessagesFrom: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getServerSession: mocks.getServerSession }));
vi.mock("@/lib/db/queries/conversations", () => ({
    deleteMessagesFrom: mocks.deleteMessagesFrom,
}));

const CONVERSATION_ID = "clx1234567890abcdefghijkl";
const MESSAGE_ID = "cly1234567890abcdefghijkl";

function request(query: string) {
    return new Request(
        `http://localhost/api/conversations/${CONVERSATION_ID}/messages${query}`,
        { method: "DELETE", headers: { Origin: "http://localhost" } }
    );
}

function params() {
    return { params: Promise.resolve({ id: CONVERSATION_ID }) };
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("APP_ORIGIN", "http://localhost");
    mocks.getServerSession.mockResolvedValue({ user: { id: "u1" } });
    mocks.deleteMessagesFrom.mockResolvedValue(3);
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("DELETE /api/conversations/[id]/messages", () => {
    it("truncates the transcript from the named message", async () => {
        const response = await DELETE(request(`?fromMessageId=${MESSAGE_ID}`), params());

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ success: true, deletedCount: 3 });
        expect(mocks.deleteMessagesFrom).toHaveBeenCalledExactlyOnceWith(
            CONVERSATION_ID,
            "u1",
            MESSAGE_ID
        );
    });

    it("rejects a message id that is not an id", async () => {
        const response = await DELETE(request("?fromMessageId=not-a-cuid"), params());

        expect(response.status).toBe(400);
        expect(mocks.deleteMessagesFrom).not.toHaveBeenCalled();
    });

    it("requires the message id", async () => {
        const response = await DELETE(request(""), params());

        expect(response.status).toBe(400);
        expect(mocks.deleteMessagesFrom).not.toHaveBeenCalled();
    });

    it("answers 404 for a message that is not part of the conversation", async () => {
        mocks.deleteMessagesFrom.mockRejectedValue(new Error("Message not found"));
        const response = await DELETE(request(`?fromMessageId=${MESSAGE_ID}`), params());

        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ error: "Message not found" });
    });

    it("requires a session", async () => {
        mocks.getServerSession.mockResolvedValue(null);
        const response = await DELETE(request(`?fromMessageId=${MESSAGE_ID}`), params());

        expect(response.status).toBe(401);
        expect(mocks.deleteMessagesFrom).not.toHaveBeenCalled();
    });
});
