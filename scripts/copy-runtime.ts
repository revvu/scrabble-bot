/** Puts the files that the browser's bot runner fetches into public/runtime. */
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { WORD_LIST_FILES } from "../src/runner/word-lists.ts";

const PYODIDE = dirname(fileURLToPath(import.meta.resolve("pyodide")));
const PYODIDE_FILES = [
  "pyodide.mjs",
  "pyodide.asm.mjs",
  "pyodide.asm.wasm",
  "python_stdlib.zip",
  "pyodide-lock.json",
];

const root = fileURLToPath(new URL("..", import.meta.url));
const target = join(root, "public/runtime");
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
for (const file of [
  ...PYODIDE_FILES.map((name) => join(PYODIDE, name)),
  ...WORD_LIST_FILES,
  join(root, "src/runner/bot_contract.py"),
]) {
  cpSync(file, join(target, basename(file)));
}
