import { BrowserBot } from "../browser/browser-bot.ts";
import { randomSeed } from "../browser/random-seed.ts";
import { loadDictionary } from "../browser/word-lists.ts";
import { dealGame, replayTurn, startGame, type Game } from "../engine/game.ts";
import { seededRandom } from "../engine/random.ts";
import type { EndCause } from "../runner/bot.ts";
import { playBotTurn } from "../runner/play-bot-game.ts";
import type { ReplayGame } from "../server/results.ts";

/** Where the words of a watched game come from. */
export type Player = {
  deal(): Game;
  /** Returns what went wrong, if anything did. */
  load(): Promise<string | undefined>;
  play(game: Game): Promise<{ game: Game } | { endedEarly: string }>;
  stop(): void;
};

/** A bot that runs in this browser and plays a new game. */
export function livePlayer(code: string): Player {
  const bot = new BrowserBot(code);
  const random = seededRandom(randomSeed());
  return {
    deal: () => startGame(random),
    load: async () => (await Promise.all([bot.load(), loadDictionary()]))[0],
    play: async (game) => playBotTurn(bot, game, await loadDictionary(), random),
    stop: () => bot.stop(),
  };
}

/** What everyone is told. The exact reason can quote the code, so only the bot's owner gets it. */
const ENDINGS: Record<EndCause, string> = {
  late: "the bot took longer than half a second",
  illegal: "the bot made a move that the rules do not allow",
  failed: "the bot's code failed",
};

/** A judged game, played again as it was. */
export function replayPlayer({ rack, turns, ended }: ReplayGame): Player {
  return {
    deal: () => dealGame(rack),
    load: async () => undefined,
    play: async (game) => {
      const turn = turns[game.turns.length];
      return turn ? { game: replayTurn(game, turn) } : { endedEarly: ENDINGS[ended!] };
    },
    stop: () => {},
  };
}
