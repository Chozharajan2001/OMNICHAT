"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ArrowDown } from "lucide-react";
import { MessageBubble } from "./MessageBubble";
import { Skeleton } from "@/components/ui/skeleton";
import { useChatStore, type MessagePageInfo } from "@/stores/chat-store";
import { usePersonalizationStore } from "@/stores/personalization-store";
import { useToast } from "@/stores/toast-store";
import { DEFAULT_WELCOME_MESSAGE } from "@/lib/constants";
import { groupByDay } from "@/lib/message-dates";
import { setMessageBookmark } from "@/lib/transcript";

interface Message {
    id: string;
    role: "system" | "user" | "assistant";
    content: string;
    tokenCount?: number;
    createdAt?: string;
    bookmarkedAt?: string | null;
}

interface MessageListProps {
    messages: Message[];
    isLoading?: boolean;
    isInitialLoading?: boolean;
    showTokenCount?: boolean;
    onLoadOlder: () => Promise<void>;
    /** Ask the question behind the last answer again. */
    onRegenerate?: () => void;
    /** Edit a question and ask it again. */
    onEdit?: (messageId: string, content: string) => void;
}

interface BubbleOptions {
    isLoading: boolean;
    showTokenCount: boolean;
    density: "comfortable" | "compact";
    onRegenerate?: () => void;
    onEdit?: (messageId: string, content: string) => void;
    onToggleBookmark?: (messageId: string, bookmarked: boolean) => void;
}

/**
 * What one bubble may do. Module scope: the map callback had no room left,
 * and the rules -- only the last answer can be asked again, only a question
 * can be edited -- belong to the value, not to the rendering.
 */
function bubbleProps(
    message: Message,
    index: number,
    messages: Message[],
    options: BubbleOptions
) {
    const isLast = index === messages.length - 1;
    const isLastAnswer = !messages.slice(index + 1).some((m) => m.role === "assistant");
    return {
        messageId: message.id,
        role: message.role,
        content: message.content,
        tokenCount: message.tokenCount,
        bookmarked: !!message.bookmarkedAt,
        showTokenCount: options.showTokenCount,
        density: options.density,
        isStreaming: options.isLoading && isLast && message.role === "assistant",
        onRegenerate:
            message.role === "assistant" && isLastAnswer ? options.onRegenerate : undefined,
        // The bubble only knows the text it edits; which question that text
        // belongs to is decided here, where the message is in hand.
        onEdit:
            message.role === "user"
                ? (content: string) => options.onEdit?.(message.id, content)
                : undefined,
        onToggleBookmark: options.onToggleBookmark,
    };
}

// One message. Its own component so the grouped list does not carry the
// per-message markup, and so the row can be skipped by the browser when it
// is off screen.
function MessageRow({
    message,
    index,
    messages,
    options,
}: {
    message: Message;
    index: number;
    messages: Message[];
    options: BubbleOptions;
}) {
    return (
        <div data-message-id={message.id} className="transcript-row">
            <MessageBubble {...bubbleProps(message, index, messages, options)} />
        </div>
    );
}

// The heading of one day. It sticks to the top of the transcript while the
// reader is inside that day.
function DaySeparator({ label }: { label: string }) {
    return (
        <div className="sticky top-0 z-10 flex justify-center bg-background/80 py-2 backdrop-blur-md">
            <span className="rounded-full border border-border/70 bg-background/90 px-3 py-1 text-xs text-muted-foreground">
                {label}
            </span>
        </div>
    );
}

/**
 * The bookmark toggle. Its own hook so the transcript component does not
 * spend any of its own branch budget on the failure path.
 */
function useBookmarkToggle() {
    const { success, error: toastError } = useToast();

    return useCallback(
        async (messageId: string, bookmarked: boolean) => {
            try {
                await setMessageBookmark(messageId, bookmarked);
                success(bookmarked ? "Message bookmarked" : "Bookmark removed");
            } catch (cause) {
                toastError(
                    "Bookmark failed",
                    cause instanceof Error ? cause.message : undefined
                );
            }
        },
        [success, toastError]
    );
}

/**
 * Scroll to the message the reader asked for. The target arrives with the
 * window that is loaded around it, so the effect waits for the messages as
 * well as for the target.
 */
function useJumpToMessage(
    scrollRef: RefObject<HTMLDivElement | null>,
    messages: Message[]
) {
    const jumpTargetId = useChatStore((state) => state.jumpTargetId);
    const setJumpTargetId = useChatStore((state) => state.setJumpTargetId);

    useEffect(() => {
        if (!jumpTargetId) return;
        const element = scrollRef.current?.querySelector(
            `[data-message-id="${jumpTargetId}"]`
        );
        element?.scrollIntoView({ behavior: "smooth", block: "center" });
        setJumpTargetId(null);
    }, [jumpTargetId, messages, scrollRef, setJumpTargetId]);
}

// Its own component because MessageList spent its branch budget on rendering
// states. It owns the button, the loading flag, and the scroll anchor: older
// windows land above the visible transcript, and without anchoring the prepend
// pushes everything down and the reader loses their place.
function OlderMessagesPager({ page, scrollRef, onBeginLoad, onLoadOlder }: {
    page: MessagePageInfo | null;
    scrollRef: RefObject<HTMLDivElement | null>;
    onBeginLoad: () => void;
    onLoadOlder: () => Promise<void>;
}) {
    const [loading, setLoading] = useState(false);
    if (!page?.hasMorePrev) return null;

    const handleLoad = async () => {
        const el = scrollRef.current;
        const prevHeight = el?.scrollHeight ?? 0;
        const prevTop = el?.scrollTop ?? 0;
        onBeginLoad();
        setLoading(true);
        try {
            await onLoadOlder();
        } finally {
            setLoading(false);
        }
        requestAnimationFrame(() => {
            const next = scrollRef.current;
            if (next) next.scrollTop = prevTop + (next.scrollHeight - prevHeight);
        });
    };

    return (
        <div className="flex justify-center px-4 pb-1 pt-3">
            <button
                type="button"
                onClick={() => void handleLoad()}
                disabled={loading}
                className="rounded-full border border-border/70 bg-background/40 px-4 py-2 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:cursor-wait disabled:opacity-60"
            >
                {loading ? "Loading older messages..." : "Load older messages"}
            </button>
        </div>
    );
}

// Within this many pixels of the bottom the reader is still "at the end", so
// new content keeps pulling them along.
const STICK_THRESHOLD_PX = 80;

function JumpToLatest({ visible, onClick }: { visible: boolean; onClick: () => void }) {
    if (!visible) return null;
    return (
        <button
            type="button"
            onClick={onClick}
            className="glass-panel absolute bottom-4 left-1/2 flex h-11 -translate-x-1/2 items-center gap-2 rounded-full border border-border/70 px-4 text-sm shadow-[0_16px_40px_rgba(0,0,0,0.18)]"
        >
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
            Jump to latest
        </button>
    );
}

function MessageSkeleton() {
    return (
        <div className="flex gap-3 px-4 py-3">
            <Skeleton className="h-8 w-8 rounded-full flex-shrink-0" />
            <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
            </div>
        </div>
    );
}

// Module scope: MessageList's own branches are all spent, and a read-time
// fallback belongs to the value, not to the component.
function greetingFor(saved: string): string {
    return saved || DEFAULT_WELCOME_MESSAGE;
}

export function MessageList({
    messages,
    isLoading,
    isInitialLoading,
    showTokenCount = false,
    onLoadOlder,
    onRegenerate,
    onEdit,
}: MessageListProps) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const stickToBottom = useRef(true);
    const [awayFromBottom, setAwayFromBottom] = useState(false);
    const chatDensity = usePersonalizationStore((state) => state.chatDensity);
    // The window lives in the store: selecting it here adds no branches to
    // this component, and the pager alone decides whether it shows.
    const page = useChatStore((state) => state.page);
    // An empty greeting is the user's own saved value; the default sentence is
    // applied here at read time instead of being written back into storage.
    const welcomeMessage = usePersonalizationStore((state) => greetingFor(state.welcomeMessage));
    const groups = useMemo(() => groupByDay(messages), [messages]);
    const onToggleBookmark = useBookmarkToggle();
    // Reading history un-sticks the transcript so a reply streaming in below
    // does not yank the reader back down mid-answer.
    const stopSticking = useCallback(() => {
        stickToBottom.current = false;
        setAwayFromBottom(true);
    }, []);

    useJumpToMessage(scrollRef, messages);

    const scrollToLatest = useCallback(() => {
        const el = scrollRef.current;
        if (!el) return;
        el.scrollTop = el.scrollHeight;
        stickToBottom.current = true;
        setAwayFromBottom(false);
    }, []);

    // Only while the reader is at the end. This used to jump to the bottom on
    // every message change, which yanked anyone who scrolled up back down on
    // each streamed token, so history could not be read while an answer ran.
    useEffect(() => {
        if (stickToBottom.current) scrollToLatest();
    }, [messages, scrollToLatest]);

    function handleScroll() {
        const el = scrollRef.current;
        if (!el) return;
        const away = el.scrollHeight - el.scrollTop - el.clientHeight > STICK_THRESHOLD_PX;
        stickToBottom.current = !away;
        setAwayFromBottom(away);
    }

    // Show skeleton during initial load
    if (isInitialLoading) {
        return (
            <div className="h-full rounded-[2rem] border border-border/60 bg-background/20">
                <div className="space-y-1 p-4">
                    <MessageSkeleton />
                    <MessageSkeleton />
                    <MessageSkeleton />
                    <MessageSkeleton />
                </div>
            </div>
        );
    }

    if (messages.length === 0) {
        return (
            <div
                className="h-full overflow-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                tabIndex={0}
                aria-label="Welcome panel"
            >
                <div className="flex min-h-full flex-col items-center justify-center px-4 py-6 text-center sm:px-6 sm:py-12">
                    <div className="glass-panel max-w-4xl rounded-[2rem] border border-border/70 px-5 py-8 sm:px-8 sm:py-12 shadow-[0_28px_120px_rgba(0,0,0,0.24)]">
                        <div className="section-kicker mb-4">Personal workspace</div>
                        <h2 className="section-title mb-4">
                            Shape one assistant desk for every model you use.
                        </h2>
                        <p className="mx-auto max-w-2xl text-sm leading-7 text-muted-foreground md:text-base">
                            {welcomeMessage}
                        </p>
                        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground">
                            <span className="rounded-full border border-border/70 bg-background/40 px-4 py-2">
                                BYOK encrypted
                            </span>
                            <span className="rounded-full border border-border/70 bg-background/40 px-4 py-2">
                                Conversation memory
                            </span>
                            <span className="rounded-full border border-border/70 bg-background/40 px-4 py-2">
                                Personal defaults
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="relative h-full">
            <div
                ref={scrollRef}
                onScroll={handleScroll}
                role="log"
                aria-live="polite"
                aria-label="Chat messages"
                tabIndex={0}
                className="chat-scroll h-full overflow-y-auto rounded-[2rem] border border-border/60 bg-background/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
                <div className={chatDensity === "compact" ? "flex flex-col py-3" : "flex flex-col py-4"}>
                    <OlderMessagesPager
                        page={page}
                        scrollRef={scrollRef}
                        onBeginLoad={stopSticking}
                        onLoadOlder={onLoadOlder}
                    />
                    {groups.map((group) => (
                        <div key={group.key || "undated"}>
                            {group.label ? <DaySeparator label={group.label} /> : null}
                            {group.items.map((item) => (
                                <MessageRow
                                    key={item.message.id || `msg-${item.index}`}
                                    message={item.message}
                                    index={item.index}
                                    messages={messages}
                                    options={{
                                        isLoading: !!isLoading,
                                        showTokenCount,
                                        density: chatDensity,
                                        onRegenerate,
                                        onEdit,
                                        onToggleBookmark,
                                    }}
                                />
                            ))}
                        </div>
                    ))}
                </div>
            </div>

            <JumpToLatest visible={awayFromBottom} onClick={scrollToLatest} />
        </div>
    );
}
