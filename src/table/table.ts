import type { Board } from "../engine/board.ts";
import { BLANK, countLetters, startingBag } from "../engine/letters.ts";
import { RACK_SIZE } from "../engine/move.ts";
import type { LetterCounts } from "../components/letter-curve.tsx";
import { FROM_BAG_MS, prefersReducedMotion, STAGGER_MS, TO_BOARD_MS } from "../components/motion.ts";
import { Store } from "./store.ts";

/** Where a tile can lie. */
export type Place = { slot: number } | { square: string };

/** A tile's center and the length of its side, in the window. */
export type Spot = { x: number; y: number; size: number };

export type Flight = { id: number; letter: string; from: Spot; to: Spot; ms: number; land: () => void };

export type TableState = {
  board: Board;
  /** The squares of the last move, or of the one being made. */
  fresh: ReadonlySet<string>;
  targets: ReadonlySet<string>;
  rack: readonly (string | undefined)[];
  counts: LetterCounts;
  before: LetterCounts | undefined;
  curveMs: number;
  flights: readonly Flight[];
};

const NONE: ReadonlySet<string> = new Set();

const EMPTY: TableState = {
  board: {},
  fresh: NONE,
  targets: NONE,
  rack: Array<undefined>(RACK_SIZE).fill(undefined),
  counts: countLetters(startingBag()),
  before: undefined,
  curveMs: 0,
  flights: [],
};

const isBlank = (letter: string) => letter === BLANK || letter !== letter.toUpperCase();

/**
 * What lies on the table, and the tiles on their way. The rules and the score are the game's.
 * Every method that moves tiles resolves when they have landed, or when the table is cleared.
 */
export class Table extends Store<TableState> {
  /** Holds the board, the rack and the bag, so that a tile can be sent from one to another. */
  root: HTMLElement | null = null;
  speed = 1;
  #round = 0;
  #flights = 0;
  /** Slots that a tile is on its way to. */
  readonly #awaited = new Set<number>();

  constructor() {
    super(EMPTY);
  }

  clear(): void {
    this.#round++;
    this.#awaited.clear();
    const { flights } = this.state;
    this.update(EMPTY);
    flights.forEach(({ land }) => land());
  }

  /** The last move's tiles and letters are no longer marked. */
  beginMove(): void {
    this.update({ fresh: NONE, before: undefined });
  }

  letterAt(place: Place): string | undefined {
    return "slot" in place ? this.state.rack[place.slot] : this.state.board[place.square];
  }

  take(place: Place): void {
    if ("slot" in place) return this.#setSlot(place.slot, undefined);
    const { [place.square]: _, ...board } = this.state.board;
    this.update({ board, fresh: without(this.state.fresh, place.square) });
  }

  emptySlot(): number {
    return this.state.rack.findIndex((_, slot) => this.isEmptySlot(slot));
  }

  /** False too for a slot that a tile is on its way to. */
  isEmptySlot(slot: number): boolean {
    return this.state.rack[slot] === undefined && !this.#awaited.has(slot);
  }

  /** The slots that hold these letters, one slot for each. */
  slotsOf(letters: readonly string[]): number[] {
    const slots: number[] = [];
    for (const letter of letters) {
      const wanted = isBlank(letter) ? BLANK : letter;
      slots.push(this.state.rack.findIndex((held, slot) => held === wanted && !slots.includes(slot)));
    }
    return slots;
  }

  /** Sends one tile to a square or a slot. A blank loses its letter on the rack. */
  async send(letter: string, from: Spot | undefined, to: Place): Promise<void> {
    const round = this.#round;
    const inSlot = "slot" in to;
    if (inSlot) this.#awaited.add(to.slot);
    else this.update({ targets: new Set(this.state.targets).add(to.square) });

    await this.#fly(letter, from, this.spotOf(to), inSlot ? FROM_BAG_MS : TO_BOARD_MS);
    if (round !== this.#round) return;

    if (inSlot) {
      this.#awaited.delete(to.slot);
      this.#setSlot(to.slot, isBlank(letter) ? BLANK : letter);
    } else {
      this.update({
        board: { ...this.state.board, [to.square]: letter },
        fresh: new Set(this.state.fresh).add(to.square),
        targets: without(this.state.targets, to.square),
      });
    }
  }

  /** Plays tiles from the rack, one after another. */
  async place(placed: Readonly<Record<string, string>>): Promise<void> {
    const squares = Object.keys(placed);
    const slots = this.slotsOf(Object.values(placed));
    this.update({ targets: new Set(squares) });
    await this.#oneByOne(squares, async (square, index) => {
      const from = { slot: slots[index]! };
      const spot = this.spotOf(from);
      this.take(from);
      await this.send(placed[square]!, spot, { square });
    });
  }

  /** Draws tiles into the empty slots while the curve drops. */
  async draw(letters: readonly string[], counts: LetterCounts): Promise<void> {
    const ms = (STAGGER_MS * Math.max(0, letters.length - 1) + FROM_BAG_MS) / this.speed;
    this.update({ counts, before: this.state.counts, curveMs: ms });
    await this.#oneByOne(letters, (letter) =>
      this.send(letter, this.#spot("[data-bag]"), { slot: this.emptySlot() }),
    );
  }

  async returnToBag(slots: readonly number[]): Promise<void> {
    await this.#oneByOne(slots, async (slot) => {
      const letter = this.state.rack[slot]!;
      const from = this.spotOf({ slot });
      this.take({ slot });
      await this.#fly(letter, from, this.#spot("[data-bag]"), FROM_BAG_MS);
    });
  }

  swapSlots(one: number, other: number): void {
    if (this.#awaited.has(one) || this.#awaited.has(other)) return;
    const rack = [...this.state.rack];
    [rack[one], rack[other]] = [rack[other], rack[one]];
    this.update({ rack });
  }

  spotOf(place: Place): Spot | undefined {
    return this.#spot("slot" in place ? `[data-slot="${place.slot}"]` : `[data-square="${place.square}"]`);
  }

  #spot(selector: string): Spot | undefined {
    const box = this.root?.querySelector(selector)?.getBoundingClientRect();
    // A square and the bag are a little larger than the tile that belongs there.
    const share = selector.includes("slot") ? 1 : selector.includes("square") ? 0.978 : 0.64;
    return box && { x: box.x + box.width / 2, y: box.y + box.height / 2, size: box.width * share };
  }

  #setSlot(slot: number, letter: string | undefined): void {
    this.update({ rack: this.state.rack.with(slot, letter) });
  }

  async #oneByOne<Item>(items: readonly Item[], move: (item: Item, index: number) => Promise<void>) {
    const round = this.#round;
    const wait = prefersReducedMotion() ? 0 : STAGGER_MS / this.speed;
    await Promise.all(
      items.map(async (item, index) => {
        if (wait > 0) await new Promise((resolve) => setTimeout(resolve, index * wait));
        if (round === this.#round) await move(item, index);
      }),
    );
  }

  async #fly(letter: string, from: Spot | undefined, to: Spot | undefined, ms: number): Promise<void> {
    if (!from || !to || prefersReducedMotion()) return;
    const id = this.#flights++;
    await new Promise<void>((land) => {
      const flight = { id, letter, from, to, ms: ms / this.speed, land };
      this.update({ flights: [...this.state.flights, flight] });
    });
    this.update({ flights: this.state.flights.filter((flight) => flight.id !== id) });
  }
}

function without(squares: ReadonlySet<string>, square: string): ReadonlySet<string> {
  return new Set([...squares].filter((other) => other !== square));
}
