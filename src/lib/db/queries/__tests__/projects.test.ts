import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
    project: {
        create: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
    },
    $transaction: vi.fn(),
}));

vi.mock("@/lib/db/prisma", () => ({ prisma: mockPrisma }));

import {
    createProject,
    DuplicateProjectNameError,
    getProjects,
    moveProject,
    updateProject,
} from "../projects";

// Measured against the SQLite database with the driver adapter: creating a
// second project with the same (userId, name) rejects with P2002 and
// meta.modelName "Project". The names are exact-match, so "Alpha" and "alpha"
// are two projects.
function prismaKnownRequestError(code: string, meta: unknown) {
    const error = new Error("Prisma known request");
    Object.assign(error, { code, meta });
    return error;
}

beforeEach(() => {
    // resetAllMocks, not clearAllMocks: the one-shot queues below must not
    // leak from one test into the next.
    vi.resetAllMocks();
    // The default world: the caller has no projects yet, so the next position
    // is 0 and the list is empty.
    mockPrisma.project.findFirst.mockResolvedValue(null);
    mockPrisma.project.findMany.mockResolvedValue([]);
    mockPrisma.$transaction.mockImplementation((operations) => Promise.all(operations));
});

describe("createProject duplicate name (3.4)", () => {
    it("turns the unique-pair rejection into a domain error", async () => {
        mockPrisma.project.create.mockRejectedValueOnce(
            prismaKnownRequestError("P2002", { modelName: "Project" })
        );

        await expect(createProject("user-1", "Alpha")).rejects.toBeInstanceOf(DuplicateProjectNameError);
    });

    it("leaves an unrelated P2002 alone", async () => {
        const other = prismaKnownRequestError("P2002", { modelName: "Conversation" });
        mockPrisma.project.create.mockRejectedValueOnce(other);

        await expect(createProject("user-1", "Alpha")).rejects.toBe(other);
    });

    it("rethrows anything that is not a constraint violation", async () => {
        const outage = new Error("database unreachable");
        mockPrisma.project.create.mockRejectedValueOnce(outage);

        await expect(createProject("user-1", "Alpha")).rejects.toBe(outage);
    });

    it("passes a successful create straight through", async () => {
        const created = { id: "p1", userId: "user-1", name: "Alpha" };
        mockPrisma.project.create.mockResolvedValueOnce(created);

        await expect(createProject("user-1", "Alpha")).resolves.toBe(created);
    });
});

describe("updateProject rename (D3)", () => {
    const owned = { id: "p1", userId: "user-1", name: "Alpha", color: null };

    it("updates a project the caller owns", async () => {
        const updated = { ...owned, name: "Beta" };
        mockPrisma.project.findUnique.mockResolvedValueOnce(owned);
        mockPrisma.project.update.mockResolvedValueOnce(updated);

        await expect(updateProject("user-1", "p1", { name: "Beta" })).resolves.toBe(updated);
        expect(mockPrisma.project.update).toHaveBeenCalledWith({
            where: { id: "p1" },
            data: { name: "Beta" },
        });
    });

    it("refuses another user's project without touching update", async () => {
        mockPrisma.project.findUnique.mockResolvedValueOnce({ ...owned, userId: "user-2" });

        await expect(updateProject("user-1", "p1", { name: "Beta" })).rejects.toThrow(
            "Project not found or access denied"
        );
        expect(mockPrisma.project.update).not.toHaveBeenCalled();
    });

    it("turns a rename clash into a domain error", async () => {
        mockPrisma.project.findUnique.mockResolvedValueOnce(owned);
        mockPrisma.project.update.mockRejectedValueOnce(
            prismaKnownRequestError("P2002", { modelName: "Project" })
        );

        await expect(updateProject("user-1", "p1", { name: "Alpha" })).rejects.toBeInstanceOf(
            DuplicateProjectNameError
        );
    });
});

describe("getProjects order (C3)", () => {
    it("orders by the manual position first, with the pre-position rows behind it", async () => {
        await getProjects("user-1");

        expect(mockPrisma.project.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { userId: "user-1" },
                orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }],
            })
        );
    });
});

describe("createProject position (C3)", () => {
    it("puts a new project after the highest one the user already has", async () => {
        mockPrisma.project.findFirst.mockResolvedValueOnce({ position: 3 });
        mockPrisma.project.create.mockResolvedValueOnce({ id: "p1" });

        await createProject("user-1", "Alpha", "#ff0000");

        expect(mockPrisma.project.create).toHaveBeenCalledWith({
            data: { userId: "user-1", name: "Alpha", color: "#ff0000", position: 4 },
        });
    });

    it("starts the order at 0 for the user's first project", async () => {
        mockPrisma.project.findFirst.mockResolvedValueOnce(null);
        mockPrisma.project.create.mockResolvedValueOnce({ id: "p1" });

        await createProject("user-1", "Alpha");

        expect(mockPrisma.project.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ position: 0 }),
            })
        );
    });
});

describe("moveProject (C3)", () => {
    const ordered = [{ id: "p1" }, { id: "p2" }, { id: "p3" }];

    // Every position is written out on each move, so the test reads the
    // writes themselves rather than the order the list comes back in.
    function trackWrites() {
        const writes: Array<{ id: string; position: number }> = [];
        mockPrisma.project.update.mockImplementation(
            (args: { where: { id: string }; data: { position: number } }) => {
                writes.push({ id: args.where.id, position: args.data.position });
                return Promise.resolve(args);
            }
        );
        return writes;
    }

    it("moves a project up by one step", async () => {
        const writes = trackWrites();
        mockPrisma.project.findMany
            .mockResolvedValueOnce(ordered)
            .mockResolvedValueOnce([{ id: "p1" }, { id: "p3" }, { id: "p2" }]);

        await moveProject("user-1", "p3", "up");

        expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
        expect(writes).toEqual([
            { id: "p1", position: 0 },
            { id: "p3", position: 1 },
            { id: "p2", position: 2 },
        ]);
    });

    it("moves a project down by one step", async () => {
        const writes = trackWrites();
        mockPrisma.project.findMany
            .mockResolvedValueOnce(ordered)
            .mockResolvedValueOnce([{ id: "p2" }, { id: "p1" }, { id: "p3" }]);

        await moveProject("user-1", "p1", "down");

        expect(writes).toEqual([
            { id: "p2", position: 0 },
            { id: "p1", position: 1 },
            { id: "p3", position: 2 },
        ]);
    });

    it("writes nothing when the project is already at the end of the list", async () => {
        const writes = trackWrites();
        mockPrisma.project.findMany.mockResolvedValueOnce(ordered);

        const projects = await moveProject("user-1", "p1", "up");

        expect(mockPrisma.$transaction).not.toHaveBeenCalled();
        expect(writes).toEqual([]);
        expect(projects).toEqual([]);
    });

    it("refuses a project the caller does not own", async () => {
        const writes = trackWrites();
        mockPrisma.project.findMany.mockResolvedValueOnce(ordered);

        await expect(moveProject("user-1", "p9", "up")).rejects.toThrow(
            "Project not found or access denied"
        );
        expect(mockPrisma.$transaction).not.toHaveBeenCalled();
        expect(writes).toEqual([]);
    });
});
