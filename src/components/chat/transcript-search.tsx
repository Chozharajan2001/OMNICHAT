"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Bookmark, Search } from "lucide-react";
import { jumpToMessage, searchTranscript } from "@/lib/transcript";
import type { Message } from "@/stores/chat-store";
import { useToast } from "@/stores/toast-store";
import { cn } from "@/lib/utils";

type SearchTab = "search" | "bookmarks";

const PAGE_SIZE = 20;

function snippetOf(message: Message): string {
    const content = message.content.replace(/\s+/g, " ").trim();
    return content.length > 160 ? `${content.slice(0, 160)}…` : content;
}

function resultTime(iso?: string): string {
    if (!iso) return "";
    const date = new Date(iso);
    return Number.isNaN(date.getTime())
        ? ""
        : date.toLocaleString(undefined, {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
        });
}

interface TranscriptSearchProps {
    open: boolean;
    onClose: () => void;
}

/**
 * Search this conversation, and list the messages the user bookmarked.
 *
 * Both lists are pages of the server's answer, not the whole transcript: a
 * thread of thousands of messages is searched a screen at a time. Choosing a
 * result opens the window around that message and puts the reader on it.
 */
export function TranscriptSearch({ open, onClose }: TranscriptSearchProps) {
    const { error: toastError } = useToast();
    const [tab, setTab] = useState<SearchTab>("search");
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<Message[]>([]);
    const [cursor, setCursor] = useState<string | null>(null);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(false);

    const runSearch = async (options: {
        query?: string;
        bookmarkedOnly?: boolean;
        cursor?: string;
        append?: boolean;
    }) => {
        setLoading(true);
        try {
            const page = await searchTranscript({
                query: options.query,
                bookmarkedOnly: options.bookmarkedOnly,
                cursor: options.cursor,
                limit: PAGE_SIZE,
            });
            setResults((current) => (options.append ? [...current, ...page.messages] : page.messages));
            setCursor(page.nextCursor);
            setHasMore(page.hasMore);
        } catch (cause) {
            toastError(
                "Search failed",
                cause instanceof Error ? cause.message : undefined
            );
        } finally {
            setLoading(false);
        }
    };

    const handleTab = (next: SearchTab) => {
        setTab(next);
        setResults([]);
        setCursor(null);
        setHasMore(false);
        if (next === "bookmarks") {
            void runSearch({ bookmarkedOnly: true });
        }
    };

    const handleJump = async (message: Message) => {
        try {
            await jumpToMessage(message.id);
            onClose();
        } catch (cause) {
            toastError(
                "Could not open that message",
                cause instanceof Error ? cause.message : undefined
            );
        }
    };

    return (
        <Modal
            open={open}
            title="This conversation"
            onClose={onClose}
            showCloseButton
            className="max-w-2xl"
        >
            <div className="space-y-4">
                <div className="flex gap-2">
                    <Button
                        variant={tab === "search" ? "default" : "ghost"}
                        size="sm"
                        className="rounded-full"
                        onClick={() => handleTab("search")}
                    >
                        <Search className="h-3.5 w-3.5" />
                        Search
                    </Button>
                    <Button
                        variant={tab === "bookmarks" ? "default" : "ghost"}
                        size="sm"
                        className="rounded-full"
                        onClick={() => handleTab("bookmarks")}
                    >
                        <Bookmark className="h-3.5 w-3.5" />
                        Bookmarks
                    </Button>
                </div>

                {tab === "search" ? (
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            void runSearch({ query });
                        }}
                        className="flex gap-2"
                    >
                        <Input
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="Find in this conversation"
                            aria-label="Find in this conversation"
                            className="h-11 rounded-xl"
                        />
                        <Button type="submit" className="rounded-full" disabled={loading}>
                            Search
                        </Button>
                    </form>
                ) : null}

                {results.length === 0 && !loading ? (
                    <div className="rounded-2xl border border-dashed border-border/70 bg-background/20 p-4 text-sm text-muted-foreground">
                        {tab === "bookmarks"
                            ? "No bookmarked messages in this conversation yet."
                            : "Nothing found yet. Search for a word from the thread."}
                    </div>
                ) : null}

                <ul className="max-h-[50vh] space-y-2 overflow-y-auto">
                    {results.map((message) => (
                        <li key={message.id}>
                            <button
                                type="button"
                                onClick={() => void handleJump(message)}
                                className={cn(
                                    "w-full rounded-2xl border border-border/70 bg-background/30 px-4 py-3 text-left transition-colors",
                                    "hover:border-primary/30 hover:bg-primary/8"
                                )}
                            >
                                <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                                    <span className="font-medium text-foreground">
                                        {message.role === "user" ? "You" : "Assistant"}
                                    </span>
                                    <span>{resultTime(message.createdAt)}</span>
                                    {message.bookmarkedAt ? (
                                        <Bookmark className="h-3 w-3 fill-current text-primary" />
                                    ) : null}
                                </div>
                                <div className="line-clamp-3 text-sm">{snippetOf(message)}</div>
                            </button>
                        </li>
                    ))}
                </ul>

                {hasMore && cursor ? (
                    <Button
                        variant="outline"
                        className="w-full rounded-full"
                        disabled={loading}
                        onClick={() =>
                            void runSearch({
                                query: tab === "search" ? query : undefined,
                                bookmarkedOnly: tab === "bookmarks",
                                cursor,
                                append: true,
                            })
                        }
                    >
                        {loading ? "Loading..." : "Load more"}
                    </Button>
                ) : null}
            </div>
        </Modal>
    );
}
