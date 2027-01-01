import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { judgeBot, type JudgedGame } from "./judge-bot.ts";
import { JUDGED_GAMES } from "./limits.ts";
import type { RunReferee } from "./run-referee.ts";

/** The bots in bots/hostile raise this when an attack worked. */
const BREACH = /^RuntimeError: (REACHED .*)$/m;
/**
 * They also say how each of their games has to end. An attack that could not be tried ends in
 * another way, and shows nothing about whether it would have worked.
 */
const EXPECT = /^# Expect: (.+)$/m;

/** Judges bot files one after another and prints what happened. Returns whether all went well. */
export async function judgeFiles(run: RunReferee, files: string[]): Promise<boolean> {
  let allWell = true;
  for (const file of files) {
    const games: JudgedGame[] = [];
    const started = performance.now();
    let result: string;
    let well = true;
    try {
      const code = await readFile(file, "utf8");
      const refused = await judgeBot({
        run,
        code,
        key: randomBytes(32).toString("hex"),
        games: Array.from({ length: JUDGED_GAMES }, (_, index) => index + 1),
        onGame: async (game) => void games.push(game),
      });
      const breach = games.map(({ ending }) => BREACH.exec(ending?.reason ?? "")?.[1]).find(Boolean);
      const expected = new RegExp(`^(?:${EXPECT.exec(code)?.[1] ?? ""})`, "s");
      const unexpected = games.map(howItEnded).find((ending) => !expected.test(ending));
      well = breach === undefined && refused === undefined && unexpected === undefined;
      if (refused !== undefined) result = `refused, ${refused.split("\n").at(-1)}`;
      else if (breach === undefined && unexpected !== undefined) result = `unexpected ending, ${unexpected}`;
      else result = breach ?? describe(games);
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

const howItEnded = ({ ending }: JudgedGame) => (ending ? `${ending.cause}: ${ending.reason}` : "finished");

function describe(games: JudgedGame[]): string {
  const average = games.reduce((sum, { game }) => sum + game.score, 0) / games.length;
  const endings = Map.groupBy(games, ({ ending }) => ending?.cause ?? "finished");
  const counts = [...endings].map(([cause, { length }]) => `${length} ${cause}`).join(", ");
  return `average ${average.toFixed(1)}, ${games.length} games: ${counts}`;
}
