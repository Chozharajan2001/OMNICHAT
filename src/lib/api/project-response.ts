import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { DuplicateProjectNameError } from "@/lib/db/queries/projects";

/**
 * The failure answers for a project write, in one place. Both project routes
 * need the same mapping, and the per-id route had no branch budget left for
 * a second copy of it.
 */
export function projectWriteErrorResponse(error: unknown): NextResponse | null {
    if (error instanceof DuplicateProjectNameError) {
        // Documented under 400: the (userId, name) pair is already taken. As a
        // 500 it read as a server fault, and the sidebar offered no retry path.
        return NextResponse.json(
            {
                error: error.message,
                details: [{ code: "custom", path: ["name"], message: error.message }],
            },
            { status: 400 }
        );
    }
    if (error instanceof ZodError) {
        return NextResponse.json(
            { error: "Invalid request", details: error.issues },
            { status: 400 }
        );
    }
    if (error instanceof Error && error.message === "Project not found or access denied") {
        return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    return null;
}
