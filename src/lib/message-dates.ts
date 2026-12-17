// src/lib/message-dates.ts
// ────────────────────────────────────────────────────────────────
// The calendar of a transcript: which day each message belongs to,
// and how the messages group into days.
//
// The day is the reader's local day, not the server's UTC day: a message
// sent at 23:30 belongs to that evening, whatever the timestamp says.
// ────────────────────────────────────────────────────────────────

export interface DayGroup<T> {
    /** The local day key, or "" for a message without a timestamp. */
    key: string;
    /** The heading shown above the group, or "" when there is none. */
    label: string;
    items: { message: T; index: number }[];
}

function dayKeyOf(date: Date): string {
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function dayKeyOfIso(iso?: string): string {
    if (!iso) return "";
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? "" : dayKeyOf(date);
}

export function dayLabel(key: string): string {
    if (!key) return "";
    const today = dayKeyOf(new Date());
    const yesterday = dayKeyOf(new Date(Date.now() - 86_400_000));
    if (key === today) return "Today";
    if (key === yesterday) return "Yesterday";
    const [year, month, day] = key.split("-").map(Number);
    return new Date(year, month, day).toLocaleDateString(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

/**
 * Group a transcript by the day each message was sent. The index of every
 * message is kept, because the bubble rules ("only the last answer can be
 * asked again") are about the position in the whole thread, not in the day.
 */
export function groupByDay<T extends { createdAt?: string }>(messages: T[]): DayGroup<T>[] {
    const groups: DayGroup<T>[] = [];
    messages.forEach((message, index) => {
        const key = dayKeyOfIso(message.createdAt);
        const last = groups[groups.length - 1];
        if (last && last.key === key) {
            last.items.push({ message, index });
            return;
        }
        groups.push({ key, label: dayLabel(key), items: [{ message, index }] });
    });
    return groups;
}
