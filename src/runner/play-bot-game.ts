import type { Dictionary } from "../engine/dictionary.ts";
import { playMove, startGame, type Game } from "../engine/game.ts";
import { readMove } from "../engine/move.ts";
import type { Random } from "../engine/random.ts";
import type { Bot, EndCause } from "./bot.ts";

export type BotGame = {
  game: Game;
  /** Why the game ended before its last word, when it did. */
  endedEarly?: string;
  cause?: EndCause;
  slowestMoveMs: number;
};

export type BotTurn =
  | { game: Game; tookMs: number }
  | { endedEarly: string; cause: EndCause; tookMs: number };

/** Asks for one move and plays it. A late, failed or illegal move ends the game. */
export async function playBotTurn(
  bot: Bot,
  game: Game,
  dictionary: Dictionary,
  random: Random,
): Promise<BotTurn> {
  const loadProblem = await bot.load();
  if (loadProblem !== undefined) return { endedEarly: loadProblem, cause: "failed", tookMs: 0 };

  const response = await bot.move(game);
  const { tookMs } = response;
  if (!response.ok) return { endedEarly: response.reason, cause: response.cause, tookMs };

  const read = readMove(response.answer);
  const result = read.legal ? playMove(game, read.move, dictionary, random) : read;
  if (!result.legal) {
    return { endedEarly: `illegal move: ${result.reason}`, cause: "illegal", tookMs };
  }
  return { game: result.game, tookMs };
}

/** Plays one game. A bot whose game ends early keeps the points it had by then. */
export async function playBotGame(bot: Bot, dictionary: Dictionary, random: Random): Promise<BotGame> {
  let game = startGame(random);
  let slowestMoveMs = 0;
  while (game.wordsLeft > 0) {
    const turn = await playBotTurn(bot, game, dictionary, random);
    slowestMoveMs = Math.max(slowestMoveMs, turn.tookMs);
    if ("endedEarly" in turn) {
      return { game, endedEarly: turn.endedEarly, cause: turn.cause, slowestMoveMs };
    }
    game = turn.game;
  }
  return { game, slowestMoveMs };
}
