import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startPostgres } from "./postgres.ts";

/** Keeps a Postgres for development running until Ctrl+C. */

const folder = fileURLToPath(new URL("../.local/database", import.meta.url));
mkdirSync(folder, { recursive: true, mode: 0o700 });
try {
  const { url, process: postgres } = await startPostgres(folder, 54329);
  console.log(`The database is running. Put this line in .env.local:\n\nDATABASE_URL=${url}\n`);
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
    process.on(signal, () => postgres.kill("SIGINT"));
  }
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
