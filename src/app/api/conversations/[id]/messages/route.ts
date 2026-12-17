// src/app/api/conversations/[id]/messages/route.ts
// ────────────────────────────────────────────────────────────────
// A conversation's transcript.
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
import { deleteMessagesFrom } from "@/lib/db/queries/conversations";

const truncateQuerySchema = z.object({
    fromMessageId: z.string().cuid(),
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
    if (
        error instanceof Error &&
        (error.message === "Conversation not found or access denied" ||
            error.message === "Message not found")
    ) {
        return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }
    return null;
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
