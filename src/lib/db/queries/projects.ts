import { prisma } from "@/lib/db/prisma";
import type { Project } from "@prisma/client";

/** The caller already has a project with this exact name. */
export class DuplicateProjectNameError extends Error {
    constructor() {
        super("A project with this name already exists");
        this.name = "DuplicateProjectNameError";
    }
}

// Measured on the SQLite path: the @@unique([userId, name]) pair raises
// P2002 with meta.modelName "Project". Matching on code and model rather than
// on the driver's constraint fields, because those are engine-specific.
function isProjectNameClash(error: unknown): boolean {
    return (
        typeof error === "object"
        && error !== null
        && (error as { code?: unknown }).code === "P2002"
        && (error as { meta?: { modelName?: unknown } }).meta?.modelName === "Project"
    );
}

export async function getProjects(userId: string) {
    return await prisma.project.findMany({
        where: { userId },
        // The manual order first: position is what the user set by moving a
        // project, and createdAt only breaks the ties of the rows that were
        // created before the column existed (all of them sit on 0).
        orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        include: {
            _count: {
                select: {
                    conversations: {
                        where: {
                            archivedAt: null,
                        },
                    },
                },
            },
        },
    });
}

function asProjectNameClash(error: unknown): unknown {
    return isProjectNameClash(error) ? new DuplicateProjectNameError() : error;
}

/**
 * The position a new project takes: one past the highest position the user
 * already has, or 0 when they have none. Its own function so createProject
 * stays a single write with no branches of its own.
 */
async function nextPositionFor(userId: string): Promise<number> {
    const last = await prisma.project.findFirst({
        where: { userId },
        orderBy: { position: "desc" },
        select: { position: true },
    });
    return last ? last.position + 1 : 0;
}

export async function createProject(userId: string, name: string, color?: string): Promise<Project> {
    // A new project lands at the end of the manual order.
    const position = await nextPositionFor(userId);
    // The constraint is the guard, not an exists-then-create pre-check: that
    // pair still loses the race and answers with a 500.
    return await prisma.project
        .create({ data: { userId, name, color, position } })
        .catch((error: unknown) => {
            throw asProjectNameClash(error);
        });
}

/** One step up or down in the manual order. */
export type ProjectOrder = "up" | "down";

/**
 * Move a project one step in the user's manual order and return the list in
 * its new order.
 *
 * The whole order is written out on every move instead of swapping two
 * numbers: projects created before the position column existed all sit on 0,
 * so swapping two equal positions would change nothing and the move would
 * silently do nothing. Writing 0..n-1 also normalizes those rows once, and
 * every move after that is a no-op for them.
 */
export async function moveProject(
    userId: string,
    projectId: string,
    direction: ProjectOrder
) {
    const ordered = await prisma.project.findMany({
        where: { userId },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        select: { id: true },
    });

    const index = ordered.findIndex((project) => project.id === projectId);
    if (index < 0) {
        // Not this user's project, or no project at all: the same answer as
        // every other per-id route.
        throw new Error("Project not found or access denied");
    }

    const target = direction === "up" ? index - 1 : index + 1;
    if (target >= 0 && target < ordered.length) {
        const ids = ordered.map((project) => project.id);
        const moved = ids.splice(index, 1)[0];
        ids.splice(target, 0, moved);
        await prisma.$transaction(
            ids.map((id, position) =>
                prisma.project.update({ where: { id }, data: { position } })
            )
        );
    }
    // Already at an end: the list comes back unchanged. The move buttons are
    // disabled there, so this only answers a stale client.

    return await getProjects(userId);
}

export async function updateProject(
    userId: string,
    projectId: string,
    data: { name?: string; color?: string }
): Promise<Project> {
    const project = await prisma.project.findUnique({
        where: { id: projectId },
    });

    if (!project || project.userId !== userId) {
        throw new Error("Project not found or access denied");
    }

    // Same race-safe pair guard as createProject: the constraint decides.
    return await prisma.project
        .update({ where: { id: projectId }, data })
        .catch((error: unknown) => {
            throw asProjectNameClash(error);
        });
}

export async function deleteProject(userId: string, projectId: string): Promise<void> {    const project = await prisma.project.findUnique({
        where: { id: projectId },
    });

    if (!project || project.userId !== userId) {
        throw new Error("Project not found or access denied");
    }

    await prisma.project.delete({
        where: { id: projectId },
    });
}
