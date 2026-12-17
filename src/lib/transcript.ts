// src/lib/transcript.ts
// ────────────────────────────────────────────────────────────────
// The transcript data layer: the pages of a conversation's messages,
// the bookmarks the user put on them, and the search over them.
//
// It lives outside the chat hook because the transcript, the search panel
// and the bookmark list all read and write the same window, and none of
// them should need a hook to do it.
// ────────────────────────────────────────────────────────────────

"use client";

import { useChatStore, type Message } from "@/stores/chat-store";
import type { MessagePageInfo } from "@/stores/chat-store";
import { DEFAULT_MESSAGE_PAGE_SIZE } from "@/lib/constants";

export interface StoredMessageRow {
    id: string;
    role: string;
    content: string;
    modelId?: string;
    providerId?: string;
    tokenCount?: number;
    createdAt: string;
    bookmarkedAt?: string | null;
}

export interface OlderMessagePage extends MessagePageInfo {
    messages: Message[];
}

// One reader for both message endpoints: the shape is shared, and two copies
// of this literal have already drifted once (tokenCount dropped on one path).
export function toStoreMessages(rows: StoredMessageRow[]): Message[] {
    return rows.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        modelId: m.modelId,
        providerId: m.providerId,
        tokenCount: m.tokenCount,
        createdAt: m.createdAt,
        bookmarkedAt: m.bookmarkedAt ?? null,
    })) as Message[];
}

export function pageInfoOf(data: {
    hasMorePrev?: unknown;
    prevCursor?: { id?: unknown } | null;
}): MessagePageInfo {
    return {
        hasMorePrev: data.hasMorePrev === true,
        prevCursor:
            data.prevCursor && typeof data.prevCursor.id === "string" ? data.prevCursor.id : null,
    };
}

// The page after the one on screen, fetched while the reader is still reading
// this one. A small cache: one prefetch per conversation is enough, and an
// old entry is worth nothing once the reader moves on.
const prefetchedPages = new Map<string, OlderMessagePage>();
const MAX_PREFETCHED_PAGES = 4;

function prefetchKey(conversationId: string, cursor: string): string {
    return `${conversationId}:${cursor}`;
}

async function fetchOlderPageRemote(
    conversationId: string,
    cursor: string
): Promise<OlderMessagePage> {
    const response = await fetch(
        `/api/conversations/${conversationId}?limit=${DEFAULT_MESSAGE_PAGE_SIZE}&cursor=${encodeURIComponent(cursor)}&direction=prev`
    );
    if (!response.ok) throw new Error("Failed to load older messages");

    const data = await response.json();
    return {
        messages: toStoreMessages((data.messages ?? []) as StoredMessageRow[]),
        ...pageInfoOf(data),
    };
}

/**
 * A window older than `cursor`. Pure fetch: the caller prepends to the
 * store, so a failed page leaves the visible transcript untouched.
 */
export async function fetchOlderPage(
    conversationId: string,
    cursor: string
): Promise<OlderMessagePage> {
    const key = prefetchKey(conversationId, cursor);
    const cached = prefetchedPages.get(key);
    if (cached) {
        prefetchedPages.delete(key);
        return cached;
    }
    return await fetchOlderPageRemote(conversationId, cursor);
}

/**
 * Fetch the page after the one on screen, before the reader asks for it.
 * A prefetch that fails is not a failure: the click fetches the page itself.
 */
export async function prefetchOlderPage(
    conversationId: string,
    cursor: string
): Promise<void> {
    const key = prefetchKey(conversationId, cursor);
    if (prefetchedPages.has(key)) return;
    try {
        const page = await fetchOlderPageRemote(conversationId, cursor);
        if (prefetchedPages.size >= MAX_PREFETCHED_PAGES) {
            const oldest = prefetchedPages.keys().next().value;
            if (oldest) prefetchedPages.delete(oldest);
        }
        prefetchedPages.set(key, page);
    } catch {
        // Nothing to do: the page is fetched again when it is asked for.
    }
}

// Older windows prepend above the visible transcript; a failed page leaves it
// untouched. Module scope, not a useCallback inside useChat: hook-level
// callbacks are numbered into the complexity baseline, and inserting one
// renumbers every callback after it. Reads the store directly so no component
// effect is involved. Only reachable while a window with a cursor is on
// screen, which private mode never sets.
export async function loadOlderMessages(): Promise<void> {
    const state = useChatStore.getState();
    const cursor = state.page?.prevCursor;
    if (!state.conversationId || !cursor) return;
    try {
        const older = await fetchOlderPage(state.conversationId, cursor);
        const current = useChatStore.getState();
        current.setMessages([...older.messages, ...current.messages]);
        current.setPage({ hasMorePrev: older.hasMorePrev, prevCursor: older.prevCursor });
        // The next page is on its way while the reader is still reading this
        // one, so the next click is instant.
        if (older.hasMorePrev && older.prevCursor) {
            void prefetchOlderPage(state.conversationId, older.prevCursor);
        }
    } catch (err) {
        console.error("Failed to load older messages:", err);
    }
}

/**
 * Open the window of the transcript around one message.
 *
 * The message may be far outside the loaded window -- a search hit from last
 * week, a bookmark from a thread that has grown since. The server cuts a
 * fresh window around it, the transcript is replaced with it, and the reader
 * is put on the message itself.
 */
export async function jumpToMessage(messageId: string): Promise<void> {
    const conversationId = useChatStore.getState().conversationId;
    if (!conversationId) return;

    const response = await fetch(
        `/api/conversations/${conversationId}/messages?around=${encodeURIComponent(messageId)}`
    );
    if (!response.ok) throw new Error("Failed to open that message");

    const data = await response.json();
    const current = useChatStore.getState();
    current.setMessages(toStoreMessages((data.messages ?? []) as StoredMessageRow[]));
    current.setPage({
        hasMorePrev: data.hasMorePrev === true,
        prevCursor:
            data.prevCursor && typeof data.prevCursor.id === "string" ? data.prevCursor.id : null,
    });
    current.setJumpTargetId(messageId);
}

/**
 * Mark or unmark one message, and keep the transcript in step with the
 * answer. The store is updated from the server's own row, so the marker the
 * user sees is the one that was stored.
 */
export async function setMessageBookmark(
    messageId: string,
    bookmarked: boolean
): Promise<void> {
    const conversationId = useChatStore.getState().conversationId;
    if (!conversationId) return;

    const response = await fetch(`/api/conversations/${conversationId}/messages`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, bookmarked }),
    });
    if (!response.ok) throw new Error("Failed to update the bookmark");

    const data = await response.json();
    const updated = (data.message ?? {}) as StoredMessageRow;
    const current = useChatStore.getState();
    current.setMessages(
        current.messages.map((message) =>
            message.id === messageId
                ? { ...message, bookmarkedAt: updated.bookmarkedAt ?? null }
                : message
        )
    );
}

export interface TranscriptSearchPage {
    messages: Message[];
    /** The id of the last row of this page, or null when there is none. */
    nextCursor: string | null;
    hasMore: boolean;
}

/**
 * Search this conversation's transcript, or list its bookmarks. The page is
 * newest first and the cursor continues where the previous page stopped, so
 * a long thread is searched a screen at a time.
 */
export async function searchTranscript(options: {
    query?: string;
    bookmarkedOnly?: boolean;
    cursor?: string;
    limit?: number;
}): Promise<TranscriptSearchPage> {
    const conversationId = useChatStore.getState().conversationId;
    if (!conversationId) return { messages: [], nextCursor: null, hasMore: false };

    const params = new URLSearchParams();
    if (options.query) params.set("query", options.query);
    if (options.bookmarkedOnly) params.set("bookmarked", "true");
    if (options.cursor) params.set("cursor", options.cursor);
    if (options.limit) params.set("limit", String(options.limit));

    const response = await fetch(
        `/api/conversations/${conversationId}/messages?${params.toString()}`
    );
    if (!response.ok) throw new Error("Failed to search this conversation");

    const data = await response.json();
    return {
        messages: toStoreMessages((data.messages ?? []) as StoredMessageRow[]),
        nextCursor:
            data.nextCursor && typeof data.nextCursor.id === "string"
                ? data.nextCursor.id
                : null,
        hasMore: data.hasMore === true,
    };
}
