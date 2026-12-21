import { describe, expect, it } from "vitest";
import type { ErrorEvent } from "@sentry/nextjs";
import {
    readSentrySettings,
    scrubSentryEvent,
    sentryConnectOrigins,
    stripQueryString,
} from "./sentry";

describe("readSentrySettings", () => {
    it("is off without a DSN", () => {
        const settings = readSentrySettings({});

        expect(settings.enabled).toBe(false);
        expect(settings.dsn).toBeUndefined();
    });

    it("is on with a DSN", () => {
        const settings = readSentrySettings({
            NEXT_PUBLIC_SENTRY_DSN: "https://key@o123.ingest.sentry.io/42",
        });

        expect(settings.enabled).toBe(true);
        expect(settings.dsn).toBe("https://key@o123.ingest.sentry.io/42");
    });

    it("treats an empty DSN as no DSN", () => {
        const settings = readSentrySettings({ NEXT_PUBLIC_SENTRY_DSN: "   " });

        expect(settings.enabled).toBe(false);
        expect(settings.dsn).toBeUndefined();
    });

    it("names the environment after the deployment", () => {
        expect(readSentrySettings({ NODE_ENV: "production" }).environment).toBe(
            "production"
        );
        expect(readSentrySettings({ NODE_ENV: "development" }).environment).toBe(
            "development"
        );
        expect(
            readSentrySettings({
                NODE_ENV: "production",
                SENTRY_ENVIRONMENT: "staging",
            }).environment
        ).toBe("staging");
    });

    it("traces nothing unless a share is given, and refuses a share it cannot use", () => {
        const asEnv = (value?: string) =>
            readSentrySettings({ SENTRY_TRACES_SAMPLE_RATE: value }).tracesSampleRate;

        expect(asEnv()).toBe(0);
        expect(asEnv("0.25")).toBe(0.25);
        expect(asEnv("1")).toBe(1);
        expect(asEnv("2")).toBe(0);
        expect(asEnv("half")).toBe(0);
    });
});

describe("sentryConnectOrigins", () => {
    it("names no origin when Sentry is off", () => {
        expect(sentryConnectOrigins(undefined)).toEqual([]);
    });

    it("names exactly the host of the DSN", () => {
        expect(sentryConnectOrigins("https://key@o123.ingest.sentry.io/42")).toEqual([
            "https://o123.ingest.sentry.io",
        ]);
    });

    it("names no origin for a DSN it cannot read", () => {
        expect(sentryConnectOrigins("not a url")).toEqual([]);
    });
});

describe("stripQueryString", () => {
    it("drops the query string, which is where the user text is", () => {
        expect(stripQueryString("/api/conversations/x/messages?query=my secret")).toBe(
            "/api/conversations/x/messages"
        );
    });

    it("leaves a URL without a query alone", () => {
        expect(stripQueryString("/api/health")).toBe("/api/health");
    });

    it("passes an absent URL through", () => {
        expect(stripQueryString(undefined)).toBeUndefined();
    });
});

describe("scrubSentryEvent", () => {
    const event = (): ErrorEvent => ({
        type: undefined,
        event_id: "abc123",
        level: "error",
        tags: { kind: "route" },
        exception: { values: [{ type: "Error", value: "boom" }] },
        request: {
            url: "https://app.test/api/conversations/c1/messages?query=my secret",
            method: "POST",
            data: { message: "what I typed to the model" },
            cookies: { session: "the-session-cookie" },
            query_string: "query=my secret",
            headers: {
                "content-type": "application/json",
                authorization: "Bearer the-token",
                cookie: "session=the-session-cookie",
            },
        },
        user: { id: "u1", email: "me@example.com" },
        extra: { note: "anything a caller attached" },
        contexts: { response: { body: "the response body" } },
        transaction: "GET /api/conversations/c1/messages?query=my secret",
        breadcrumbs: [
            {
                category: "fetch",
                data: {
                    url: "https://app.test/api/chat?query=my secret",
                    "url.query": "query=my secret",
                    body: "what I typed to the model",
                    method: "POST",
                },
            },
        ],
    });

    it("keeps the shape of the failure", () => {
        const scrubbed = scrubSentryEvent(event());

        expect(scrubbed.event_id).toBe("abc123");
        expect(scrubbed.level).toBe("error");
        expect(scrubbed.tags).toEqual({ kind: "route" });
        expect(scrubbed.exception).toEqual({
            values: [{ type: "Error", value: "boom" }],
        });
    });

    it("drops the request body, which is the message the user wrote", () => {
        const scrubbed = scrubSentryEvent(event());

        expect(scrubbed.request?.data).toBeUndefined();
    });

    it("drops the cookies and the query string", () => {
        const scrubbed = scrubSentryEvent(event());

        expect(scrubbed.request?.cookies).toBeUndefined();
        expect(scrubbed.request?.query_string).toBeUndefined();
        expect(scrubbed.request?.url).toBe(
            "https://app.test/api/conversations/c1/messages"
        );
    });

    it("drops the credential headers and keeps the rest", () => {
        const scrubbed = scrubSentryEvent(event());

        expect(scrubbed.request?.headers).toEqual({
            "content-type": "application/json",
        });
    });

    it("drops the identity and anything a caller attached", () => {
        const scrubbed = scrubSentryEvent(event());

        expect(scrubbed.user).toBeUndefined();
        expect(scrubbed.extra).toBeUndefined();
        expect(scrubbed.contexts).toBeUndefined();
    });

    it("drops the query string from the transaction and the breadcrumbs", () => {
        const scrubbed = scrubSentryEvent(event());

        expect(scrubbed.transaction).toBe("GET /api/conversations/c1/messages");
        expect(scrubbed.breadcrumbs?.[0].data?.url).toBe("https://app.test/api/chat");
        expect(scrubbed.breadcrumbs?.[0].data?.["url.query"]).toBeUndefined();
        expect(scrubbed.breadcrumbs?.[0].data?.body).toBeUndefined();
        expect(scrubbed.breadcrumbs?.[0].data?.method).toBe("POST");
        expect(scrubbed.breadcrumbs?.[0].category).toBe("fetch");
    });

    it("leaves the original event alone", () => {
        const original = event();
        scrubSentryEvent(original);

        expect(original.request?.data).toEqual({ message: "what I typed to the model" });
        expect(original.user).toEqual({ id: "u1", email: "me@example.com" });
        expect(original.breadcrumbs?.[0].data?.url).toBe(
            "https://app.test/api/chat?query=my secret"
        );
    });

    it("copes with an event that carries nothing to scrub", () => {
        const scrubbed = scrubSentryEvent({ type: undefined, event_id: "only-id" });

        expect(scrubbed.event_id).toBe("only-id");
        expect(scrubbed.request).toBeUndefined();
    });
});
