import { chromium, type FullConfig } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { E2E_EMAIL, E2E_PASSWORD } from "./support/account";

const STORAGE_STATE = resolve(__dirname, ".auth/user.json");

async function waitForHealth(baseURL: string, timeoutMs = 120_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        try {
            const response = await fetch(`${baseURL}/api/health`);
            if (response.ok) return;
        } catch {
            // The server is not up yet.
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error(`The app never became healthy at ${baseURL}`);
}

/**
 * Sign in once for the whole suite.
 *
 * The credentials limiter allows a handful of attempts per account, so
 * a suite that signed in per spec would lock itself out. One sign-in
 * here, and every spec after it starts with a session.
 */
export default async function globalSetup(config: FullConfig): Promise<void> {
    const baseURL = String(config.projects[0].use?.baseURL ?? "http://127.0.0.1:3100");
    await waitForHealth(baseURL);

    const browser = await chromium.launch();
    try {
        const context = await browser.newContext({ baseURL });
        const page = await context.newPage();
        await page.goto("/login");
        await page.getByLabel("Email").fill(E2E_EMAIL);
        await page.getByLabel("Password").fill(E2E_PASSWORD);
        await page.getByRole("button", { name: "Sign In" }).click();
        await page.waitForURL("**/chat");
        mkdirSync(dirname(STORAGE_STATE), { recursive: true });
        await context.storageState({ path: STORAGE_STATE });
    } finally {
        await browser.close();
    }
}
