// src/hooks/useChat.ts
// ────────────────────────────────────────────────────────────────
// Custom useChat hook for OmniChat.
// Handles streaming responses from multi-provider chat API.
// ────────────────────────────────────────────────────────────────

"use client";

import { useCallback, useRef, useState } from "react";
import { useChatStore, type Message, type MessagePageInfo } from "@/stores/chat-store";
import { CHAT_MAX_REQUEST_MESSAGES, DEFAULT_MESSAGE_PAGE_SIZE, STREAM_ERROR_MARKER } from "@/lib/constants";

interface UseOmniChatOptions {
    conversationId?: string | null;
    projectId?: string | null;
    systemPrompt?: string;
    privateMode?: boolean;
    temperature?: number;
    maxTokens?: number;
    onComplete?: (conversationId: string) => void;
    onError?: (error: Error) => void;
}

function createMessageId(): string {
    if (typeof globalThis !== "undefined" && globalThis.crypto?.randomUUID) {
        return globalThis.crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

interface TranscriptMessage {
    role: "system" | "user" | "assistant";
    content: string;
}

interface StoredMessageRow {
    id: string;
    role: string;
    content: string;
    modelId?: string;
    providerId?: string;
    tokenCount?: number;
    createdAt: string;
}

// One reader for both message endpoints: the shape is shared, and two copies
// of this literal have already drifted once (tokenCount dropped on one path).
function toStoreMessages(rows: StoredMessageRow[]): Message[] {
    return rows.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        modelId: m.modelId,
        providerId: m.providerId,
        tokenCount: m.tokenCount,
        createdAt: m.createdAt,
    })) as Message[];
}

export interface OlderMessagePage extends MessagePageInfo {
    messages: Message[];
}

function pageInfoOf(data: { hasMorePrev?: unknown; prevCursor?: { id?: unknown } | null }): MessagePageInfo {
    return {
        hasMorePrev: data.hasMorePrev === true,
        prevCursor:
            data.prevCursor && typeof data.prevCursor.id === "string" ? data.prevCursor.id : null,
    };
}

/**
 * A window older than `cursor`. Pure fetch: the caller prepends to the store,
 * so a failed page leaves the visible transcript untouched.
 */
export async function fetchOlderPage(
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
    } catch (err) {
        console.error("Failed to load older messages:", err);
    }
}

/**
 * Private mode never touches the database, so the only history the provider can
 * see is what this request carries. The route already forwards the whole
 * `messages` array when privateMode is set (src/app/api/chat/route.ts:160-162)
 * and prepareMessages does the context trimming -- it was the client that sent
 * one message and made every private turn a fresh conversation.
 */
function buildTranscript(messages: TranscriptMessage[], userMessage: string, privateMode: boolean): TranscriptMessage[] {
    if (!privateMode) return [{ role: "user", content: userMessage }];
    // Newest wins: the request schema rejects the whole array past
    // CHAT_MAX_REQUEST_MESSAGES, so an unbounded transcript does not grow
    // forever -- at turn ~100 every send starts failing with a 400 and the
    // private chat becomes unusable mid-session. Room is left for the message
    // being added now.
    return [
        ...messages
            .filter((message) => message.content.trim() !== "")
            .slice(-(CHAT_MAX_REQUEST_MESSAGES - 1))
            .map((message) => ({ role: message.role, content: message.content })),
        { role: "user", content: userMessage },
    ];
}

/**
 * The route appends a stream failure after this marker. It belongs in the error
 * channel, not in the assistant message: kept as message text it would be shown
 * as though the model wrote it and, in private mode, replayed to the provider on
 * every later turn.
 */
function splitStreamNotice(text: string): { answer: string; notice: string | null } {
    const at = text.indexOf(STREAM_ERROR_MARKER);
    if (at < 0) return { answer: text, notice: null };
    return {
        answer: text.slice(0, at).trimEnd(),
        notice: text.slice(at + STREAM_ERROR_MARKER.length).trim(),
    };
}

/**
 * The route segment owns the conversation id on /chat/[id]; the store owns it on
 * /chat. Reading only the store meant a message sent before loadConversation()
 * resolved went to whichever conversation the store was still holding -- or
 * started a second one -- while the URL said otherwise.
 */
function pickConversationId(
    fromRoute: string | null | undefined,
    fromStore: string | null
): string | null {
    return fromRoute ?? fromStore;
}

// The server answers the id the client named: it must exist and belong to the
// caller, never silently forked. When it does not, the id sitting in the store
// is stale (deleted in another tab, database reset) and every later turn would
// 404 the same way -- so the id is dropped and the kept user message sends
// fresh on the next try, instead of dead-ending the composer until a reload.
const STALE_CONVERSATION_MESSAGE = "Conversation not found";

function reportSendError(
    err: unknown,
    report: {
        setError: (message: string | null) => void;
        dropConversation: () => void;
        removeMessage: (id: string) => void;
        assistantMsgId: string;
        onError?: (error: Error) => void;
    }
): void {
    console.error("Chat error:", err);
    const message = err instanceof Error ? err.message : "An error occurred";
    if (message === STALE_CONVERSATION_MESSAGE) {
        report.dropConversation();
        report.setError("That conversation is gone. Send again to start a fresh one.");
    } else {
        report.setError(message);
    }
    report.onError?.(err as Error);
    report.removeMessage(report.assistantMsgId);
}

/**
 * The server's own error text, when it has one. Error bodies are not
 * guaranteed to be JSON (proxies, 5xx HTML pages); never let parsing mask the
 * real error.
 */
async function errorMessageFrom(response: Response): Promise<string> {
    let message = `Failed to send message (${response.status})`;
    try {
        const errorData = await response.json();
        if (typeof errorData?.error === "string") {
            message = errorData.error;
        }
    } catch {
        // keep the status-based message
    }
    return message;
}

/**
 * One streaming answer. A fresh question, a regeneration and an edited
 * question differ in the body they send, not in how the answer comes back --
 * so they share this path, and the failure handling with it.
 */
async function streamAnswer(
    body: Record<string, unknown>,
    signal: AbortSignal,
    handlers: {
        onConversation?: (id: string) => void;
        onUserMessage?: (id: string) => void;
        onUpdate: (answer: string) => void;
    }
): Promise<{ notice: string | null }> {
    const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
    });

    if (!response.ok) {
        throw new Error(await errorMessageFrom(response));
    }

    const conversationId = response.headers.get("X-Conversation-Id");
    if (conversationId) {
        handlers.onConversation?.(conversationId);
    }
    // The row id of the question that was just stored. The client asked with
    // its own id, so the two have to be tied together before an edit can name
    // the stored message.
    const userMessageId = response.headers.get("X-User-Message-Id");
    if (userMessageId) {
        handlers.onUserMessage?.(userMessageId);
    }

    const reader = response.body?.getReader();
    if (!reader) {
        throw new Error("No response body");
    }

    const decoder = new TextDecoder();
    let accumulated = "";

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        accumulated += chunk;

        // Update THIS turn's assistant message by id. If the user switched
        // conversations mid-stream the message is gone and the update is a
        // safe no-op instead of overwriting another conversation's last
        // message. The marker and whatever follows it are never shown as
        // answer text, so they cannot flash before the split below.
        handlers.onUpdate(splitStreamNotice(accumulated).answer);
    }

    // Final pass: the answer and an appended stream failure are different
    // things and belong in different channels -- the message body and the
    // error banner.
    const { answer, notice } = splitStreamNotice(accumulated);
    handlers.onUpdate(answer);
    return { notice };
}

interface TurnOptions {
    body: Record<string, unknown>;
    assistantMsgId: string;
    signal: AbortSignal;
    /** This turn's own assistant message, so an abort can withdraw it. */
    assistantMsgIdRef: { current: string | null };
    /** The answer text as it arrived: an empty one means "nothing was said". */
    accumulated: { current: string };
    /** Whether a conversation id from the server should be adopted. */
    adoptConversation: boolean;
    setError: (message: string | null) => void;
    setConversationId: (id: string | null) => void;
    updateMessage: (id: string, content: string) => void;
    removeMessage: (id: string) => void;
    onUserMessage?: (id: string) => void;
    onComplete?: (id: string) => void;
    onError?: (error: Error) => void;
}

/**
 * Run one turn to the end: the request, the streamed answer, and the failure
 * rules. A stopped turn keeps its partial answer and withdraws an empty
 * placeholder; a failed one withdraws the placeholder and keeps the question.
 */
async function performTurn(options: TurnOptions): Promise<void> {
    let conversationId: string | null = null;
    try {
        const { notice } = await streamAnswer(options.body, options.signal, {
            onConversation: (id) => {
                conversationId = id;
                if (options.adoptConversation) {
                    options.setConversationId(id);
                }
            },
            onUserMessage: (id) => options.onUserMessage?.(id),
            onUpdate: (answer) => {
                options.accumulated.current = answer;
                options.updateMessage(options.assistantMsgId, answer);
            },
        });
        options.setError(notice);
        if (conversationId) {
            options.onComplete?.(conversationId);
        }
    } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") {
            // User cancelled the request. Keep the partial answer; drop the
            // empty message -- where "empty" means no answer text.
            if (options.accumulated.current.trim() === "" && options.assistantMsgIdRef.current) {
                options.removeMessage(options.assistantMsgIdRef.current);
            }
            return;
        }

        reportSendError(err, {
            setError: options.setError,
            dropConversation: () => options.setConversationId(null),
            removeMessage: options.removeMessage,
            assistantMsgId: options.assistantMsgId,
            onError: options.onError,
        });
    }
}

/** The request body every turn shares. */
function turnBody(options: {
    transcript: TranscriptMessage[];
    providerId: string;
    modelId: string;
    conversationId: string | null;
    projectId?: string | null;
    privateMode: boolean;
    systemPrompt?: string;
    temperature: number;
    maxTokens: number;
    regenerate: boolean;
}): Record<string, unknown> {
    return {
        messages: options.transcript,
        providerId: options.providerId,
        modelId: options.modelId,
        conversationId: options.privateMode ? undefined : options.conversationId,
        projectId: options.privateMode ? undefined : options.projectId ?? undefined,
        privateMode: options.privateMode,
        systemPrompt: options.systemPrompt,
        temperature: options.temperature,
        maxTokens: options.maxTokens,
        regenerate: options.regenerate,
    };
}

/**
 * The question a regeneration would ask again: the last one in the
 * transcript. Everything after it is the answer being replaced.
 */
function findRegenerationTarget(messages: Message[]): {
    question: TranscriptMessage;
    questionIndex: number;
} | null {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
        if (messages[index].role === "user") {
            return {
                question: { role: "user", content: messages[index].content },
                questionIndex: index,
            };
        }
    }
    return null;
}

/**
 * Remember which stored row a visible message is. A message the server sent
 * is its own address; a message just sent is mapped from the id the response
 * carries. An edit has to name the stored row, not the client's own id.
 */
function rememberPersistedIds(
    messages: Message[],
    map: Map<string, string>,
    clientId?: string,
    storedId?: string
): void {
    for (const message of messages) {
        map.set(message.id, message.id);
    }
    if (clientId && storedId) {
        map.set(clientId, storedId);
    }
}

export function useChat(options: UseOmniChatOptions = {}) {
    const {
        conversationId: conversationIdProp,
        projectId,
        systemPrompt,
        privateMode = false,
        temperature = 0.7,
        maxTokens = 4096,
        onComplete,
        onError,
    } = options;

    const {
        providerId,
        modelId,
        conversationId: storedConversationId,
        setConversationId,
        setConversationTitle,
        messages,
        setMessages,
        addMessage,
        removeMessage,
        updateMessage,
    } = useChatStore();

    // The route segment owns the conversation id on /chat/[id]; the store owns
    // it on /chat. handleSubmit's dependency list carries this value, so the
    // closure is always current and no ref is needed to read it later.
    const conversationId = pickConversationId(conversationIdProp, storedConversationId);

    const [input, setInput] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [isHistoryLoading, setIsHistoryLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const abortControllerRef = useRef<AbortController | null>(null);
    const currentAssistantMsgIdRef = useRef<string | null>(null);
    const accumulatedContentRef = useRef<string>("");
    // Which stored row each visible message is. Ephemeral like the window
    // cursor: a reload re-reads the transcript and the ids come back with it.
    const persistedIdsRef = useRef<Map<string, string>>(new Map());

    const handleSubmit = useCallback(
        async (e?: React.FormEvent) => {
            e?.preventDefault();

            if (!input.trim() || isLoading) return;

            // Create user message
            const userMessage = input.trim();
            setInput("");

            const transcript = buildTranscript(messages, userMessage, privateMode);

            // Add user message to store
            const userMsgId = createMessageId();
            addMessage({
                id: userMsgId,
                role: "user",
                content: userMessage,
                createdAt: new Date().toISOString(),
            });

            // Add empty assistant message for streaming
            const assistantMsgId = createMessageId();
            addMessage({
                id: assistantMsgId,
                role: "assistant",
                content: "",
                modelId,
                providerId,
                createdAt: new Date().toISOString(),
            });

            setIsLoading(true);
            setError(null);

            // Create abort controller for this request
            abortControllerRef.current = new AbortController();
            currentAssistantMsgIdRef.current = assistantMsgId;
            accumulatedContentRef.current = "";

            try {
                await performTurn({
                    body: turnBody({
                        transcript,
                        providerId,
                        modelId,
                        conversationId,
                        projectId,
                        privateMode,
                        systemPrompt,
                        temperature,
                        maxTokens,
                        regenerate: false,
                    }),
                    assistantMsgId,
                    signal: abortControllerRef.current.signal,
                    assistantMsgIdRef: currentAssistantMsgIdRef,
                    accumulated: accumulatedContentRef,
                    adoptConversation: !privateMode && !conversationId,
                    setError,
                    setConversationId,
                    updateMessage,
                    removeMessage,
                    onUserMessage: (id) => {
                        persistedIdsRef.current.set(userMsgId, id);
                    },
                    onComplete,
                    onError,
                });
            } finally {
                setIsLoading(false);
                abortControllerRef.current = null;
                currentAssistantMsgIdRef.current = null;
                accumulatedContentRef.current = "";
            }
        },
        [
            input,
            isLoading,
            messages,
            providerId,
            modelId,
            conversationId,
            projectId,
            privateMode,
            systemPrompt,
            temperature,
            maxTokens,
            addMessage,
            updateMessage,
            setConversationId,
            removeMessage,
            onComplete,
            onError,
        ]
    );

    // Stop generation
    const handleStop = useCallback(() => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
    }, []);

    // Clear messages and reset conversation
    const clearMessages = useCallback(() => {
        setMessages([]);
        setConversationId(null);
        setConversationTitle("New Chat");
        setInput("");
        setError(null);
    }, [setMessages, setConversationId, setConversationTitle]);

    // Load existing conversation: the latest window, not the whole transcript.
    // Threads past one page show "Load older messages" instead of paying the
    // full history cost up front; sending still works off server-side history.
    // The window lives in the store next to the messages, so no effect in any
    // component has to synchronize the two (and a fresh canvas clears both).
    const loadConversation = useCallback(
        async (id: string): Promise<void> => {
            setIsHistoryLoading(true);
            try {
                const response = await fetch(
                    `/api/conversations/${id}?limit=${DEFAULT_MESSAGE_PAGE_SIZE}`
                );
                if (!response.ok) throw new Error("Failed to load conversation");

                const data = await response.json();
                const loadedMessages = toStoreMessages(data.messages as StoredMessageRow[]);

                rememberPersistedIds(loadedMessages, persistedIdsRef.current);

                setMessages(loadedMessages);
                setConversationId(id);
                setConversationTitle(data.title);
                useChatStore.getState().setPage(pageInfoOf(data));
            } catch (err) {
                // Surface the failure instead of silently showing an empty
                // or stale transcript.
                console.error("Failed to load conversation:", err);
                setError("Failed to load conversation");
                onError?.(err as Error);
            } finally {
                setIsHistoryLoading(false);
            }
        },
        [setMessages, setConversationId, setConversationTitle, onError]
    );

    // Handle input change
    const handleInputChange = useCallback(
        (e: React.ChangeEvent<HTMLTextAreaElement> | React.ChangeEvent<HTMLInputElement>) => {
            setInput(e.target.value);
        },
        []
    );

    // Ask the last question again and replace the answer it produced. The
    // server owns the decision: the stored transcript has to end with that
    // question, or the regeneration is refused rather than answered against
    // something else.
    const regenerateLastAnswer = useCallback(async () => {
        if (isLoading) return;

        const target = findRegenerationTarget(messages);
        if (!target) {
            setError("There is no question to ask again yet.");
            return;
        }

        // The rejected answer leaves the transcript before the new one starts,
        // so the reader watches one answer, not two.
        setMessages(messages.slice(0, target.questionIndex + 1));

        const assistantMsgId = createMessageId();
        addMessage({
            id: assistantMsgId,
            role: "assistant",
            content: "",
            modelId,
            providerId,
            createdAt: new Date().toISOString(),
        });

        setIsLoading(true);
        setError(null);
        abortControllerRef.current = new AbortController();
        currentAssistantMsgIdRef.current = assistantMsgId;
        accumulatedContentRef.current = "";

        try {
            await performTurn({
                body: turnBody({
                    // A private turn carries the transcript it has; a stored
                    // one names only the question, because the server builds
                    // the history itself. buildTranscript keeps the private
                    // cap in force either way.
                    transcript: buildTranscript(
                        messages.slice(0, target.questionIndex),
                        target.question.content,
                        privateMode
                    ),
                    providerId,
                    modelId,
                    conversationId,
                    projectId,
                    privateMode,
                    systemPrompt,
                    temperature,
                    maxTokens,
                    regenerate: !privateMode,
                }),
                assistantMsgId,
                signal: abortControllerRef.current.signal,
                assistantMsgIdRef: currentAssistantMsgIdRef,
                accumulated: accumulatedContentRef,
                adoptConversation: false,
                setError,
                setConversationId,
                updateMessage,
                removeMessage,
                onComplete,
                onError,
            });
        } finally {
            setIsLoading(false);
            abortControllerRef.current = null;
            currentAssistantMsgIdRef.current = null;
            accumulatedContentRef.current = "";
        }
    }, [
        isLoading,
        messages,
        providerId,
        modelId,
        conversationId,
        projectId,
        privateMode,
        systemPrompt,
        temperature,
        maxTokens,
        setMessages,
        addMessage,
        updateMessage,
        setConversationId,
        removeMessage,
        onComplete,
        onError,
    ]);

    // Edit a question and ask it again. The stored transcript loses the old
    // question and every answer that followed it, so the edited question is
    // asked against the same earlier history -- not on top of the turn it
    // replaces.
    const editMessage = useCallback(async (messageId: string, content: string) => {
        if (isLoading) return;

        const trimmed = content.trim();
        const index = messages.findIndex((message) => message.id === messageId);
        if (index < 0 || !trimmed || messages[index].role !== "user") return;

        const storedId = persistedIdsRef.current.get(messageId);
        if (!privateMode && conversationId) {
            // Without the stored row id the transcript cannot be truncated,
            // and asking the edited text anyway would append it to a
            // transcript that still holds the old turn. Refuse instead of
            // letting the screen and the server disagree.
            if (!storedId) {
                setError(
                    "That question can no longer be edited. Reload the conversation and try again."
                );
                return;
            }
            const response = await fetch(
                `/api/conversations/${conversationId}/messages?fromMessageId=${encodeURIComponent(storedId)}`,
                { method: "DELETE" }
            );
            if (!response.ok) {
                setError("That question could not be edited. The conversation was left unchanged.");
                return;
            }
        }

        setMessages(messages.slice(0, index));

        // The edited question is asked again, so it is shown again: the
        // transcript must not lose the question its answer belongs to.
        const userMsgId = createMessageId();
        addMessage({
            id: userMsgId,
            role: "user",
            content: trimmed,
            createdAt: new Date().toISOString(),
        });

        const assistantMsgId = createMessageId();
        addMessage({
            id: assistantMsgId,
            role: "assistant",
            content: "",
            modelId,
            providerId,
            createdAt: new Date().toISOString(),
        });

        setIsLoading(true);
        setError(null);
        abortControllerRef.current = new AbortController();
        currentAssistantMsgIdRef.current = assistantMsgId;
        accumulatedContentRef.current = "";

        try {
            await performTurn({
                body: turnBody({
                    // The earlier context travels with an edited question in
                    // private mode; a stored turn rebuilds it server-side.
                    transcript: buildTranscript(
                        messages.slice(0, index),
                        trimmed,
                        privateMode
                    ),
                    providerId,
                    modelId,
                    conversationId,
                    projectId,
                    privateMode,
                    systemPrompt,
                    temperature,
                    maxTokens,
                    regenerate: false,
                }),
                assistantMsgId,
                signal: abortControllerRef.current.signal,
                assistantMsgIdRef: currentAssistantMsgIdRef,
                accumulated: accumulatedContentRef,
                adoptConversation: false,
                setError,
                setConversationId,
                updateMessage,
                removeMessage,
                onUserMessage: (id) => {
                    persistedIdsRef.current.set(userMsgId, id);
                },
                onComplete,
                onError,
            });
        } finally {
            setIsLoading(false);
            abortControllerRef.current = null;
            currentAssistantMsgIdRef.current = null;
            accumulatedContentRef.current = "";
        }
    }, [
        isLoading,
        messages,
        providerId,
        modelId,
        conversationId,
        projectId,
        privateMode,
        systemPrompt,
        temperature,
        maxTokens,
        setMessages,
        addMessage,
        updateMessage,
        setConversationId,
        removeMessage,
        onComplete,
        onError,
    ]);

    return {
        // State
        messages,
        input,
        isLoading,
        isHistoryLoading,
        error,
        conversationId,

        // Actions
        handleInputChange,
        handleSubmit,
        handleStop,
        clearMessages,
        loadConversation,
        regenerateLastAnswer,
        editMessage,
        setInput,
        setMessages,
    };
}
