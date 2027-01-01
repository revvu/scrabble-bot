import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chooseReferee } from "../src/judge/choose-referee.ts";
import { judgeFiles } from "../src/judge/judge-files.ts";
import { runLocalReferee } from "../src/judge/local-referee.ts";
import { runInSandbox } from "../src/judge/sandbox-referee.ts";

/** Judges bot files: node scripts/judge.ts [--sandbox] <files>. With --sandbox, JUDGE is ignored. */

const HOSTILE = fileURLToPath(new URL("../bots/hostile", import.meta.url));

function stopWith(problem: string): never {
  console.error(problem);
  process.exit(1);
}

const files = process.argv.slice(2).filter((argument) => argument !== "--sandbox");
if (files.length === 0) stopWith("Name the bots to judge: npm run judge -- bots/first_word.py");
const run = process.argv.includes("--sandbox") ? runInSandbox() : chooseReferee();
if (run === runLocalReferee && files.some((file) => dirname(resolve(file)) === HOSTILE)) {
  stopWith("The bots in bots/hostile only run on the sealed server: npm run judge:vercel -- bots/hostile/*.py");
}
if (!(await judgeFiles(run, files))) process.exit(1);
