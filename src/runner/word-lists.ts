import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createDictionary, type Dictionary } from "../engine/dictionary.ts";

export const WORD_LIST_FILES = ["enable.txt", "additions.txt"].map((name) =>
  fileURLToPath(new URL(`../../data/${name}`, import.meta.url)),
);

export function readWordLists(): string[] {
  return WORD_LIST_FILES.map((file) => readFileSync(file, "utf8"));
}

export function loadDictionary(): Dictionary {
  return createDictionary(...readWordLists());
}
