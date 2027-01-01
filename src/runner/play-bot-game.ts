import type { Dictionary } from "../engine/dictionary.ts";
import { playMove, startGame, type Game } from "../engine/game.ts";
import { readMove } from "../engine/move.ts";
import type { Random } from "../engine/random.ts";
import type { PythonBot } from "./python-bot.ts";

export type BotGame = {
  game: Game;
  /** Why the game ended before its last word, when it did. */
  endedEarly?: string;
  slowestMoveMs: number;
};

/**
 * Plays one game. The first late, failed or illegal move ends it, and the bot keeps the points
 * it had by then.
 */
export async function playBotGame(
  bot: PythonBot,
  dictionary: Dictionary,
  random: Random,
): Promise<BotGame> {
  let game = startGame(random);
  let slowestMoveMs = 0;
  while (game.wordsLeft > 0) {
    const loadProblem = await bot.load();
    if (loadProblem !== undefined) return { game, endedEarly: loadProblem, slowestMoveMs };

    const started = performance.now();
    const response = await bot.move(game);
    slowestMoveMs = Math.max(slowestMoveMs, performance.now() - started);
    if (!response.ok) return { game, endedEarly: response.reason, slowestMoveMs };

    const read = readMove(response.answer);
    const result = read.legal ? playMove(game, read.move, dictionary, random) : read;
    if (!result.legal) {
      return { game, endedEarly: `illegal move: ${result.reason}`, slowestMoveMs };
    }
    game = result.game;
  }
  return { game, slowestMoveMs };
}
