// src/sentry.edge.config.ts
// ────────────────────────────────────────────────────────────────
// The edge-runtime Sentry SDK.
//
// Loaded by src/instrumentation.ts when a route runs on the edge
// runtime. The edge build has no filesystem and no node APIs, so it
// gets its own configuration file rather than sharing the server one.
// ────────────────────────────────────────────────────────────────

import * as Sentry from "@sentry/nextjs";
import { readSentrySettings, scrubSentryEvent } from "@/lib/observability/sentry";

const settings = readSentrySettings();

if (settings.enabled) {
    Sentry.init({
        dsn: settings.dsn,
        environment: settings.environment,
        release: settings.release,
        tracesSampleRate: settings.tracesSampleRate,
        beforeSend: (event) => scrubSentryEvent(event),
    });
}
