#!/usr/bin/env node
// scripts/e2e-server.mjs
//
// Boots the product for the Playwright suite.
//
// The suite runs against the real thing -- a real Next server, a real
// database, a real session cookie -- because the bugs worth catching
// here live between the layers: the route guard, the CSRF origin, the
// sign-in round trip, the client-side shell.
//
// It never touches the developer's data. The suite gets its own
// SQLite file and its own seeded account, and the file is recreated
// on every run, so a stale schema or a stale account can never make a
// run pass or fail for the wrong reason.
//
// The password comes from the environment, never from an argument:
// argv lands in shell history and in the process table.

import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DB_FILE = "e2e.db";
const DATABASE_URL = `file:./${DB_FILE}`;
const EMAIL = process.env.E2E_EMAIL ?? "e2e@omnichat.local";
const PASSWORD = process.env.E2E_PASSWORD ?? "E2ePassw0rd!";

// The seeding helper reads DATABASE_URL from the environment, so it is set
// here rather than only for the server process. Without this the seeded
// account lands in the developer's own database.
process.env.DATABASE_URL = DATABASE_URL;

function run(script, args) {
    execFileSync(process.execPath, [resolve(ROOT, script), ...args], {
        cwd: ROOT,
        stdio: "inherit",
        env: { ...process.env, DATABASE_URL },
    });
}

/**
 * A fresh database for every run.
 *
 * The schema comes from the checked-in init SQL, which is the same
 * file the drift check verifies against the Prisma schemas -- so the
 * suite runs against the schema the app really ships, not against
 * whatever a local migration happens to have left behind.
 */
async function prepareDatabase() {
    rmSync(resolve(ROOT, DB_FILE), { force: true });
    const { createClient } = await import("@libsql/client");
    const client = createClient({ url: DATABASE_URL });
    const sql = readFileSync(resolve(ROOT, "prisma/sqlite-init.sql"), "utf8");
    await client.executeMultiple(sql);
    await client.close();
}

/** The account the suite signs in with. */
async function seedUser() {
    const { main } = await import("./users/add-user.mjs");
    const dir = await mkdtemp(join(tmpdir(), "omnichat-e2e-"));
    const file = join(dir, "password.txt");
    await writeFile(file, PASSWORD, "utf8");
    try {
        const code = await main(["--email", EMAIL, "--password-file", file, "--verified", "--force"]);
        if (code !== 0) throw new Error(`users:add exited with ${code}`);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

function ensureBuild() {
    if (existsSync(resolve(ROOT, ".next/BUILD_ID"))) return;
    console.log("e2e: no build found, building the app first");
    run("scripts/fixup-native-stubs.mjs", []);
    run("node_modules/next/dist/bin/next", ["build"]);
}

async function waitForHealth(timeoutMs = 120_000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        try {
            const response = await fetch(`${BASE_URL}/api/health`);
            if (response.ok) return;
        } catch {
            // The server is not up yet.
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error(`The app never became healthy at ${BASE_URL}`);
}

await prepareDatabase();
await seedUser();
ensureBuild();

// The build output is standalone, so `next start` warns that it is not the
// supported way to serve it. It serves the same application, and the
// Docker image boots the standalone server directly; the suite needs a
// server it can start and stop, not the image's entry point.
const child = spawn(
    process.execPath,
    [resolve(ROOT, "node_modules/next/dist/bin/next"), "start", "--port", String(PORT)],
    {
        cwd: ROOT,
        stdio: "inherit",
        env: {
            ...process.env,
            // Next loads the developer's .env at boot, and a variable that is
            // already set wins over it -- but only when it is not empty.
            // These two decide whether the app may create an account on a
            // sign-in it does not recognise, so the suite states them
            // itself instead of inheriting a developer's desktop setup.
            NODE_ENV: "production",
            DESKTOP_MODE: "false",
            DATABASE_URL,
            AUTH_SECRET: process.env.E2E_AUTH_SECRET ?? "e2e-auth-secret-not-for-production",
            ENCRYPTION_SECRET_KEY:
                process.env.E2E_ENCRYPTION_SECRET_KEY ?? "e2e-encryption-secret-not-for-production",
            // The CSRF guard compares the browser's Origin against this,
            // so it has to be the origin the suite actually uses.
            APP_ORIGIN: BASE_URL,
            NEXTAUTH_URL: BASE_URL,
            // Production resolves to the fail-closed Redis backend, which
            // refuses every sign-in without Upstash credentials.
            RATE_LIMIT_BACKEND: "memory",
            // Sentry stays off unless the suite asks for it.
            NEXT_PUBLIC_SENTRY_DSN: "",
        },
    }
);

for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
        child.kill();
        process.exit(0);
    });
}

child.on("exit", (code) => process.exit(code ?? 0));

await waitForHealth();
console.log(`e2e: the app is healthy at ${BASE_URL}`);
