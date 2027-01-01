import { BrowserBot } from "../browser/browser-bot.ts";
import { randomSeed } from "../browser/random-seed.ts";
import { loadDictionary } from "../browser/word-lists.ts";
import { startGame, type Game } from "../engine/game.ts";
import { countLetters } from "../engine/letters.ts";
import { seededRandom } from "../engine/random.ts";
import { playBotTurn } from "../runner/play-bot-game.ts";
import { Pacer } from "./pacer.ts";
import { Store } from "./store.ts";
import { Table } from "./table.ts";

export const SPEEDS = [1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

/** How long a word stays before the next one, at normal speed. */
const BETWEEN_WORDS_MS = 900;

export type WatchedGameState = {
  game: Game | undefined;
  phase: "starting" | "playing" | "over";
  paused: boolean;
  speed: Speed;
  endedEarly: string | undefined;
};

/** One game that a bot plays while a person watches. */
export class WatchedGame extends Store<WatchedGameState> {
  readonly table = new Table();
  readonly #source: string;
  #pacer = new Pacer();
  #bot: BrowserBot | undefined;

  constructor(source: string, speed: Speed = 1) {
    super({ game: undefined, phase: "starting", paused: false, speed, endedEarly: undefined });
    this.#source = source;
    this.table.speed = speed;
  }

  async start(): Promise<void> {
    this.stop();
    const bot = (this.#bot = new BrowserBot(this.#source));
    const pacer = (this.#pacer = new Pacer());
    const stopped = () => this.#bot !== bot;

    const random = seededRandom(randomSeed());
    let game = startGame(random);
    this.update({ game, phase: "starting", paused: false, endedEarly: undefined });
    const dealt = this.table.draw(game.rack, countLetters(game.bag));

    try {
      const [dictionary, problem] = await Promise.all([loadDictionary(), bot.load(), dealt]);
      if (stopped()) return;
      if (problem !== undefined) return this.#end(problem);
      this.update({ phase: "playing" });

      while (game.wordsLeft > 0) {
        await pacer.next(BETWEEN_WORDS_MS / this.state.speed);
        if (stopped()) return;
        const turn = await playBotTurn(bot, game, dictionary, random);
        if (stopped()) return;
        if ("endedEarly" in turn) return this.#end(turn.endedEarly);
        game = turn.game;
        await this.#show(game);
        if (stopped()) return;
      }
      this.#end();
    } catch (error) {
      if (!stopped()) this.#end(error instanceof Error ? error.message : String(error));
    }
  }

  stop(): void {
    this.#bot?.stop();
    this.#bot = undefined;
    this.#pacer.stop();
    this.table.clear();
  }

  setPaused(paused: boolean): void {
    this.#pacer.setPaused(paused);
    this.update({ paused });
  }

  /** Pauses, and plays exactly one word. */
  nextWord(): void {
    this.setPaused(true);
    this.#pacer.step();
  }

  setSpeed(speed: Speed): void {
    this.table.speed = speed;
    this.update({ speed });
  }

  async #show(game: Game): Promise<void> {
    const turn = game.turns.at(-1)!;
    this.table.beginMove();
    if (turn.kind === "exchange") await this.table.returnToBag(this.table.slotsOf(turn.tiles));
    else await this.table.place(turn.placed);
    if (this.#bot === undefined) return;
    this.update({ game });
    await this.table.draw(turn.drawn, countLetters(game.bag));
  }

  #end(endedEarly?: string): void {
    this.#bot?.stop();
    this.update({ phase: "over", endedEarly });
  }
}
