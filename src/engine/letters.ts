import letters from "../../data/letters.json" with { type: "json" };

export const BLANK = "?";

const LETTERS: Readonly<Record<string, { count: number; value: number }>> = letters;

export function startingBag(): string[] {
  return Object.entries(LETTERS).flatMap(([letter, { count }]) => Array<string>(count).fill(letter));
}

/** Every letter is present, so a letter that has run out reads 0. */
export function countLetters(tiles: readonly string[]): Record<string, number> {
  const counts = Object.fromEntries(Object.keys(LETTERS).map((letter) => [letter, 0]));
  for (const tile of tiles) counts[tile] = (counts[tile] ?? 0) + 1;
  return counts;
}

/** On the board a blank is the lowercase letter it stands for, which is worth 0. */
export function letterValue(letter: string): number {
  return LETTERS[letter]?.value ?? 0;
}
