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
  const rack = [...game.rack];
  for (const tile of played.tiles) rack.splice(rack.indexOf(tile), 1);
  return {
    legal,
    game: {
      board: { ...game.board, ...played.placed },
      rack: [...rack, ...drawn],
      // Exchanged tiles go back after the draw, so a swap never returns the same tiles.
      bag: played.kind === "exchange" ? [...left, ...played.tiles] : left,
      wordsLeft: game.wordsLeft - 1,
      score: game.score + played.points,
      turns: [...game.turns, { ...played, drawn }],
    },
  };
}
