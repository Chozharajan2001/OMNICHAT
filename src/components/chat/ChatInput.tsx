// src/components/chat/ChatInput.tsx
// ────────────────────────────────────────────────────────────────
// Chat input form with send/stop buttons.
// ────────────────────────────────────────────────────────────────

"use client";

import { Send, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface ChatInputProps {
    value: string;
    isLoading: boolean;
    sendWithEnter?: boolean;
    onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
    onSubmit: (e?: React.FormEvent) => void;
    onStop: () => void;
    disabled?: boolean;
}

export function ChatInput({
    value,
    isLoading,
    sendWithEnter = true,
    onChange,
    onSubmit,
    onStop,
    disabled,
}: ChatInputProps) {
    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        const shouldSubmit =
            sendWithEnter
                ? e.key === "Enter" && !e.shiftKey
                : e.key === "Enter" && (e.metaKey || e.ctrlKey);

        if (shouldSubmit) {
            e.preventDefault();
            onSubmit();
        }
    };

    return (
        <form onSubmit={onSubmit} className="pt-4" aria-label="Chat input form">
            <div className="glass-panel mx-auto max-w-4xl rounded-[2rem] border border-border/70 p-3 shadow-[0_20px_80px_rgba(0,0,0,0.16)]">
                <div className="flex flex-col gap-3 sm:flex-row">
                    <div className="relative flex-1">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1">
                            <span className="section-kicker">Prompt composer</span>
                            <span className="text-xs text-muted-foreground">
                                {isLoading
                                    ? "Stop this reply to send the next one"
                                    : sendWithEnter
                                        ? "Enter to send"
                                        : "Ctrl/Cmd+Enter to send"}
                            </span>
                        </div>
                        {/* A real label, visually hidden: an aria-label on a
                            multiline control gives no label activation and is
                            dropped by some voice-control grammars. */}
                        <label htmlFor="chat-composer" className="sr-only">
                            Type your message
                        </label>
                        {/* The composer stays editable while a reply streams:
                            disabling it made people wait to draft the next
                            message, and any selection or IME composition was
                            lost. Sending is still withheld for the turn (the
                            hook ignores submit while loading), and the hint
                            above says so rather than eating Enter silently. */}
                        <Textarea
                            id="chat-composer"
                            value={value}
                            onChange={onChange}
                            onKeyDown={handleKeyDown}
                            placeholder="Ask anything, compare models, or shape the reply with your own voice."
                            disabled={disabled}
                            className={cn(
                                // 104px, not 68px: the placeholder needs three
                                // lines at 320px, and the shorter box cut the
                                // last line off mid-word. The extra 8px keeps a
                                // fourth line from being clipped.
                                "min-h-[104px] max-h-[220px] resize-none rounded-[1.5rem] border-0 bg-transparent px-4 py-3 text-base shadow-none",
                                "sm:min-h-[108px] sm:py-4",
                                "focus-visible:ring-0 focus-visible:ring-offset-0"
                            )}
                            rows={2}
                        />
                    </div>

                    {isLoading ? (
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={onStop}
                            aria-label="Stop generating response"
                            className="h-12 w-full shrink-0 rounded-2xl sm:mt-auto sm:h-14 sm:w-14 sm:rounded-full"
                        >
                            <Square className="h-4 w-4" />
                            {/* On a phone the button is a full-width bar, and a
                                bar with an icon alone reads as a slab. */}
                            <span className="sm:hidden">Stop</span>
                        </Button>
                    ) : (
                        <Button
                            type="submit"
                            disabled={!value.trim() || disabled}
                            aria-label="Send message"
                            className="h-12 w-full shrink-0 rounded-2xl shadow-[0_16px_30px_var(--shadow-primary)] sm:mt-auto sm:h-14 sm:w-14 sm:rounded-full"
                        >
                            <Send className="h-4 w-4" />
                            {/* On a phone the button is a full-width bar, and a
                                bar with an icon alone reads as a slab. */}
                            <span className="sm:hidden">Send</span>
                        </Button>
                    )}
                </div>
            </div>
        </form>
    );
}
