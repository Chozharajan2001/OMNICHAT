// src/sentry.server.config.ts
// ────────────────────────────────────────────────────────────────
// The server-side Sentry SDK.
//
// Loaded by src/instrumentation.ts when the Node.js runtime starts.
//
// Without a DSN the SDK is never initialised: the app then behaves
// exactly as it did before Sentry was added, and sends nothing.
// ────────────────────────────────────────────────────────────────

import * as Sentry from "@sentry/nextjs";
import {
    readSentrySettings,
    scrubSentryEvent,
    stripQueryString,
} from "@/lib/observability/sentry";

const settings = readSentrySettings();

if (settings.enabled) {
    Sentry.init({
        dsn: settings.dsn,
        environment: settings.environment,
        release: settings.release,
        tracesSampleRate: settings.tracesSampleRate,
        // The request instrumentation attaches the headers, the cookies
        // and the body of the failed request to the event. The scrubber
        // is what decides which of those may leave the process: no
        // message, no cookie, no identity, no query string.
        beforeSend: (event) => scrubSentryEvent(event),
        // A transaction names the route it belongs to; the query string
        // of a transcript search is user text and does not survive.
        beforeSendTransaction: (event) => ({
            ...event,
            transaction: stripQueryString(event.transaction),
        }),
    });
}
