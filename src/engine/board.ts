export const COLUMNS = "ABCDEFGHIJKLMNO";
export const SIZE = 15;
export const CENTER = "H8";

/** Squares already filled, keyed like "H8". A lowercase letter is a blank. */
export type Board = Readonly<Record<string, string>>;

export type Bonus = "double letter" | "triple letter" | "double word" | "triple word";

const LAYOUT = [
  "T..d...T...d..T",
  ".D...t...t...D.",
  "..D...d.d...D..",
  "d..D...d...D..d",
  "....D.....D....",
  ".t...t...t...t.",
  "..d...d.d...d..",
  "T..d...D...d..T",
  "..d...d.d...d..",
  ".t...t...t...t.",
  "....D.....D....",
  "d..D...d...D..d",
  "..D...d.d...D..",
  ".D...t...t...D.",
  "T..d...T...d..T",
];

const BONUSES: Readonly<Record<string, Bonus>> = {
  d: "double letter",
  t: "triple letter",
  D: "double word",
  T: "triple word",
};

/** Both are counted from 0, from the top left square, A1. */
export function squareAt(column: number, row: number): string {
  return `${COLUMNS[column]}${row + 1}`;
}

export function bonusAt(column: number, row: number): Bonus | undefined {
  return BONUSES[LAYOUT[row]?.[column] ?? ""];
}
