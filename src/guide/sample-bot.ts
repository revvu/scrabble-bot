import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Read while the site is built, so that the site shows the same bot as the repository. */
export const SAMPLE_BOT = readFileSync(join(process.cwd(), "bots", "first_word.py"), "utf8");
