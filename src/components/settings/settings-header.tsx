import { Button } from "@/components/ui/button";
import { Save } from "lucide-react";

interface SettingsHeaderProps {
    kicker: string;
    title: string;
    description: string;
    /** Only a section that persists something offers a save button. */
    isDirty?: boolean;
    isSaving?: boolean;
    onSave?: () => void;
}

/**
 * The heading of a settings section, with the save control when the section
 * writes anything. Sections that persist locally have nothing to save, so the
 * button is optional.
 */
export function SettingsHeader({
    kicker,
    title,
    description,
    isDirty = false,
    isSaving = false,
    onSave,
}: SettingsHeaderProps) {
    return (
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
                <div className="section-kicker mb-3">{kicker}</div>
                <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
                    {description}
                </p>
            </div>
            {onSave ? (
                <div className="flex items-center gap-3">
                    {isDirty ? (
                        <span className="text-sm text-muted-foreground">Unsaved changes</span>
                    ) : null}
                    <Button
                        onClick={onSave}
                        disabled={!isDirty || isSaving}
                        className="rounded-full px-5 shadow-[0_16px_30px_var(--shadow-primary)]"
                    >
                        <Save className="h-4 w-4" />
                        {isSaving ? "Saving..." : "Save changes"}
                    </Button>
                </div>
            ) : null}
        </div>
    );
}
