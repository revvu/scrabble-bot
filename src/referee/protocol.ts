import type { Turn } from "../engine/game.ts";
import type { Move } from "../engine/move.ts";
import type { EndCause } from "../runner/bot.ts";

/** What the referee is given, as job.json beside bot.py. */
export type Job = {
  /** Decides every letter that is drawn. Whoever knows it can look ahead. */
  key: string;
  /** Which of the ten games to play. */
  games: number[];
};

export type Ending = { cause: EndCause; reason: string };

export type GameReport = { number: number; moves: Move[]; ending?: Ending; slowestMs: number };

/** What the referee writes, one line of JSON each. */
export type RefereeMessage =
  | { kind: "ready" }
  /** The bot could not be loaded, so there is nothing to judge. */
  | { kind: "refused"; reason: string }
  | ({ kind: "game" } & GameReport)
  /** Without this line the referee stopped too soon, and the run does not count. */
  | { kind: "done" };

/** The move that a turn was made with, so that it can be checked again elsewhere. */
export function moveOf(turn: Turn): Move {
  if (turn.kind !== "words") return turn.tiles.map((tile) => [tile, ["A", -1]] as const);
  return Object.entries(turn.placed).map(
    ([square, letter]) => [letter, [square[0]!, Number(square.slice(1))]] as const,
  );
}
