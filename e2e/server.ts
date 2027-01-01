import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { freePort, startPostgres } from "../scripts/postgres.ts";

/** Serves the built site on a port, with an empty database that is thrown away afterwards. */

const port = process.argv[2]!;
const folder = mkdtempSync(join(tmpdir(), "database-"));
const { url, process: postgres } = await startPostgres(folder, await freePort());
// Through Node itself: npx would stay between a signal and the server.
const site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", port], {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: url, JUDGE: "local" },
});
console.log(`The test database is ${url}`);

const stop = () => site.kill("SIGTERM");
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, stop);
// A signal to the whole group can end Postgres first, so its end is awaited from the start.
const postgresEnded = once(postgres, "exit");
site.on("exit", async (code) => {
  postgres.kill("SIGINT");
  await postgresEnded;
  rmSync(folder, { recursive: true });
  process.exit(code ?? 0);
});
