"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Search } from "lucide-react";
import { TranscriptSearch } from "./transcript-search";

/**
 * The button that opens the transcript search. Its own component so the
 * chat headers do not each own the open state.
 */
export function TranscriptSearchButton() {
    const [open, setOpen] = useState(false);

    return (
        <>
            <Button
                variant="ghost"
                size="icon"
                onClick={() => setOpen(true)}
                aria-label="Search this conversation"
                className="h-11 w-11 shrink-0 rounded-full border border-border/70 bg-background/40"
            >
                <Search className="h-4 w-4" />
            </Button>
            <TranscriptSearch open={open} onClose={() => setOpen(false)} />
        </>
    );
}
