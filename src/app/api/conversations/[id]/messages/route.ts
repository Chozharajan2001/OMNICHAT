// src/app/api/conversations/[id]/messages/route.ts
// ────────────────────────────────────────────────────────────────
// A conversation's transcript.
// GET: search the transcript, or list the messages the user bookmarked.
// PATCH: mark or unmark one message.
// DELETE: drop one message and everything that followed it.
//
// Editing a question means the old question and the answers it produced are
// no longer part of the thread: the edited question is asked again against the
// same earlier history, not on top of the replaced turn.
// ────────────────────────────────────────────────────────────────

import { NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { getServerSession } from "@/lib/auth/session";
import { guardMutationRequest } from "@/lib/api/csrf";
import { routeTimer } from "@/lib/api/observe";
import {
    deleteMessagesFrom,
    getMessageWindowAround,
    searchConversationMessages,
    setMessageBookmark,
} from "@/lib/db/queries/conversations";

const truncateQuerySchema = z.object({
    fromMessageId: z.string().cuid(),
});

const searchQuerySchema = z.object({
    query: z.string().max(200).optional(),
    bookmarked: z.enum(["true", "false"]).optional(),
    // Cut the window around this message instead of searching: the jump
    // target may sit far outside the loaded window.
    around: z.string().cuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    cursor: z.string().cuid().optional(),
});

const bookmarkSchema = z.object({
    messageId: z.string().cuid(),
    bookmarked: z.boolean(),
});

/**
 * The failure answers for the transcript routes, in one place. A message of
 * another conversation and a conversation of another user are the same answer
 * to the caller: nothing here is theirs.
 */
function messagesErrorResponse(error: unknown): NextResponse | null {
    if (error instanceof ZodError) {
        return NextResponse.json(
            { error: "Invalid request", details: error.issues },
            { status: 400 }
        );
    }
    if (error instanceof Error && error.message === "Invalid message cursor") {
        return NextResponse.json({ error: "Invalid message cursor" }, { status: 400 });
    }
    if (
        error instanceof Error &&
        (error.message === "Conversation not found or access denied" ||
            error.message === "Message not found")
    ) {
        return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }
    return null;
}

export async function GET(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const done = routeTimer("GET", "/api/conversations/[id]/messages");
    try {
        const session = await getServerSession();
        if (!session?.user?.id) {
            done(401);
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { id } = await params;
        const raw = Object.fromEntries(new URL(req.url).searchParams);
        const { query, bookmarked, around, limit, cursor } = searchQuerySchema.parse(raw);

        if (around) {
            const window = await getMessageWindowAround(
                id,
                session.user.id,
                around,
                limit
            );
            done(200);
            return NextResponse.json(window);
        }

        const page = await searchConversationMessages(id, session.user.id, {
            query,
            bookmarkedOnly: bookmarked === "true",
            limit,
            cursor,
        });

        done(200);
        return NextResponse.json(page);
    } catch (error: unknown) {
        console.error("Failed to search conversation messages:", error);
        const handled = messagesErrorResponse(error);
        if (handled) {
            done(handled.status);
            return handled;
        }
        done(500);
        return NextResponse.json(
            { error: "Failed to search conversation messages" },
            { status: 500 }
        );
    }
}

export async function PATCH(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const done = routeTimer("PATCH", "/api/conversations/[id]/messages");
    const rejection = guardMutationRequest(req);
    if (rejection) {
        done(rejection.status);
        return rejection;
    }

    try {
        const session = await getServerSession();
        if (!session?.user?.id) {
            done(401);
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { id } = await params;
        const { messageId, bookmarked } = bookmarkSchema.parse(await req.json());
        const message = await setMessageBookmark(
            id,
            session.user.id,
            messageId,
            bookmarked
        );

        done(200);
        return NextResponse.json({ message });
    } catch (error: unknown) {
        console.error("Failed to bookmark conversation message:", error);
        const handled = messagesErrorResponse(error);
        if (handled) {
            done(handled.status);
            return handled;
        }
        done(500);
        return NextResponse.json(
            { error: "Failed to bookmark conversation message" },
            { status: 500 }
        );
    }
}

export async function DELETE(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const done = routeTimer("DELETE", "/api/conversations/[id]/messages");
    const rejection = guardMutationRequest(req);
    if (rejection) {
        done(rejection.status);
        return rejection;
    }

    try {
        const session = await getServerSession();
        if (!session?.user?.id) {
            done(401);
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { id } = await params;
        const { fromMessageId } = truncateQuerySchema.parse(
            Object.fromEntries(new URL(req.url).searchParams)
        );

        const deletedCount = await deleteMessagesFrom(id, session.user.id, fromMessageId);
        done(200);
        return NextResponse.json({ success: true, deletedCount });
    } catch (error: unknown) {
        console.error("Failed to truncate conversation:", error);
        const handled = messagesErrorResponse(error);
        if (handled) {
            done(handled.status);
            return handled;
        }
        done(500);
        return NextResponse.json(
            { error: "Failed to truncate conversation" },
            { status: 500 }
        );
    }
}
