export type Dictionary = { has(word: string): boolean };

/** Takes the text of word lists with one word per line. Capitals do not matter. */
export function createDictionary(...lists: string[]): Dictionary {
  const words = new Set(lists.flatMap((list) => list.toUpperCase().split(/\s+/)));
  words.delete("");
  return { has: (word) => words.has(word.toUpperCase()) };
}
