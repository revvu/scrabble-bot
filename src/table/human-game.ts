import type { Dictionary } from "../engine/dictionary.ts";
import { playMove, startGame, type Game } from "../engine/game.ts";
import { BLANK, countLetters } from "../engine/letters.ts";
import { checkMove, type LegalMove, type Move } from "../engine/move.ts";
import { seededRandom } from "../engine/random.ts";
import { randomSeed } from "../browser/random-seed.ts";
import { loadDictionary } from "../browser/word-lists.ts";
import { asSentence } from "./sentence.ts";
import { Store } from "./store.ts";
import { Table, type Place, type Spot } from "./table.ts";

export type HumanGameState = {
  game: Game | undefined;
  /** Tiles on the board that are not played yet. A blank is a lowercase letter. */
  held: Readonly<Record<string, string>>;
  /** The slot whose tile goes to the next square that is clicked. */
  chosen: number | undefined;
  /** The slots to swap, while tiles are being chosen for a swap. */
  swapping: ReadonlySet<number> | undefined;
  /** The blank that waits for its letter. */
  blank: { from: Place; square: string } | undefined;
  /** True while tiles are dealt, and while a played word or a swap is being carried out. */
  busy: boolean;
  message: string | undefined;
  dictionary: Dictionary | undefined;
};

const START: HumanGameState = {
  game: undefined,
  held: {},
  chosen: undefined,
  swapping: undefined,
  blank: undefined,
  busy: false,
  message: undefined,
  dictionary: undefined,
};

/** A game that a person plays, without a time limit. */
export class HumanGame extends Store<HumanGameState> {
  readonly table = new Table();
  #random = seededRandom("");
  /** Tiles that a person moved and that have not landed yet. */
  readonly #moving = new Set<Promise<void>>();

  constructor() {
    super(START);
  }

  async start(): Promise<void> {
    this.table.clear();
    this.#random = seededRandom(randomSeed());
    const game = startGame(this.#random);
    this.update({ ...START, game, busy: true, dictionary: this.state.dictionary });
    void this.#loadDictionary();
    await this.#draw(game.rack, game);
  }

  stop(): void {
    this.table.clear();
  }

  /** False while tiles are dealt or a move is carried out, and after the last word. */
  get canMoveTiles(): boolean {
    const { game, busy } = this.state;
    return game !== undefined && game.wordsLeft > 0 && !busy;
  }

  /** The move on the board, when it can be played. */
  legalMove(): LegalMove | undefined {
    const { game, held, dictionary } = this.state;
    if (!game || !dictionary || Object.keys(held).length === 0) return undefined;
    const result = checkMove(game.board, game.rack, readHeld(held), dictionary);
    return result.legal ? result : undefined;
  }

  chooseTile(slot: number): void {
    const { swapping, chosen } = this.state;
    if (!this.canMoveTiles) return;
    if (swapping) {
      const next = new Set(swapping);
      if (!next.delete(slot)) next.add(slot);
      this.update({ swapping: next });
    } else {
      this.update({ chosen: chosen === slot ? undefined : slot, message: undefined });
    }
  }

  chooseSquare(square: string): void {
    const { held, chosen, swapping } = this.state;
    if (!this.canMoveTiles || swapping) return;
    if (square in held) this.#return(square);
    else if (chosen !== undefined) this.move({ slot: chosen }, { square });
  }

  /** Moves a tile. `spot` is where it is now, when a person is dragging it. */
  move(from: Place, to: Place | undefined, spot: Spot | undefined = this.table.spotOf(from)): void {
    const letter = this.table.letterAt(from);
    if (letter === undefined || !this.canMoveTiles) return;
    this.update({ chosen: undefined, message: undefined });
    if (to && "square" in to && this.#isFree(to.square)) {
      if (letter === BLANK) return this.update({ blank: { from, square: to.square } });
      return this.#place(letter, from, to.square, spot);
    }
    if ("square" in from) {
      const wanted = to && "slot" in to && this.table.isEmptySlot(to.slot) ? to.slot : undefined;
      if (to && "slot" in to) return this.#return(from.square, wanted, spot);
      return this.#place(letter, from, from.square, spot);
    }
    if (to && "slot" in to) this.table.swapSlots(from.slot, to.slot);
  }

  nameBlank(letter: string | undefined): void {
    const { blank } = this.state;
    this.update({ blank: undefined });
    if (blank && letter) {
      this.#place(letter.toLowerCase(), blank.from, blank.square, this.table.spotOf(blank.from));
    }
  }

  async takeBack(): Promise<void> {
    if (this.state.busy) return;
    this.update({ message: undefined });
    await Promise.all(this.#moving);
    for (const square of Object.keys(this.state.held)) this.#return(square);
  }

  async play(): Promise<void> {
    const { game, held, dictionary } = this.state;
    if (!game || this.state.busy || Object.keys(held).length === 0) return;
    if (!dictionary) {
      this.update({ message: "The word list is still loading. Try again in a moment." });
      return this.#loadDictionary();
    }
    const result = playMove(game, readHeld(held), dictionary, this.#random);
    if (!result.legal) return this.update({ message: asSentence(result.reason) });

    this.update({ game: result.game, held: {}, chosen: undefined, message: undefined, busy: true });
    await Promise.all(this.#moving);
    await this.#draw(result.game.turns.at(-1)!.drawn, result.game);
  }

  startSwap(): void {
    if (!this.canMoveTiles) return;
    void this.takeBack();
    this.update({ swapping: new Set(), chosen: undefined });
  }

  cancelSwap(): void {
    this.update({ swapping: undefined });
  }

  async swap(): Promise<void> {
    const { game, swapping, dictionary } = this.state;
    if (!game || !swapping || swapping.size === 0 || this.state.busy) return;
    this.update({ busy: true });
    await Promise.all(this.#moving);
    const slots = [...swapping].filter((slot) => this.table.letterAt({ slot }) !== undefined);
    const exchange: Move = slots.map((slot) => [this.table.letterAt({ slot })!, ["A", -1]]);
    // A swap makes no words, so it does not wait for the word list.
    const result = playMove(game, exchange, dictionary ?? { has: () => false }, this.#random);
    if (!result.legal) return this.update({ busy: false, message: asSentence(result.reason) });
    this.update({ game: result.game, swapping: undefined });
    this.table.beginMove();
    await this.table.returnToBag(slots);
    await this.#draw(result.game.turns.at(-1)!.drawn, result.game);
  }

  async #draw(letters: readonly string[], game: Game): Promise<void> {
    await this.table.draw(letters, countLetters(game.bag));
    if (this.state.game === game) this.update({ busy: false });
  }

  async #loadDictionary(): Promise<void> {
    try {
      this.update({ dictionary: await loadDictionary() });
    } catch {
      this.update({ message: "The word list could not be downloaded. Check your connection." });
    }
  }

  #isFree(square: string): boolean {
    return !(square in this.state.held) && !(square in this.state.game!.board);
  }

  #place(letter: string, from: Place, square: string, spot: Spot | undefined): void {
    if (Object.keys(this.state.held).length === 0) this.table.beginMove();
    this.table.take(from);
    this.update({ held: { ...this.#heldWithout(from), [square]: letter } });
    this.#follow(this.table.send(letter, spot, { square }));
  }

  /** Sends a tile back to the rack. */
  #return(square: string, slot?: number, spot = this.table.spotOf({ square })): void {
    const letter = this.table.letterAt({ square });
    if (letter === undefined) return;
    this.table.take({ square });
    this.update({ held: this.#heldWithout({ square }), message: undefined });
    this.#follow(this.table.send(letter, spot, { slot: slot ?? this.table.emptySlot() }));
  }

  #heldWithout(place: Place): Record<string, string> {
    const held = { ...this.state.held };
    if ("square" in place) delete held[place.square];
    return held;
  }

  #follow(move: Promise<void>): void {
    this.#moving.add(move);
    void move.finally(() => this.#moving.delete(move));
  }
}

function readHeld(held: Readonly<Record<string, string>>): Move {
  return Object.entries(held).map(([square, letter]) => [letter, [square[0]!, Number(square.slice(1))]]);
}
