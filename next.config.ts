import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { sentryConnectOrigins } from "./src/lib/observability/sentry";

// This repository's parent directory also holds a package.json and a
// pnpm-lock.yaml, so Next infers the tracing root one level up. Locally that
// nests the standalone output under `omnichat/` -- `node server.js` would then
// start from the wrong directory -- and it rewrites the paths that
// outputFileTracingExcludes has to match. Inside the image the build context is
// this directory alone, so pinning it here makes the local build behave like the
// Docker build instead of silently differing from it.
const APP_ROOT = dirname(fileURLToPath(import.meta.url));

// The error tracker posts to exactly one host: the one named in its DSN.
// The Content-Security-Policy names that host instead of opening the
// connect rule to every Sentry domain, and names none at all when
// Sentry is not configured.
const sentrySources = sentryConnectOrigins(process.env.NEXT_PUBLIC_SENTRY_DSN)
    .map((origin) => ` ${origin}`)
    .join("");

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: APP_ROOT,
  turbopack: {
    root: APP_ROOT,
    resolveAlias: {
      // The Sentry Node SDK imports node:inspector. Turbopack turns that
      // import into a server chunk whose file name contains a colon --
      // "[externals]_node:inspector_..." -- and Windows cannot create a
      // file with a colon in its name, so the standalone copy fails with
      // EINVAL. The stub keeps the build working on every platform.
      "node:inspector": "./src/lib/observability/node-inspector-stub.ts",
    },
  },
  images: {
    unoptimized: true, // Required for Tauri desktop app
  },
  async headers() {
    return [
      {
        // Apply security headers to all routes
        source: "/(.*)",
        headers: [
          // Prevent clickjacking
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          // Prevent MIME type sniffing
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          // Control referrer information
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          // Content Security Policy (CSP)
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-eval' 'unsafe-inline'", // Required for Next.js
              "style-src 'self' 'unsafe-inline'", // Required for Tailwind
              "img-src 'self' data: blob:",
              "font-src 'self' data:",
              // Audit M-CSP: `https: http:` wildcards allowed connects to ANY
              // host (exfiltration surface). Provider calls happen
              // server-side, so pages only ever need 'self'; websockets are
              // dev-only for the HMR channel. This header is what actually
              // governs the desktop renderer: src-tauri points its webview at
              // http://localhost:3000, so tauri.conf.json's own `csp` never
              // applies to this document. `ipc:` / `http://ipc.localhost` are
              // allowance for Tauri's IPC transport, which no call site uses
              // today (@tauri-apps/api is not a dependency) — kept because
              // adding a command would otherwise need a change here.
              `connect-src 'self' ipc: http://ipc.localhost${process.env.NODE_ENV !== "production" ? " ws: wss:" : ""}${sentrySources}`,
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join("; "),
          },
          // Permissions Policy (formerly Feature-Policy)
          {
            key: "Permissions-Policy",
            value: [
              "camera=()",
              "microphone=()",
              "geolocation=()",
              "interest-cohort=()",
            ].join(", "),
          },
          // Remove X-Powered-By header
          {
            key: "X-Powered-By",
            value: "",
          },
        ],
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  // The build must not talk to Sentry unless the operator asked for it.
  silent: true,
  sourcemaps: {
    // Uploading source maps needs an auth token and an org/project.
    // Without them the upload would fail the build, so it stays off
    // until they are configured.
    disable: !process.env.SENTRY_AUTH_TOKEN,
  },
});
