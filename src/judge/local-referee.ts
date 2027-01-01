import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { splitLines, type RunReferee } from "./run-referee.ts";

/**
 * Runs the referee on this computer. It plays the same games as the sealed server, but nothing
 * keeps a bot from this computer's files or the network, so it is for development only.
 */
export const runLocalReferee: RunReferee = async (job, code, onLine, signal) => {
  const folder = await mkdtemp(join(tmpdir(), "referee-"));
  try {
    await writeFile(join(folder, "job.json"), JSON.stringify(job), { mode: 0o600 });
    await writeFile(join(folder, "bot.py"), code);
    signal.throwIfAborted();
    const main = join(/* turbopackIgnore: true */ process.cwd(), "src/referee/main.ts");
    const referee = spawn(process.execPath, [main, folder], {
      stdio: ["ignore", "pipe", "pipe"],
      // The site's own environment holds the database's address.
      env: { NODE_ENV: "production", PATH: process.env.PATH, HOME: process.env.HOME },
    });
    // The referee stops its bot before it ends, so this waits for that.
    const stop = () => referee.kill("SIGTERM");
    signal.addEventListener("abort", stop, { once: true });
    referee.stdout.setEncoding("utf8").on("data", splitLines(onLine));
    let errors = "";
    referee.stderr.setEncoding("utf8").on("data", (text: string) => (errors += text));
    const [exitCode, killedBy] = (await once(referee, "close")) as [number | null, string | null];
    signal.removeEventListener("abort", stop);
    signal.throwIfAborted();
    if (exitCode !== 0) {
      throw new Error(`The referee stopped (${killedBy ?? `exit code ${exitCode}`}). ${errors.trim()}`);
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
};
