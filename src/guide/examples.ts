import type { Board } from "../engine/board.ts";
import type { Move } from "../engine/move.ts";

/** A move in the guide. test/guide.test.ts checks that each one scores what the guide says. */
export type Example = { before: Board; rack: readonly string[]; move: Move };

export function boardAfter({ before, move }: Example): Board {
  return { ...before, ...Object.fromEntries(move.map(([letter, [column, row]]) => [`${column}${row}`, letter])) };
}

export function newSquares({ move }: Example): ReadonlySet<string> {
  return new Set(move.map(([, [column, row]]) => `${column}${row}`));
}

/** The list that make_move() returns for a move. */
export function moveAsPython(move: Move): string {
  return `[${move.map(([letter, [column, row]]) => `("${letter}", ("${column}", ${row}))`).join(",\n ")}]`;
}

export const CAT: Example = {
  before: {},
  rack: ["C", "A", "T", "S", "I", "E", "Z"],
  move: [
    ["C", ["H", 8]],
    ["A", ["I", 8]],
    ["T", ["J", 8]],
  ],
};

export const SIZE_AND_CATS: Example = {
  before: boardAfter(CAT),
  rack: ["S", "I", "E", "Z", "O", "N", "?"],
  move: [
    ["S", ["K", 8]],
    ["I", ["K", 9]],
    ["Z", ["K", 10]],
    ["E", ["K", 11]],
  ],
};

export const SQUAD: Example = {
  before: {
    E7: "A", E8: "B", E9: "A", E10: "C", E11: "I",
    F8: "E", G8: "E", H8: "F",
    H7: "O", I7: "L", J7: "I", K7: "O",
    F10: "I", G10: "A", H10: "O",
  },
  rack: ["S", "Q", "U", "A", "D", "E", "R"],
  move: [
    ["S", ["K", 8]],
    ["Q", ["L", 8]],
    ["U", ["M", 8]],
    ["A", ["N", 8]],
    ["D", ["O", 8]],
  ],
};

export const QUIZ: Example = {
  before: {},
  rack: ["Q", "U", "?", "Z", "E", "T", "R"],
  move: [
    ["Q", ["H", 8]],
    ["U", ["I", 8]],
    ["i", ["J", 8]],
    ["Z", ["K", 8]],
  ],
};
