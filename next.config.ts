import type { NextConfig } from "next";
import { REFEREE_FOLDERS } from "./src/judge/referee-folders.ts";

const inDevelopment = process.env.NODE_ENV === "development";

const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js writes inline scripts into its static pages, and Pyodide compiles WebAssembly.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${inDevelopment ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  // `npm run check` runs the type check.
  typescript: { ignoreBuildErrors: true },
  poweredByHeader: false,
  agentRules: false,
  serverExternalPackages: ["pg", "@vercel/sandbox"],
  // These routes start the referee from its source files, which a build would not include.
  outputFileTracingIncludes: {
    "/api/submissions": REFEREE_FOLDERS.map((folder) => `./${folder}/*`),
    "/api/submissions/[id]": REFEREE_FOLDERS.map((folder) => `./${folder}/*`),
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Both are needed for the shared memory that interrupts a late bot.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
          // A bot's worker gets this policy too, so a pasted bot cannot send anything elsewhere.
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default config;
