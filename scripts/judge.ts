import { chooseReferee } from "../src/judge/choose-referee.ts";
import { judgeFiles } from "../src/judge/judge-files.ts";

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("Name the bots to judge: npm run judge -- bots/first_word.py");
  process.exit(1);
}
if (!(await judgeFiles(chooseReferee(), files))) process.exit(1);
