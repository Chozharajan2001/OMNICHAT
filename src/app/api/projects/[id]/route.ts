import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/session";
import { guardMutationRequest } from "@/lib/api/csrf";
import { routeTimer } from "@/lib/api/observe";
import { projectWriteErrorResponse } from "@/lib/api/project-response";
import { deleteProject, moveProject, updateProject } from "@/lib/db/queries/projects";
import { z } from "zod";

const updateProjectSchema = z
    .object({
        name: z.string().min(1).max(80).optional(),
        color: z.string().max(20).optional(),
        // A move is an update of the project too: it asks the server to put
        // it one step up or down in the manual order.
        direction: z.enum(["up", "down"]).optional(),
    })
    .refine(
        (body) =>
            body.name !== undefined ||
            body.color !== undefined ||
            body.direction !== undefined,
        { message: "Provide name, color or direction" }
    );

export async function PATCH(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const done = routeTimer("PATCH", "/api/projects/[id]");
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
        const body = await req.json();
        // At least one field: an empty object is a caller bug, not a no-op.
        const { name, color, direction } = updateProjectSchema.parse(body);

        if (direction) {
            // The whole list comes back in its new order, so the client can
            // redraw the rows without a second round trip.
            const projects = await moveProject(session.user.id, id, direction);
            done(200);
            return NextResponse.json({ projects });
        }

        const project = await updateProject(session.user.id, id, { name, color });
        done(200);
        return NextResponse.json({ project });
    } catch (error: unknown) {
        const handled = projectWriteErrorResponse(error);
        if (handled) {
            done(handled.status);
            return handled;
        }
        console.error("Failed to update project:", error);
        done(500);
        return NextResponse.json(
            { error: "Failed to update project" },
            { status: 500 }
        );
    }
}

export async function DELETE(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const done = routeTimer("DELETE", "/api/projects/[id]");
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
        await deleteProject(session.user.id, id);

        done(200);
        return NextResponse.json({ success: true });
    } catch (error: unknown) {
        const handled = projectWriteErrorResponse(error);
        if (handled) {
            done(handled.status);
            return handled;
        }
        console.error("Failed to delete project:", error);
        done(500);
        return NextResponse.json(
            { error: "Failed to delete project" },
            { status: 500 }
        );
    }
}
