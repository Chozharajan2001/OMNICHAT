// src/lib/observability/sentry.ts
// ────────────────────────────────────────────────────────────────
//  SENTRY CONFIGURATION AND EVENT SCRUBBING
// ────────────────────────────────────────────────────────────────
//
// OmniChat holds two kinds of sensitive data: the provider API keys
// (encrypted at rest, never logged) and the content of the user's
// conversations. An error report is a copy of a failure handed to a
// third party, so what may leave the process is decided here, before
// the report is built -- not afterwards, when it is already gone.
//
// The rule: the report keeps the shape of the failure (what broke,
// where it broke, which release) and drops everything that could
// carry user content.
//
// The SDK is imported for its types only, so the scrubbing rules stay
// testable without a DSN, a network or a running server.
// ────────────────────────────────────────────────────────────────

import type { ErrorEvent } from "@sentry/nextjs";

/** The request shape the scrubber works on. */
export type SentryRequest = NonNullable<ErrorEvent["request"]>;

/** The breadcrumb shape the scrubber works on. */
export type SentryBreadcrumb = NonNullable<ErrorEvent["breadcrumbs"]>[number];

/** The headers that carry a credential, and must never leave the process. */
const SENSITIVE_HEADERS = new Set([
    "authorization",
    "cookie",
    "set-cookie",
    "proxy-authorization",
    "x-api-key",
]);

export interface SentrySettings {
    /** The DSN the SDK is pointed at, or undefined when Sentry is off. */
    dsn: string | undefined;
    /** Where the report is filed: production, staging, development. */
    environment: string;
    /** The release the report belongs to. */
    release: string | undefined;
    /** The share of transactions that are traced. 0 means none. */
    tracesSampleRate: number;
    /** True when a DSN is configured and the SDK may be started. */
    enabled: boolean;
}

function readRate(raw: string | undefined): number {
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 1) return 0;
    return value;
}

/**
 * The Sentry settings, read from the environment.
 *
 * Sentry is off unless a DSN is configured. That is the default for
 * every local run, every CI job and every deployment that has not
 * asked for error tracking: without a DSN the SDK is never started,
 * so nothing is sent and nothing is logged about it.
 */
export function readSentrySettings(
    env: Record<string, string | undefined> = process.env
): SentrySettings {
    const dsn = env.NEXT_PUBLIC_SENTRY_DSN?.trim() || undefined;
    const environment =
        env.SENTRY_ENVIRONMENT?.trim() ||
        (env.NODE_ENV === "production" ? "production" : "development");

    return {
        dsn,
        environment,
        release: env.SENTRY_RELEASE?.trim() || undefined,
        tracesSampleRate: readRate(env.SENTRY_TRACES_SAMPLE_RATE),
        enabled: Boolean(dsn),
    };
}

/**
 * The one origin the browser may talk to when Sentry is on.
 *
 * Derived from the DSN rather than written as a wildcard: the app's
 * Content-Security-Policy names exactly the host the SDK posts to,
 * instead of opening the connect rule to every Sentry domain.
 */
export function sentryConnectOrigins(dsn: string | undefined): string[] {
    if (!dsn) return [];
    try {
        return [`https://${new URL(dsn).host}`];
    } catch {
        return [];
    }
}

/**
 * The part of a URL before the query string.
 *
 * A query string is where this app puts user text: a transcript
 * search goes out as ?query=<the word the user looked for>.
 */
export function stripQueryString(url: string): string;
export function stripQueryString(url: string | undefined): string | undefined;
export function stripQueryString(url: string | undefined): string | undefined {
    if (!url) return url;
    const start = url.indexOf("?");
    return start === -1 ? url : url.slice(0, start);
}

function scrubHeaders(
    headers: SentryRequest["headers"]
): SentryRequest["headers"] {
    if (!headers) return undefined;
    const kept: NonNullable<SentryRequest["headers"]> = {};
    for (const [name, value] of Object.entries(headers)) {
        if (!SENSITIVE_HEADERS.has(name.toLowerCase())) kept[name] = value;
    }
    return kept;
}

function scrubBreadcrumb(crumb: SentryBreadcrumb): SentryBreadcrumb {
    const scrubbed: SentryBreadcrumb = { ...crumb };
    const data = crumb.data;
    if (!data) return scrubbed;

    // A fetch crumb carries its URL (and its query string) in the data bag.
    const scrubbedData = { ...data };
    if (typeof scrubbedData.url === "string") {
        scrubbedData.url = stripQueryString(scrubbedData.url);
    }
    delete scrubbedData["url.query"];
    delete scrubbedData.body;
    scrubbed.data = scrubbedData;
    return scrubbed;
}

/**
 * The report as it may leave the process.
 *
 * Dropped on purpose: the request body (the message the user wrote),
 * the query string (the word the user searched for), the session
 * cookie, the credential headers, the signed-in identity, and
 * anything a caller attached by hand. Kept: the error itself, the
 * route, the release, the tags.
 */
export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
    const scrubbed: ErrorEvent = { ...event };

    if (event.request) {
        const request: SentryRequest = { ...event.request };
        delete request.data;
        delete request.query_string;
        delete request.cookies;
        request.headers = scrubHeaders(event.request.headers);
        if (typeof request.url === "string") {
            request.url = stripQueryString(request.url);
        }
        scrubbed.request = request;
    }

    // The signed-in identity, and whatever a caller attached by hand.
    delete scrubbed.user;
    delete scrubbed.extra;
    delete scrubbed.contexts;

    if (typeof event.transaction === "string") {
        scrubbed.transaction = stripQueryString(event.transaction);
    }

    if (event.breadcrumbs) {
        scrubbed.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb);
    }

    return scrubbed;
}
