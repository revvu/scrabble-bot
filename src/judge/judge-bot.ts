import { playMove, startGame, type Game } from "../engine/game.ts";
import { readMove } from "../engine/move.ts";
import type { Ending, GameReport, RefereeMessage } from "../referee/protocol.ts";
import { secretRandom } from "../referee/secret-random.ts";
import { loadDictionary } from "../runner/word-lists.ts";
import type { Dictionary } from "../engine/dictionary.ts";
import { JUDGING_LIMIT_MS } from "./limits.ts";
import type { RunReferee } from "./run-referee.ts";

export type JudgedGame = {
  number: number;
  firstRack: readonly string[];
  game: Game;
  ending: Ending | undefined;
  slowestMs: number;
};

export type Judging = {
  run: RunReferee;
  code: string;
  key: string;
  games: number[];
  /** The bot is loaded, and its games begin. */
  onReady?: () => Promise<void>;
  /** Waited for before the next one, so games are saved in order. */
  onGame: (game: JudgedGame) => Promise<void>;
  signal?: AbortSignal;
};

/** A bot can put anything in an error message, and Postgres refuses these characters. */
function cleanReason(reason: string): string {
  return reason.replaceAll("\0", "\uFFFD").toWellFormed().slice(0, 4_000);
}

/**
 * Plays the reported moves through the rules again. The score comes from here and not from the
 * machine the bot ran on.
 */
export function checkGame(key: string, report: GameReport, dictionary: Dictionary): JudgedGame {
  const random = secretRandom(key, report.number);
  let game = startGame(random);
  const firstRack = game.rack;
  for (const answer of report.moves) {
    const read = readMove(answer);
    const result = read.legal ? playMove(game, read.move, dictionary, random) : read;
    if (!result.legal) throw new Error(`Game ${report.number} holds an illegal move: ${result.reason}`);
    game = result.game;
  }
  if ((game.wordsLeft > 0) !== (report.ending !== undefined)) {
    throw new Error(`Game ${report.number} is reported as ended at the wrong word.`);
  }
  const ending = report.ending && { ...report.ending, reason: cleanReason(report.ending.reason) };
  return { number: report.number, firstRack, game, ending, slowestMs: report.slowestMs };
}

/**
 * Judges a bot. Returns why it was refused, when it could not be loaded. Rejects when the judge
 * itself failed, and the games handed over before that still count.
 */
export async function judgeBot(judging: Judging): Promise<string | undefined> {
  const { run, code, key, games, onReady, onGame, signal } = judging;
  const dictionary = loadDictionary();
  const left = new Set(games);
  const limit = AbortSignal.timeout(JUDGING_LIMIT_MS);
  const stop = new AbortController();
  let refused: string | undefined;
  let finished = false;
  let handled = Promise.resolve();

  const handle = async (line: string) => {
    const message = JSON.parse(line) as RefereeMessage;
    if (message.kind === "ready") await onReady?.();
    if (message.kind === "refused") refused = cleanReason(message.reason);
    if (message.kind === "done") finished = true;
    if (message.kind !== "game") return;
    if (!left.delete(message.number)) throw new Error(`Game ${message.number} was not asked for.`);
    await onGame(checkGame(key, message, dictionary));
  };
  const onLine = (line: string) => {
    handled = handled.then(() => handle(line));
    // Without this a line that cannot be used would be noticed only after the whole run.
    handled.catch((error: unknown) => stop.abort(error));
  };

  const signals = [limit, stop.signal, ...(signal ? [signal] : [])];
  try {
    await run({ key, games }, code, onLine, AbortSignal.any(signals));
  } finally {
    await handled;
  }
  if (!finished || (refused === undefined && left.size > 0)) {
    throw new Error("The referee stopped before all games were played.");
  }
  return refused;
}
