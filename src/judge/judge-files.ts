import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { judgeBot, type JudgedGame } from "./judge-bot.ts";
import { JUDGED_GAMES } from "./limits.ts";
import type { RunReferee } from "./run-referee.ts";

/** The bots in bots/hostile raise this when an attack worked. */
const BREACH = /^RuntimeError: (REACHED .*)$/m;

/** Judges bot files one after another and prints what happened. Returns whether all went well. */
export async function judgeFiles(run: RunReferee, files: string[]): Promise<boolean> {
  let allWell = true;
  for (const file of files) {
    const games: JudgedGame[] = [];
    const started = performance.now();
    let result: string;
    let well = true;
    try {
      const refused = await judgeBot({
        run,
        code: await readFile(file, "utf8"),
        key: randomBytes(32).toString("hex"),
        games: Array.from({ length: JUDGED_GAMES }, (_, index) => index + 1),
        onGame: async (game) => void games.push(game),
      });
      const breach = games.map(({ ending }) => BREACH.exec(ending?.reason ?? "")?.[1]).find(Boolean);
      well = breach === undefined && refused === undefined;
      result = breach ?? (refused === undefined ? describe(games) : `refused, ${refused.split("\n").at(-1)}`);
    } catch (error) {
      well = false;
      result = `the judge failed: ${(error as Error).message}`;
    }
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    console.log(`${well ? "ok  " : "FAIL"} ${basename(file).padEnd(18)} ${seconds.padStart(5)} s  ${result}`);
    allWell &&= well;
  }
  return allWell;
}

function describe(games: JudgedGame[]): string {
  const average = games.reduce((sum, { game }) => sum + game.score, 0) / games.length;
  const endings = Map.groupBy(games, ({ ending }) => ending?.cause ?? "finished");
  const counts = [...endings].map(([cause, { length }]) => `${length} ${cause}`).join(", ");
  return `average ${average.toFixed(1)}, ${games.length} games: ${counts}`;
}
