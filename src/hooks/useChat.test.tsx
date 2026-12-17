import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useChat } from "./useChat";

// The store is the hook's only state seam: a controllable double keeps the
// recovery contract (stale id dropped, user message kept) under test without
// touching the database or the network.
const storeDouble = vi.hoisted(() => ({
    state: {
        providerId: "openai",
        modelId: "gpt-4o",
        conversationId: "conv-stale",
        messages: [] as { id: string; role: string; content: string; createdAt: string }[],
    },
    setConversationId: vi.fn(),
    setConversationTitle: vi.fn(),
    setMessages: vi.fn(),
    setPage: vi.fn(),
    addMessage: vi.fn(),
    removeMessage: vi.fn(),
    updateMessage: vi.fn(),
}));

vi.mock("@/stores/chat-store", () => ({
    useChatStore: Object.assign(
        (selector?: (state: unknown) => unknown) => {
            const state = {
                ...storeDouble.state,
                setConversationId: storeDouble.setConversationId,
                setConversationTitle: storeDouble.setConversationTitle,
                setMessages: storeDouble.setMessages,
                setPage: storeDouble.setPage,
                addMessage: storeDouble.addMessage,
                removeMessage: storeDouble.removeMessage,
                updateMessage: storeDouble.updateMessage,
            };
            // The hook reads the whole store without a selector.
            return typeof selector === "function" ? selector(state) : state;
        },
        { getState: () => ({ setPage: storeDouble.setPage }) }
    ),
}));

function failedFetch(status: number, error: string) {
    global.fetch = vi.fn(async () => ({
        ok: false,
        status,
        json: async () => ({ error }),
        headers: new Headers(),
    })) as unknown as typeof fetch;
}

beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    storeDouble.state.conversationId = "conv-stale";
    storeDouble.state.messages = [];
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
});

describe("useChat stale-conversation recovery", () => {
    it("drops a dead conversation id so the next turn starts fresh", async () => {
        failedFetch(404, "Conversation not found");
        const { result } = renderHook(() => useChat({}));

        await act(async () => {
            result.current.setInput("hello again");
        });
        await act(async () => {
            await result.current.handleSubmit();
        });

        expect(storeDouble.setConversationId).toHaveBeenCalledWith(null);
        expect(result.current.error).toBe(
            "That conversation is gone. Send again to start a fresh one."
        );
        // The empty assistant placeholder is withdrawn; the user's message stays.
        expect(storeDouble.removeMessage).toHaveBeenCalledTimes(1);
        expect(storeDouble.addMessage).toHaveBeenCalledTimes(2);
    });

    it("keeps the id for any other failure", async () => {
        failedFetch(500, "boom");
        const { result } = renderHook(() => useChat({}));

        await act(async () => {
            result.current.setInput("hello again");
        });
        await act(async () => {
            await result.current.handleSubmit();
        });

        expect(storeDouble.setConversationId).not.toHaveBeenCalledWith(null);
        expect(result.current.error).toBe("boom");
    });
});

describe("useChat loadConversation history flag", () => {
    function deferredFetch() {
        let resolve!: (value: unknown) => void;
        const promise = new Promise((res) => { resolve = res; });
        global.fetch = vi.fn(() => promise) as unknown as typeof fetch;
        return { resolve };
    }

    it("is true while the window loads and false once it lands", async () => {
        const gate = deferredFetch();
        const { result } = renderHook(() => useChat({}));

        let pending: Promise<void> | undefined;
        act(() => {
            pending = result.current.loadConversation("c-1");
        });
        expect(result.current.isHistoryLoading).toBe(true);

        await act(async () => {
            gate.resolve({
                ok: true,
                json: async () => ({ messages: [], title: "T" }),
                headers: new Headers(),
            });
            await pending;
        });
        expect(result.current.isHistoryLoading).toBe(false);
    });

    it("clears the flag and surfaces the failure when the load fails", async () => {
        failedFetch(500, "boom");
        const { result } = renderHook(() => useChat({}));

        await act(async () => {
            await result.current.loadConversation("c-1");
        });

        expect(result.current.isHistoryLoading).toBe(false);
        expect(result.current.error).toBe("Failed to load conversation");
    });
});

describe("useChat regeneration and editing", () => {
    const loadedMessages = [
        { id: "m-user-1", role: "user", content: "First question", createdAt: "2026-01-01T00:00:00.000Z" },
        { id: "m-answer-1", role: "assistant", content: "First answer", createdAt: "2026-01-01T00:00:01.000Z" },
    ];

    function mockFetch() {
        const encoder = new TextEncoder();
        const body = new ReadableStream({
            start(controller) {
                controller.enqueue(encoder.encode("Fresh answer"));
                controller.close();
            },
        });
        global.fetch = vi.fn(async (url: string) => {
            const target = String(url);
            if (target.includes("/messages")) {
                return {
                    ok: true,
                    status: 200,
                    json: async () => ({ success: true, deletedCount: 2 }),
                    headers: new Headers(),
                    body: null,
                } as unknown as Response;
            }
            if (target.includes("/api/conversations/")) {
                return {
                    ok: true,
                    status: 200,
                    json: async () => ({ messages: loadedMessages, title: "T" }),
                    headers: new Headers(),
                    body: null,
                } as unknown as Response;
            }
            return {
                ok: true,
                status: 200,
                json: async () => ({}),
                headers: new Headers({
                    "X-Conversation-Id": "conv-stale",
                    "X-User-Message-Id": "m-user-stored",
                }),
                body,
            } as unknown as Response;
        }) as unknown as typeof fetch;
    }

    function fetchCalls(): [string, RequestInit][] {
        return (global.fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls;
    }

    it("asks the last question again and replaces the answer", async () => {
        storeDouble.state.messages = [
            ...loadedMessages,
            { id: "m-user-2", role: "user", content: "Second question", createdAt: "2026-01-01T00:00:02.000Z" },
            { id: "m-answer-2", role: "assistant", content: "Rejected answer", createdAt: "2026-01-01T00:00:03.000Z" },
        ];
        mockFetch();
        const { result } = renderHook(() => useChat({}));

        await act(async () => {
            await result.current.regenerateLastAnswer();
        });

        // The rejected answer leaves the transcript before the new one starts.
        expect(storeDouble.setMessages).toHaveBeenCalledWith([
            loadedMessages[0],
            loadedMessages[1],
            { id: "m-user-2", role: "user", content: "Second question", createdAt: "2026-01-01T00:00:02.000Z" },
        ]);

        const chatCall = fetchCalls().find(([url]) => url === "/api/chat");
        const body = JSON.parse(String(chatCall?.[1].body));
        expect(body.regenerate).toBe(true);
        expect(body.messages).toEqual([{ role: "user", content: "Second question" }]);

        // The new answer streams into a bubble of its own.
        expect(storeDouble.addMessage).toHaveBeenCalledTimes(1);
        expect(storeDouble.updateMessage).toHaveBeenCalledWith(
            expect.any(String),
            "Fresh answer"
        );
    });

    it("edits a question: truncates the stored transcript and asks the edited text", async () => {
        storeDouble.state.messages = loadedMessages;
        mockFetch();
        const { result } = renderHook(() => useChat({}));

        await act(async () => {
            await result.current.loadConversation("conv-stale");
        });

        await act(async () => {
            await result.current.editMessage("m-user-1", "Edited question");
        });

        // The stored transcript loses the old question and everything after it.
        const deleteCall = fetchCalls().find(([url]) => String(url).includes("/messages"));
        expect(String(deleteCall?.[0])).toContain("fromMessageId=m-user-1");
        expect(deleteCall?.[1]).toEqual(expect.objectContaining({ method: "DELETE" }));

        // The edited question is asked as a new turn.
        const chatCall = fetchCalls().find(([url]) => url === "/api/chat");
        const body = JSON.parse(String(chatCall?.[1].body));
        expect(body.messages).toEqual([{ role: "user", content: "Edited question" }]);
        expect(body.regenerate).toBe(false);
    });


    it("shows the edited question again, so the answer keeps its question", async () => {
        storeDouble.state.messages = loadedMessages;
        mockFetch();
        const { result } = renderHook(() => useChat({}));

        await act(async () => {
            await result.current.loadConversation("conv-stale");
        });
        await act(async () => {
            await result.current.editMessage("m-user-1", "Edited question");
        });

        // The question is asked again, so it is shown again: an answer
        // without a question above it is not a turn.
        expect(storeDouble.addMessage).toHaveBeenCalledWith(
            expect.objectContaining({ role: "user", content: "Edited question" })
        );
    });

    it("refuses to edit a question the server cannot be asked about", async () => {
        // The stored row id is unknown, so the transcript cannot be
        // truncated. Asking the edited text anyway would append it to a
        // transcript that still holds the old turn, so the edit is refused.
        storeDouble.state.messages = loadedMessages;
        mockFetch();
        const { result } = renderHook(() => useChat({}));

        await act(async () => {
            await result.current.editMessage("m-user-1", "Edited question");
        });

        expect(result.current.error).toContain("can no longer be edited");
        expect(fetchCalls().some(([url]) => url === "/api/chat")).toBe(false);
        expect(fetchCalls().some(([url]) => String(url).includes("/messages"))).toBe(false);
        expect(storeDouble.setMessages).not.toHaveBeenCalled();
    });

    it("leaves the conversation alone when the truncation is refused", async () => {
        storeDouble.state.messages = loadedMessages;
        global.fetch = vi.fn(async (url: string) => {
            if (String(url).includes("/messages")) {
                return {
                    ok: false,
                    status: 404,
                    json: async () => ({ error: "Message not found" }),
                    headers: new Headers(),
                    body: null,
                } as unknown as Response;
            }
            return {
                ok: true,
                status: 200,
                json: async () => ({ messages: loadedMessages, title: "T" }),
                headers: new Headers(),
                body: null,
            } as unknown as Response;
        }) as unknown as typeof fetch;
        const { result } = renderHook(() => useChat({}));

        await act(async () => {
            await result.current.loadConversation("conv-stale");
        });
        await act(async () => {
            await result.current.editMessage("m-user-1", "Edited question");
        });

        expect(result.current.error).toContain("could not be edited");
        // Nothing was asked, no bubble was added, and the transcript was
        // only written by the load -- the refused edit changed nothing.
        expect(fetchCalls().some(([url]) => url === "/api/chat")).toBe(false);
        expect(storeDouble.addMessage).not.toHaveBeenCalled();
        expect(storeDouble.setMessages).toHaveBeenCalledTimes(1);
    });
});
