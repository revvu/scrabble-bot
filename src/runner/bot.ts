import type { Game } from "../engine/game.ts";
import { countLetters } from "../engine/letters.ts";
import { LOAD_LIMIT_MS, MOVE_LIMIT_MS } from "./limits.ts";

/** Why a game ended before its last word. */
export type EndCause = "late" | "illegal" | "failed";

export type BotAnswer = (
  | { ok: true; answer: unknown }
  | { ok: false; cause: EndCause; reason: string }
) & { tookMs: number };

/** A bot that can be asked for moves, wherever its Python runs. */
export type Bot = {
  /** Loads the bot unless it is already loaded. Returns what went wrong, if anything did. */
  load(): Promise<string | undefined>;
  /** Needs a loaded bot. A late bot is stopped, and has to be loaded again. */
  move(game: Game): Promise<BotAnswer>;
  stop(): void;
};

/** What make_move() is called with, as bot_contract.py reads it. */
export function describePosition(game: Game): string {
  return JSON.stringify({
    board: game.board,
    rack: game.rack,
    bag: countLetters(game.bag),
    words_left: game.wordsLeft,
  });
}

/** A bot can write messages by itself, so the body of one may hold anything. */
export function parseBody(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
}

export const LATE_MOVE = `no move within ${MOVE_LIMIT_MS / 1000} seconds`;
export const LATE_LOAD = `the bot did not load within ${LOAD_LIMIT_MS / 1000} seconds`;
export const loadFailure = (body: string) => `the bot could not be loaded\n${parseBody(body)}`;
export const moveFailure = (body: string) => `make_move() failed\n${parseBody(body)}`;
