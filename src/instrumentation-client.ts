// src/instrumentation-client.ts
// ────────────────────────────────────────────────────────────────
// The browser-side entry point for the Sentry SDK.
//
// Without a DSN the SDK is never initialised: the browser sends
// nothing, and the app loads exactly as it did before Sentry was
// added.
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
        // The scrubber is what decides what may leave the browser: no
        // message, no cookie, no identity, no query string.
        beforeSend: (event) => scrubSentryEvent(event),
        // Session replay would record the conversation itself. It stays
        // off; a chat transcript is not an acceptable thing to replay.
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
    });
}

/**
 * Sentry needs this hook to tell a client-side navigation from a
 * page load. Without it the router transitions are not measured.
 */
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
