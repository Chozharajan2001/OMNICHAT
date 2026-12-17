import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useKeyboardShortcuts } from "./useKeyboardShortcuts";

afterEach(() => {
    document.body.innerHTML = "";
});

describe("useKeyboardShortcuts", () => {
    it("runs the shortcut that matches the key and the modifiers", () => {
        const run = vi.fn();
        renderHook(() => useKeyboardShortcuts([{ key: "k", mod: true, run }]));

        window.dispatchEvent(
            new KeyboardEvent("keydown", { key: "k", ctrlKey: true, cancelable: true })
        );

        expect(run).toHaveBeenCalledTimes(1);
    });

    it("ignores the key when the modifier does not match", () => {
        const run = vi.fn();
        renderHook(() => useKeyboardShortcuts([{ key: "k", mod: true, run }]));

        window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", cancelable: true }));

        expect(run).not.toHaveBeenCalled();
    });

    it("does not steal a plain key from a text field", () => {
        const run = vi.fn();
        renderHook(() => useKeyboardShortcuts([{ key: "/", run }]));

        const input = document.createElement("input");
        document.body.appendChild(input);
        input.focus();

        input.dispatchEvent(
            new KeyboardEvent("keydown", { key: "/", bubbles: true, cancelable: true })
        );

        expect(run).not.toHaveBeenCalled();
    });

    it("still fires inside a text field when the shortcut allows it", () => {
        const run = vi.fn();
        renderHook(() => useKeyboardShortcuts([{ key: "k", mod: true, allowInInput: true, run }]));

        const input = document.createElement("input");
        document.body.appendChild(input);
        input.focus();

        input.dispatchEvent(
            new KeyboardEvent("keydown", {
                key: "k",
                ctrlKey: true,
                bubbles: true,
                cancelable: true,
            })
        );

        expect(run).toHaveBeenCalledTimes(1);
    });

    it("stops listening once it is unmounted", () => {
        const run = vi.fn();
        const { unmount } = renderHook(() => useKeyboardShortcuts([{ key: "k", mod: true, run }]));
        unmount();

        window.dispatchEvent(
            new KeyboardEvent("keydown", { key: "k", ctrlKey: true, cancelable: true })
        );

        expect(run).not.toHaveBeenCalled();
    });
});
