// src/lib/observability/node-inspector-stub.ts
// ────────────────────────────────────────────────────────────────
// A stand-in for node:inspector.
//
// The Sentry Node SDK imports node:inspector. Turbopack turns that
// import into a server chunk whose file name contains a colon --
// "[externals]_node:inspector_..." -- and Windows cannot create a
// file with a colon in its name, so the standalone copy fails with
// EINVAL and the build dies on the Windows leg.
//
// The import is used by two Sentry integrations that are off by
// default (ANR detection and local variables) and by the debug
// logger. This stub stands in for it so the build works on every
// platform. If one of those integrations is ever turned on, it has
// to say so here rather than fail quietly in production.
// ────────────────────────────────────────────────────────────────

/** The inspector session, which the ANR integration would drive. */
export class Session {
    constructor() {
        throw new Error(
            "node:inspector is stubbed out in this build; the Sentry integration that needs it cannot run."
        );
    }
}

/** The debugger URL, which the debug logger asks for. */
export function url(): string {
    return "";
}

const inspectorStub = { Session, url };

export default inspectorStub;
