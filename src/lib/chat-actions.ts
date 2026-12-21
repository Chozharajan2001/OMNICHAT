/**
 * The chat actions the global command palette can reach.
 *
 * The palette is mounted once for the whole app, but the answer to "regenerate
 * the last answer" belongs to the conversation on screen, which only the chat
 * container knows. The container publishes its actions here and the palette
 * reads them, so the two never have to be wired together through props that
 * would cross the whole tree.
 */
export interface ChatActions {
    regenerate?: () => void;
}

let current: ChatActions = {};

export function setChatActions(actions: ChatActions): void {
    current = actions;
}

export function getChatActions(): ChatActions {
    return current;
}
