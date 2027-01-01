import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { promisify } from "node:util";

const root = fileURLToPath(new URL("..", import.meta.url));

async function run(...args: string[]): Promise<string> {
  const { stdout } = await promisify(execFile)(process.execPath, ["src/cli.ts", ...args], { cwd: root });
  return stdout;
}

const scoreLines = (output: string) => output.split("\n").filter((line) => line.startsWith("Game"));

// Intent: a person can run a Python bot from a terminal for any number of seeded random games and
// see its scores, and the sample bot averages what the documents say.
test("the sample bot averages roughly 43 over 300 games with no illegal move", async () => {
  const output = await run("bots/first_word.py", "--games", "300", "--seed", "sample");
  const lines = scoreLines(output);
  assert.equal(lines.length, 300);
  assert.deepEqual(lines.filter((line) => !/^Game +\d+ +\d+ points$/.test(line)), []);
  const average = Number(/^Average (.+)$/m.exec(output)?.[1]);
  // 300 games move the average by about 1.5 either way, so 6 is four times that.
  assert.ok(Math.abs(average - 43) < 6, `average ${average}`);
});

test("a seed repeats its games, and a run without one does not", async () => {
  const bot = ["bots/first_word.py", "--games", "5"];
  const [first, again, free, freeAgain] = await Promise.all([
    run(...bot, "--seed", "a"),
    run(...bot, "--seed", "a"),
    run(...bot),
    run(...bot),
  ]);
  assert.deepEqual(scoreLines(first!), scoreLines(again!));
  assert.notDeepEqual(scoreLines(free!), scoreLines(freeAgain!));
});

test("a wrong command says what to change and fails", async () => {
  await assert.rejects(run("bots/none.py"), /There is no file at/);
  await assert.rejects(run("bots/first_word.py", "--games", "0"), /whole number from 1/);
});

// Intent: closing the terminal window left a looping bot running with nothing to time it out.
test("a bot stops with the command, whichever signal ends it", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "bots-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const bot = join(folder, "slow.py");
  writeFileSync(
    bot,
    `import time
def make_move(board, rack, bag, words_left):
    print("thinking", flush=True)
    time.sleep(3)
    print("still running", flush=True)
`,
  );
  for (const signal of ["SIGHUP", "SIGINT", "SIGQUIT", "SIGTERM"] as const) {
    const command = spawn(process.execPath, ["src/cli.ts", bot], { cwd: root });
    let printed = "";
    command.stderr.setEncoding("utf8").on("data", (text: string) => {
      if (printed === "") command.kill(signal);
      printed += text;
    });
    // The bot shares this stream, so it closes only once the bot is gone too.
    await once(command, "close");
    assert.equal(printed, "thinking\n", signal);
  }
});
