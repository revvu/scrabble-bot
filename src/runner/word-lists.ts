import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createDictionary, type Dictionary } from "../engine/dictionary.ts";

export const WORD_LIST_FILES = [
  // Each name is written out, because the website's build takes one file for a name with a
  // variable in it, whatever the variable is.
  new URL("../../data/enable.txt", import.meta.url),
  new URL("../../data/additions.txt", import.meta.url),
].map((url) => fileURLToPath(url));

export function readWordLists(): string[] {
  return WORD_LIST_FILES.map((file) => readFileSync(file, "utf8"));
}

export function loadDictionary(): Dictionary {
  return createDictionary(...readWordLists());
}
