import type { Dictionary } from "../engine/dictionary.ts";
import { seededRandom } from "../engine/random.ts";
import type { Bot } from "../runner/bot.ts";
import { playBotGame, type BotGame } from "../runner/play-bot-game.ts";

export type GamesRun = {
  /** Makes one more copy of the bot. Each copy plays one game at a time. */
  makeBot: () => Bot;
  copies: number;
  games: number;
  /** Game 3 of seed "abc" draws the same letters here as in the terminal. */
  seed: string;
  dictionary: Dictionary;
  signal: AbortSignal;
  onStart: (index: number) => void;
  onFinish: (index: number, result: BotGame) => void;
};

/** Plays the games several at a time. Returns what went wrong when the bot cannot be loaded. */
export async function runGames(run: GamesRun): Promise<string | undefined> {
  if (run.signal.aborted) return undefined;
  const bots: Bot[] = [];
  const stopAll = () => bots.forEach((bot) => bot.stop());
  const makeBot = () => {
    const bot = run.makeBot();
    bots.push(bot);
    return bot;
  };
  run.signal.addEventListener("abort", stopAll);

  let next = 0;
  async function playInTurn(bot: Bot): Promise<void> {
    while (next < run.games && !run.signal.aborted) {
      const index = next++;
      run.onStart(index);
      const random = seededRandom(`${run.seed}/${index + 1}`);
      const result = await playBotGame(bot, run.dictionary, random);
      if (!run.signal.aborted) run.onFinish(index, result);
    }
  }

  try {
    const first = makeBot();
    const problem = await first.load();
    if (problem !== undefined || run.signal.aborted) return run.signal.aborted ? undefined : problem;
    const others = Array.from({ length: Math.min(run.copies, run.games) - 1 }, makeBot);
    await Promise.all([first, ...others].map(playInTurn));
    return undefined;
  } finally {
    run.signal.removeEventListener("abort", stopAll);
    stopAll();
  }
}
