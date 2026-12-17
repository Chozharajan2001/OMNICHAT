// src/instrumentation.ts
// ────────────────────────────────────────────────────────────────
// The server boot hook (runs once per server start, before serving).
//
// Two jobs, both on the Node.js runtime:
//   1. Provision the desktop SQLite schema on first boot; no-op elsewhere.
//   2. Start the server-side Sentry SDK. Without a DSN the config file
//      starts nothing, so this costs nothing when error tracking is off.
//
// Next.js loads this file only from next to the app directory, so it
// lives in src/ (the router is src/app). A copy at the repository root
// compiles and does nothing.
// ────────────────────────────────────────────────────────────────

export async function register(): Promise<void> {
    if (process.env.NEXT_RUNTIME === "nodejs") {
        const { ensureSqliteSchema } = await import("./lib/db/sqlite-bootstrap");
        await ensureSqliteSchema();

        await import("./sentry.server.config");
    }
    if (process.env.NEXT_RUNTIME === "edge") {
        await import("./sentry.edge.config");
    }
}
