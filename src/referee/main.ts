import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { playBotGame } from "../runner/play-bot-game.ts";
import { ordinaryProgram, PythonBot, stopBotsOnSignals, type Launcher } from "../runner/python-bot.ts";
import { loadDictionary } from "../runner/word-lists.ts";
import { moveOf, type Job, type RefereeMessage } from "./protocol.ts";
import { seal } from "./sealed.ts";
import { secretRandom } from "./secret-random.ts";

/** Plays one bot's judged games: node main.ts <folder with job.json and bot.py> [--sealed] */

const PYTHON = "python3";

function send(message: RefereeMessage): void {
  process.stdout.write(JSON.stringify(message) + "\n");
}

/** Without this, a computer that cannot run any bot would look like a bot that does not load. */
function checkPython({ command, environment }: Launcher): void {
  const [program, args] = command(PYTHON, ["-S", "-s", "-c", "import json, traceback, types"]);
  const { status, error, stderr } = spawnSync(program, args, { env: environment, encoding: "utf8" });
  if (status !== 0) throw new Error(`Python could not start: ${error?.message ?? stderr.trim()}`);
}

stopBotsOnSignals();

const [folder, mode] = process.argv.slice(2);
if (folder === undefined) throw new Error("Name the folder that holds job.json and bot.py.");
const jobFile = join(folder, "job.json");
const job = JSON.parse(readFileSync(jobFile, "utf8")) as Job;
rmSync(jobFile);

const botFile = join(folder, "bot.py");
const { file, launcher } =
  mode === "--sealed"
    ? seal(botFile)
    : { file: botFile, launcher: { ...ordinaryProgram, output: "ignore" } satisfies Launcher };
checkPython(launcher);

const dictionary = loadDictionary();
const bot = new PythonBot(file, PYTHON, launcher);
const problem = await bot.load();
if (problem === undefined) {
  for (const number of job.games) {
    const result = await playBotGame(bot, dictionary, secretRandom(job.key, number));
    const { endedEarly: reason, cause } = result;
    send({
      kind: "game",
      number,
      moves: result.game.turns.map(moveOf),
      ...(reason !== undefined && cause !== undefined && { ending: { cause, reason } }),
      slowestMs: Math.round(result.slowestMoveMs),
    });
  }
} else {
  send({ kind: "refused", reason: problem });
}
bot.stop();
send({ kind: "done" });
