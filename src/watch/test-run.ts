import { BrowserBot } from "../browser/browser-bot.ts";
import { randomSeed } from "../browser/random-seed.ts";
import { runGames } from "../browser/run-games.ts";
import { loadDictionary } from "../browser/word-lists.ts";
import type { BotGame } from "../runner/play-bot-game.ts";
import { Store } from "../table/store.ts";

export const TEST_GAMES = 50;

export type TestGame = "waiting" | "playing" | BotGame;

export type TestRunState = {
  games: readonly TestGame[];
  phase: "starting" | "running" | "stopped" | "finished";
  /** Why the bot could not play at all. */
  problem: string | undefined;
  /** Milliseconds, from the games finished so far. */
  timeLeft: number | undefined;
};

const START: TestRunState = {
  games: Array<TestGame>(TEST_GAMES).fill("waiting"),
  phase: "starting",
  problem: undefined,
  timeLeft: undefined,
};

/** Each copy keeps a processor busy. Using them all would make a good bot late. */
function copiesForThisComputer(): number {
  return Math.min(4, Math.max(1, Math.floor(navigator.hardwareConcurrency / 2)));
}

export class TestRun extends Store<TestRunState> {
  readonly #source: string;
  #stopping = new AbortController();

  constructor(source: string) {
    super(START);
    this.#source = source;
  }

  async start(): Promise<void> {
    this.#stopping.abort();
    const { signal } = (this.#stopping = new AbortController());
    this.update(START);
    let startedAt = 0;
    try {
      const problem = await runGames({
        makeBot: () => new BrowserBot(this.#source),
        copies: copiesForThisComputer(),
        games: TEST_GAMES,
        seed: randomSeed(),
        dictionary: await loadDictionary(),
        signal,
        onStart: (index) => {
          startedAt ||= performance.now();
          this.#setGame(index, "playing");
        },
        onFinish: (index, result) => {
          this.#setGame(index, result);
          const finished = finishedGames(this.state.games).length;
          const perGame = (performance.now() - startedAt) / finished;
          this.update({ timeLeft: perGame * (TEST_GAMES - finished) });
        },
      });
      if (!signal.aborted) this.update({ phase: problem === undefined ? "finished" : "stopped", problem });
    } catch (error) {
      if (!signal.aborted) this.update({ phase: "stopped", problem: String(error) });
    }
  }

  /** Keeps the games that are finished. */
  stop(): void {
    this.#stopping.abort();
    const games = this.state.games.map((game) => (game === "playing" ? "waiting" : game));
    this.update({ games, phase: "stopped", timeLeft: undefined });
  }

  #setGame(index: number, game: TestGame): void {
    this.update({ games: this.state.games.with(index, game), phase: "running" });
  }
}

export function finishedGames(games: readonly TestGame[]): BotGame[] {
  return games.filter((game) => typeof game === "object");
}
