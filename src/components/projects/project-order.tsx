"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/stores/toast-store";

interface OrderableProject {
    id: string;
}

interface ProjectOrderControlsProps {
    projectId: string;
    /** The projects in their current order: the boundaries come from it. */
    projects: OrderableProject[];
    /** Called after a move, so the list can redraw in its new order. */
    onReordered: () => void;
}

/**
 * The two move buttons for one project. Its own component so the list that
 * renders it does not spend a branch budget on the boundary rules, and so
 * the buttons, their labels and their failure handling live in one place.
 */
export function ProjectOrderControls({
    projectId,
    projects,
    onReordered,
}: ProjectOrderControlsProps) {
    const [busy, setBusy] = useState(false);
    const { success, error: toastError } = useToast();

    const index = projects.findIndex((project) => project.id === projectId);
    const canMoveUp = index > 0;
    const canMoveDown = index >= 0 && index < projects.length - 1;

    const move = async (direction: "up" | "down") => {
        setBusy(true);
        try {
            const response = await fetch(`/api/projects/${projectId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ direction }),
            });
            if (!response.ok) {
                const payload = await response.json();
                throw new Error(payload.error || "Failed to move project");
            }
            onReordered();
            success(direction === "up" ? "Project moved up" : "Project moved down");
        } catch (error) {
            console.error("Failed to move project:", error);
            toastError("Move failed", error instanceof Error ? error.message : undefined);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="flex items-center gap-1">
            <Button
                variant="ghost"
                size="icon"
                aria-label="Move project up"
                className="h-9 w-9 rounded-full"
                disabled={!canMoveUp || busy}
                onClick={() => void move("up")}
            >
                <ArrowUp className="h-3.5 w-3.5" />
            </Button>
            <Button
                variant="ghost"
                size="icon"
                aria-label="Move project down"
                className="h-9 w-9 rounded-full"
                disabled={!canMoveDown || busy}
                onClick={() => void move("down")}
            >
                <ArrowDown className="h-3.5 w-3.5" />
            </Button>
        </div>
    );
}
