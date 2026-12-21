import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, PATCH } from "./route";

const mocks = vi.hoisted(() => ({
    getServerSession: vi.fn(),
    deleteMessagesFrom: vi.fn(),
    searchConversationMessages: vi.fn(),
    setMessageBookmark: vi.fn(),
    getMessageWindowAround: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getServerSession: mocks.getServerSession }));
vi.mock("@/lib/db/queries/conversations", () => ({
    deleteMessagesFrom: mocks.deleteMessagesFrom,
    searchConversationMessages: mocks.searchConversationMessages,
    setMessageBookmark: mocks.setMessageBookmark,
    getMessageWindowAround: mocks.getMessageWindowAround,
}));

const CONVERSATION_ID = "clx1234567890abcdefghijkl";
const MESSAGE_ID = "cly1234567890abcdefghijkl";
const OTHER_MESSAGE_ID = "clz1234567890abcdefghijkl";

function request(query: string) {
    return new Request(
        `http://localhost/api/conversations/${CONVERSATION_ID}/messages${query}`,
        { method: "DELETE", headers: { Origin: "http://localhost" } }
    );
}

function getRequest(query: string) {
    return new Request(
        `http://localhost/api/conversations/${CONVERSATION_ID}/messages${query}`,
        { method: "GET", headers: { Origin: "http://localhost" } }
    );
}

function patchRequest(body: unknown, origin = "http://localhost") {
    return new Request(
        `http://localhost/api/conversations/${CONVERSATION_ID}/messages`,
        {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Origin: origin,
            },
            body: JSON.stringify(body),
        }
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
    mocks.searchConversationMessages.mockResolvedValue({
        messages: [{ id: MESSAGE_ID, role: "user", content: "hello" }],
        nextCursor: { id: MESSAGE_ID },
        hasMore: true,
    });
    mocks.setMessageBookmark.mockResolvedValue({
        id: MESSAGE_ID,
        role: "user",
        content: "hello",
        bookmarkedAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    mocks.getMessageWindowAround.mockResolvedValue({
        messages: [{ id: MESSAGE_ID, role: "user", content: "hello" }],
        hasMorePrev: true,
        hasMoreNext: false,
        prevCursor: { id: MESSAGE_ID },
        nextCursor: { id: MESSAGE_ID },
    });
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

describe("GET /api/conversations/[id]/messages", () => {
    it("searches the transcript of the caller's conversation", async () => {
        const response = await GET(getRequest("?query=hello&limit=20"), params());

        expect(response.status).toBe(200);
        expect(mocks.searchConversationMessages).toHaveBeenCalledExactlyOnceWith(
            CONVERSATION_ID,
            "u1",
            { query: "hello", bookmarkedOnly: false, limit: 20, cursor: undefined }
        );
        const body = await response.json();
        expect(body.messages).toHaveLength(1);
        expect(body.hasMore).toBe(true);
        expect(body.nextCursor).toEqual({ id: MESSAGE_ID });
    });

    it("lists the bookmarked messages when asked for them", async () => {
        const response = await GET(getRequest("?bookmarked=true"), params());

        expect(response.status).toBe(200);
        expect(mocks.searchConversationMessages).toHaveBeenCalledExactlyOnceWith(
            CONVERSATION_ID,
            "u1",
            { query: undefined, bookmarkedOnly: true, limit: undefined, cursor: undefined }
        );
    });

    it("continues a search from the cursor of the previous page", async () => {
        const response = await GET(
            getRequest(`?query=hello&cursor=${MESSAGE_ID}`),
            params()
        );

        expect(response.status).toBe(200);
        expect(mocks.searchConversationMessages).toHaveBeenCalledExactlyOnceWith(
            CONVERSATION_ID,
            "u1",
            { query: "hello", bookmarkedOnly: false, limit: undefined, cursor: MESSAGE_ID }
        );
    });

    it("opens the window around a message instead of searching", async () => {
        const response = await GET(getRequest(`?around=${MESSAGE_ID}`), params());

        expect(response.status).toBe(200);
        expect(mocks.getMessageWindowAround).toHaveBeenCalledExactlyOnceWith(
            CONVERSATION_ID,
            "u1",
            MESSAGE_ID,
            undefined
        );
        expect(mocks.searchConversationMessages).not.toHaveBeenCalled();
        expect(await response.json()).toEqual({
            messages: [{ id: MESSAGE_ID, role: "user", content: "hello" }],
            hasMorePrev: true,
            hasMoreNext: false,
            prevCursor: { id: MESSAGE_ID },
            nextCursor: { id: MESSAGE_ID },
        });
    });

    it("rejects a page size the server will not serve", async () => {
        const response = await GET(getRequest("?limit=1000"), params());

        expect(response.status).toBe(400);
        expect(mocks.searchConversationMessages).not.toHaveBeenCalled();
    });

    it("answers 400 for a cursor that names no message", async () => {
        mocks.searchConversationMessages.mockRejectedValue(
            new Error("Invalid message cursor")
        );
        const response = await GET(getRequest(`?query=hello&cursor=${MESSAGE_ID}`), params());

        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: "Invalid message cursor" });
    });

    it("answers 404 for a message of another conversation", async () => {
        mocks.getMessageWindowAround.mockRejectedValue(new Error("Message not found"));
        const response = await GET(getRequest(`?around=${OTHER_MESSAGE_ID}`), params());

        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ error: "Message not found" });
    });

    it("never reaches the database unauthenticated", async () => {
        mocks.getServerSession.mockResolvedValue(null);
        const response = await GET(getRequest("?query=hello"), params());

        expect(response.status).toBe(401);
        expect(mocks.searchConversationMessages).not.toHaveBeenCalled();
    });
});

describe("PATCH /api/conversations/[id]/messages", () => {
    it("marks a message as bookmarked", async () => {
        const response = await PATCH(
            patchRequest({ messageId: MESSAGE_ID, bookmarked: true }),
            params()
        );

        expect(response.status).toBe(200);
        expect(mocks.setMessageBookmark).toHaveBeenCalledExactlyOnceWith(
            CONVERSATION_ID,
            "u1",
            MESSAGE_ID,
            true
        );
        const body = await response.json();
        expect(body.message.id).toBe(MESSAGE_ID);
        expect(body.message.bookmarkedAt).toBe("2026-01-01T00:00:00.000Z");
    });

    it("clears the bookmark of a message", async () => {
        const response = await PATCH(
            patchRequest({ messageId: MESSAGE_ID, bookmarked: false }),
            params()
        );

        expect(response.status).toBe(200);
        expect(mocks.setMessageBookmark).toHaveBeenCalledExactlyOnceWith(
            CONVERSATION_ID,
            "u1",
            MESSAGE_ID,
            false
        );
    });

    it("rejects a message id that is not an id", async () => {
        const response = await PATCH(
            patchRequest({ messageId: "not-a-cuid", bookmarked: true }),
            params()
        );

        expect(response.status).toBe(400);
        expect(mocks.setMessageBookmark).not.toHaveBeenCalled();
    });

    it("rejects a body without a bookmark flag", async () => {
        const response = await PATCH(patchRequest({ messageId: MESSAGE_ID }), params());

        expect(response.status).toBe(400);
        expect(mocks.setMessageBookmark).not.toHaveBeenCalled();
    });

    it("answers 404 for a message of another conversation", async () => {
        mocks.setMessageBookmark.mockRejectedValue(new Error("Message not found"));
        const response = await PATCH(
            patchRequest({ messageId: OTHER_MESSAGE_ID, bookmarked: true }),
            params()
        );

        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ error: "Message not found" });
    });

    it("never reaches the database unauthenticated", async () => {
        mocks.getServerSession.mockResolvedValue(null);
        const response = await PATCH(
            patchRequest({ messageId: MESSAGE_ID, bookmarked: true }),
            params()
        );

        expect(response.status).toBe(401);
        expect(mocks.setMessageBookmark).not.toHaveBeenCalled();
    });

    it("refuses a bookmark sent from another origin", async () => {
        const response = await PATCH(
            patchRequest({ messageId: MESSAGE_ID, bookmarked: true }, "http://evil.example"),
            params()
        );

        expect(response.status).toBe(403);
        expect(mocks.setMessageBookmark).not.toHaveBeenCalled();
    });
});
