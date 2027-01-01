import { BrowserBot } from "../browser/browser-bot.ts";
import { randomSeed } from "../browser/random-seed.ts";
import { runGames } from "../browser/run-games.ts";
import { loadDictionary } from "../browser/word-lists.ts";

/** Plays one game here, so that a slip is found before it uses up a submission. */
export async function quickCheck(code: string, signal: AbortSignal): Promise<string | undefined> {
  let ending: string | undefined;
  const problem = await runGames({
    makeBot: () => new BrowserBot(code),
    copies: 1,
    games: 1,
    seed: randomSeed(),
    dictionary: await loadDictionary(),
    signal,
    onStart: () => {},
    onFinish: (_, { endedEarly }) => (ending = endedEarly),
  });
  return problem ?? ending;
}
