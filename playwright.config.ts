import { defineConfig } from "@playwright/test";

const PORT = 3460;

export default defineConfig({
  testDir: "e2e",
  // A bot's games already run several at a time, and a busy computer makes its moves late.
  workers: 2,
  fullyParallel: true,
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "chrome",
    viewport: { width: 1440, height: 940 },
  },
  webServer: {
    // The built site, because its headers and its bundled worker differ from `npm run dev`.
    command: `node e2e/server.ts ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    // Without this the server is killed at once, and its database stays behind.
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
  },
});
