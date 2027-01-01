import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Launcher } from "../runner/python-bot.ts";

const USER = "bot";
const FOLDER = "/opt/bot";
/**
 * Empty for a bot. /run holds the sockets of this machine's services, and a file left in the others
 * outlives the bot and can use up half the memory.
 */
const HIDDEN = ["/run", "/tmp", "/var/tmp", "/dev/shm", "/dev/mqueue", "/home", "/root", "/vercel"];

/** Runs inside the bot's own view of the disk, and leaves the machine's as it is. */
const CLOSE_DISK = `set -e
cd /
mount -o remount,bind,ro /
for folder in ${HIDDEN.join(" ")}; do
  if [ -d $folder ]; then mount -t tmpfs -o ro,size=4k none $folder; fi
done
exec "$@"`;

const AS_BOT = [
  `--reuid=${USER}`,
  `--regid=${USER}`,
  "--clear-groups",
  "--no-new-privs",
  "--inh-caps=-all",
  "--bounding-set=-all",
];

const ENVIRONMENT = {
  NODE_ENV: "production",
  PATH: "/usr/local/bin:/usr/bin:/bin",
  LANG: "C.UTF-8",
  HOME: "/nonexistent",
} as const;

function run(program: string, args: string[]): void {
  const { status, error, stderr } = spawnSync(program, args, { encoding: "utf8" });
  if (status !== 0) throw new Error(`${program} failed: ${error?.message ?? stderr.trim()}`);
}

/**
 * Makes this Linux machine ready to run a bot as a system user that cannot reach the referee.
 * Needs root. Returns where the bot file is and how to start it.
 */
export function seal(botFile: string): { file: string; launcher: Launcher } {
  run("useradd", ["--system", "--no-create-home", "--shell", "/usr/sbin/nologin", USER]);
  mkdirSync(FOLDER, { mode: 0o755 });
  const place = (from: string, name: string) => {
    const to = `${FOLDER}/${name}`;
    copyFileSync(from, to);
    chmodSync(to, 0o644);
    return to;
  };
  const runnerFile = (name: string) => fileURLToPath(new URL(`../runner/${name}`, import.meta.url));
  const host = place(runnerFile("bot_host.py"), "bot_host.py");
  place(runnerFile("bot_contract.py"), "bot_contract.py");

  // When memory runs out, Linux stops the process with the highest number first.
  run("choom", ["--adjust", "-1000", "--pid", String(process.pid)]);

  return {
    file: place(botFile, "bot.py"),
    launcher: {
      host,
      environment: ENVIRONMENT,
      output: "ignore",
      command: (program, args) => [
        "choom",
        [
          ...["--adjust", "1000", "--"],
          ...["prlimit", "--nproc=64", "--nofile=256", "--core=0", `--as=${2 ** 30}`],
          // Its own view of the disk, processes, network and shared memory.
          ...["unshare", "--mount", "--pid", "--net", "--ipc", "--fork", "--mount-proc"],
          ...["sh", "-c", CLOSE_DISK, "sh"],
          ...["setpriv", ...AS_BOT, program, ...args],
        ],
      ],
      // To kill(), -1 is every process of this user, wherever it has moved to.
      stopRest: () => void spawnSync("setpriv", [...AS_BOT, "sh", "-c", "kill -KILL -1"]),
    },
  };
}
