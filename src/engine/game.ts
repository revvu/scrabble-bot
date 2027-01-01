import type { Board } from "./board.ts";
import type { Dictionary } from "./dictionary.ts";
import { startingBag } from "./letters.ts";
import { checkMove, RACK_SIZE, type IllegalMove, type LegalMove, type Move } from "./move.ts";
import type { Random } from "./random.ts";

export const WORDS_PER_GAME = 7;

export type Turn = Omit<LegalMove, "legal"> & { drawn: string[] };

/** A game is a plain value: playing a move returns a new one and leaves the old one as it was. */
export type Game = {
  board: Board;
  rack: readonly string[];
  /** What is left in the bag, in no meaningful order. Each draw picks at random. */
  bag: readonly string[];
  wordsLeft: number;
  score: number;
  turns: readonly Turn[];
};

function draw(bag: readonly string[], count: number, random: Random): { drawn: string[]; left: string[] } {
  const left = [...bag];
  const drawn = [];
  while (drawn.length < count && left.length > 0) {
    drawn.push(...left.splice(Math.floor(random() * left.length), 1));
  }
  return { drawn, left };
}

export function startGame(random: Random): Game {
  const { drawn, left } = draw(startingBag(), RACK_SIZE, random);
  return { board: {}, rack: drawn, bag: left, wordsLeft: WORDS_PER_GAME, score: 0, turns: [] };
}

/** The start of a game whose first rack is already known. */
export function dealGame(rack: readonly string[]): Game {
  return { board: {}, rack, bag: without(startingBag(), rack), wordsLeft: WORDS_PER_GAME, score: 0, turns: [] };
}

function without(tiles: readonly string[], taken: readonly string[]): string[] {
  const left = [...tiles];
  for (const tile of taken) left.splice(left.indexOf(tile), 1);
  return left;
}

function finishTurn(game: Game, turn: Turn, bagAfterDraw: readonly string[]): Game {
  return {
    board: { ...game.board, ...turn.placed },
    rack: [...without(game.rack, turn.tiles), ...turn.drawn],
    // Exchanged tiles go back after the draw, so a swap never returns the same tiles.
    bag: turn.kind === "exchange" ? [...bagAfterDraw, ...turn.tiles] : bagAfterDraw,
    wordsLeft: game.wordsLeft - 1,
    score: game.score + turn.points,
    turns: [...game.turns, turn],
  };
}

/** Repeats a turn that was already checked and scored, without the dictionary or new letters. */
export function replayTurn(game: Game, turn: Turn): Game {
  return finishTurn(game, turn, without(game.bag, turn.drawn));
}

/** An illegal move changes nothing. Whoever runs the game decides what follows from it. */
export function playMove(
  game: Game,
  move: Move,
  dictionary: Dictionary,
  random: Random,
): { legal: true; game: Game } | IllegalMove {
  if (game.wordsLeft === 0) return { legal: false, reason: "the game is over" };
  const result = checkMove(game.board, game.rack, move, dictionary);
  if (!result.legal) return result;

  const { legal, ...played } = result;
  const { drawn, left } = draw(game.bag, played.tiles.length, random);
  return { legal, game: finishTurn(game, { ...played, drawn }, left) };
}
