import { cn } from "@/lib/utils";

export interface SettingsOption<T extends string> {
    value: T;
    label: string;
    note?: string;
}

interface SettingsOptionGroupProps<T extends string> {
    label: string;
    description?: string;
    value: T;
    options: SettingsOption<T>[];
    onChange: (value: T) => void;
    columns?: 1 | 2 | 3;
}

const COLUMN_CLASS: Record<1 | 2 | 3, string> = {
    1: "grid-cols-1",
    2: "grid-cols-2",
    3: "grid-cols-3",
};

/**
 * A labelled group of mutually exclusive choices. Every settings section
 * picks one of a handful of values, so the control is shared rather than
 * re-implemented per page.
 */
export function SettingsOptionGroup<T extends string>({
    label,
    description,
    value,
    options,
    onChange,
    columns = 3,
}: SettingsOptionGroupProps<T>) {
    return (
        <div className="space-y-2">
            <div className="text-sm font-medium">{label}</div>
            {description ? (
                <p className="text-xs leading-5 text-muted-foreground">{description}</p>
            ) : null}
            <div
                className={cn(
                    "grid gap-2 rounded-[1.25rem] border border-border/70 bg-background/40 p-1",
                    COLUMN_CLASS[columns]
                )}
            >
                {options.map((option) => (
                    <button
                        key={option.value}
                        type="button"
                        aria-pressed={value === option.value}
                        onClick={() => onChange(option.value)}
                        className={cn(
                            "rounded-[1rem] px-3 py-3 text-left text-sm font-medium capitalize transition-colors",
                            value === option.value
                                ? "bg-primary text-primary-foreground"
                                : "text-muted-foreground hover:bg-background/60 hover:text-foreground"
                        )}
                    >
                        {option.label}
                        {option.note ? (
                            <span className="mt-1 block text-xs font-normal opacity-80">
                                {option.note}
                            </span>
                        ) : null}
                    </button>
                ))}
            </div>
        </div>
    );
}
