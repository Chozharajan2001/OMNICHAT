// src/lib/observability/report-error.ts
// ────────────────────────────────────────────────────────────────
//  REPORTING A FAILURE
// ────────────────────────────────────────────────────────────────
//
// One way in, from anywhere in the app, to tell Sentry that
// something broke. The SDK is imported lazily: a process that never
// fails should not pay for it, and a failed report must never be the
// reason a page fails.
// ────────────────────────────────────────────────────────────────

import { readSentrySettings } from "./sentry";

/**
 * Report a failure to Sentry, if Sentry is configured.
 *
 * The tags are short key/value pairs (a route, a kind) and are kept
 * in the report; everything else is dropped by the scrubber.
 */
export async function reportError(
    error: unknown,
    tags?: Record<string, string>
): Promise<void> {
    const settings = readSentrySettings();
    if (!settings.enabled) return;

    try {
        const Sentry = await import("@sentry/nextjs");
        Sentry.captureException(error, tags ? { tags } : undefined);
    } catch {
        // A failed report is not a second failure.
    }
}
