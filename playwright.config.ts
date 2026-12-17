import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`;

/**
 * The end-to-end suite.
 *
 * It runs against the real product -- a real server, a real database,
 * a real session -- because the failures worth catching here are the
 * ones that live between the layers: the route guard, the CSRF
 * origin, the sign-in round trip, the client-side shell.
 *
 * scripts/e2e-server.mjs boots the app with its own database and its
 * own seeded account, so a run never touches the developer's data.
 */
export default defineConfig({
    testDir: "./e2e",
    // One worker: the suite shares one database and one account, so
    // parallel specs would fight over the same state.
    fullyParallel: false,
    workers: 1,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
    timeout: 60_000,
    expect: { timeout: 10_000 },
    globalSetup: "./e2e/global-setup.ts",
    use: {
        baseURL,
        // One sign-in for the whole suite: the credentials limiter allows
        // a handful of attempts per account, and a suite that signs in
        // per spec would lock itself out.
        storageState: "./e2e/.auth/user.json",
        trace: "retain-on-failure",
        screenshot: "only-on-failure",
    },
    projects: [
        {
            name: "chromium",
            use: { ...devices["Desktop Chrome"] },
        },
    ],
    webServer: {
        command: "node scripts/e2e-server.mjs",
        url: `${baseURL}/api/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 300_000,
        stdout: "pipe",
        stderr: "pipe",
    },
});
