import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createDictionary } from "../src/engine/dictionary.ts";
import { checkMove } from "../src/engine/move.ts";
import { CAT, QUIZ, SIZE_AND_CATS, SQUAD } from "../src/guide/examples.ts";

// Intent: the guide teaches the scoring, so its sums have to be what the game gives.
const dictionary = createDictionary(
  ...["enable.txt", "additions.txt"].map((name) => readFileSync(new URL(`../data/${name}`, import.meta.url), "utf8")),
);

const EXAMPLES = [
  ["CAT", CAT, { CAT: 10 }],
  ["SIZE", SIZE_AND_CATS, { SIZE: 26, CATS: 6 }],
  ["SQUAD", SQUAD, { SQUAD: 75, OS: 2 }],
  ["QUIZ with a blank", QUIZ, { QUIZ: 42 }],
] as const;

for (const [name, { before, rack, move }, words] of EXAMPLES) {
  test(`the guide's sum for ${name} is the game's`, () => {
    const result = checkMove(before, rack, move, dictionary);
    assert.ok(result.legal);
    assert.deepEqual(Object.fromEntries(result.words.map(({ word, points }) => [word, points])), words);
  });
}
