import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { Writable } from "node:stream";
import { Sandbox } from "@vercel/sandbox";
import { JUDGING_LIMIT_MS } from "./limits.ts";
import { splitLines, type RunReferee } from "./run-referee.ts";

/** Everything the referee needs, and nothing else of the site. next.config.ts ships the same. */
export const REFEREE_FOLDERS = ["src/engine", "src/runner", "src/referee", "data"];

/** The part of a sandbox that judging uses. */
export type JudgingSandbox = Pick<Sandbox, "writeFiles" | "stop"> & {
  runCommand(command: {
    cmd: string;
    args: string[];
    sudo?: boolean;
    stdout?: Writable;
    stderr?: Writable;
    signal?: AbortSignal;
  }): Promise<{ exitCode: number }>;
};

type Upload = { path: string; content: Uint8Array | string };

async function refereeFiles(): Promise<Upload[]> {
  const root = process.cwd();
  const folders = REFEREE_FOLDERS.map(async (folder) => {
    const entries = await readdir(join(/* turbopackIgnore: true */ root, folder), { withFileTypes: true });
    const files = entries.filter((entry) => entry.isFile());
    return Promise.all(
      files.map(async ({ name }) => ({
        path: `judge/${folder}/${name}`,
        content: await readFile(join(/* turbopackIgnore: true */ root, folder, name)),
      })),
    );
  });
  return (await Promise.all(folders)).flat();
}

const createSandbox = (signal: AbortSignal): Promise<JudgingSandbox> =>
  Sandbox.create({
    resources: { vcpus: 1 },
    networkPolicy: "deny-all",
    // It stops by itself should this site stop first.
    timeout: JUDGING_LIMIT_MS + 30_000,
    // Otherwise the files, and a person's bot with them, are kept after it stops.
    persistent: false,
    signal,
  });

/** Runs the referee on a new machine in Vercel Sandbox, which is thrown away afterwards. */
export function runInSandbox(create = createSandbox): RunReferee {
  return async (job, code, onLine, signal) => {
    const files = await refereeFiles();
    const sandbox = await create(signal);
    try {
      await sandbox.writeFiles(
        [
          ...files,
          { path: "judge/package.json", content: '{"type":"module"}' },
          { path: "judge/job/job.json", content: JSON.stringify(job) },
          { path: "judge/job/bot.py", content: code },
        ],
        { signal },
      );
      let errors = "";
      const run = async (cmd: string, args: string[], stdout?: Writable) => {
        const stderr = textStream((text) => (errors += text));
        const { exitCode } = await sandbox.runCommand({ cmd, args, sudo: true, stdout, stderr, signal });
        if (exitCode !== 0) throw new Error(`${cmd} ended with exit code ${exitCode}. ${errors.trim()}`);
      };
      // The bot is another user of this machine, and everything uploaded is closed to it.
      await run("chmod", ["700", "judge"]);
      // A busy bot must not make the referee's clock late.
      const referee = ["node", "judge/src/referee/main.ts", "judge/job", "--sealed"];
      await run("nice", ["-n", "-10", ...referee], textStream(splitLines(onLine)));
    } finally {
      await sandbox.stop().catch((error: unknown) => console.error("A sandbox did not stop.", error));
    }
  };
}

function textStream(onText: (text: string) => void): Writable {
  return new Writable({
    decodeStrings: false,
    write(chunk: string | Buffer, _encoding, done) {
      onText(chunk.toString());
      done();
    },
  });
}
