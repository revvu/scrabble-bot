import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { dealGame, replayTurn, startGame } from "../src/engine/game.ts";
import { acceptsBotsFrom, chooseReferee } from "../src/judge/choose-referee.ts";
import { checkGame, judgeBot, type JudgedGame } from "../src/judge/judge-bot.ts";
import { judgeFiles } from "../src/judge/judge-files.ts";
import { runLocalReferee } from "../src/judge/local-referee.ts";
import type { RunReferee } from "../src/judge/run-referee.ts";
import { runInSandbox, type JudgingSandbox } from "../src/judge/sandbox-referee.ts";
import type { GameReport } from "../src/referee/protocol.ts";
import { secretRandom } from "../src/referee/secret-random.ts";
import { loadDictionary } from "../src/runner/word-lists.ts";

// With this key, games 1 and 2 both start with C, A and T on the rack.
const KEY = "fixture/662";
const PLAYS_CAT = `
def make_move(board, rack, bag, words_left):
    if words_left == 7:
        return [("C", ("H", 8)), ("A", ("I", 8)), ("T", ("J", 8))]
`;
const SAMPLE = readFileSync("bots/first_word.py", "utf8");

async function judge(code: string, run: RunReferee, count: number) {
  const games: JudgedGame[] = [];
  const refused = await judgeBot({
    run,
    code,
    key: KEY,
    games: Array.from({ length: count }, (_, index) => index + 1),
    onGame: async (game) => void games.push(game),
  });
  return { games, refused };
}

// Intent: a bot's first late move, illegal move or crash ends its game, and it keeps the points
// it had by then.
const ENDINGS = [
  ["late", "    while True: pass", /^no move within 0.5 seconds$/],
  ["illegal", "    return [('Q', ('H', 9))]", /is not on the rack|not a word/],
  ["failed", "    raise ValueError('no idea')", /ValueError: no idea$/],
] as const;
for (const [cause, secondMove, reason] of ENDINGS) {
  test(`a judged game that ends ${cause} keeps its points, and the next game is played`, async () => {
    const { games } = await judge(PLAYS_CAT + secondMove, runLocalReferee, 2);
    // (C3 + A1 + T1) x 2 on the center square.
    assert.deepEqual(games.map(({ number, game, ending }) => [number, game.score, ending?.cause]), [[1, 10, cause], [2, 10, cause]]);
    for (const { ending } of games) assert.match(ending!.reason, reason);
  });
}

test("a file that does not load is refused with the reason", async () => {
  const { games, refused } = await judge("def make_move(", runLocalReferee, 2);
  assert.match(refused ?? "", /SyntaxError/);
  assert.deepEqual(games, []);
});

// Intent: ten games with letters drawn at random, and a run that the server broke
// is repeated without a second draw.
test("a judged game repeats its letters with the same key only", () => {
  const rack = (key: string, number: number) => startGame(secretRandom(key, number)).rack.join("");
  assert.equal(rack(KEY, 1), "AEECLTT");
  assert.notEqual(rack(KEY, 2), "AEECLTT");
  assert.notEqual(rack("fixture/663", 1), "AEECLTT");
});

// Intent: if the server itself fails, no score is recorded. This bot stops the
// referee, which it can do only where nothing seals it in.
test("a run whose referee stops is a failure of the judge, and its finished games stand", async () => {
  const stopsReferee = `import os
games = 0
def make_move(board, rack, bag, words_left):
    global games
    games += words_left == 7
    if games == 2: os.kill(os.getppid(), 9)
    return []
`;
  const games: number[] = [];
  const judging = judgeBot({
    run: runLocalReferee,
    code: stopsReferee,
    key: KEY,
    games: [1, 2],
    onGame: async ({ number }) => void games.push(number),
  });
  await assert.rejects(judging, /The referee stopped \(SIGKILL\)/);
  assert.deepEqual(games, [1]);
});

// Intent: the website plays every returned move through the rules before it saves
// a score, so a report from the machine the bot ran on is never simply believed.
test("a reported game that breaks the rules is not counted", () => {
  const dictionary = loadDictionary();
  const report = (word: string, more: Partial<GameReport> = {}): GameReport => ({
    number: 1,
    moves: [[...word].map((letter, index) => [letter, ["HIJKLMN"[index]!, 8]] as const)],
    ending: { cause: "late", reason: "no move within 0.5 seconds" },
    slowestMs: 500,
    ...more,
  });
  assert.equal(checkGame(KEY, report("CAT"), dictionary).game.score, 10);
  assert.throws(() => checkGame(KEY, report("QUIZ"), dictionary), /illegal move: Q is not on the rack/);
  assert.throws(() => checkGame(KEY, report("TCA"), dictionary), /illegal move: TCA is not a word/i);
  assert.throws(() => checkGame(KEY, report("CAT", { ending: undefined }), dictionary), /ended at the wrong word/);
  const eight = Array.from({ length: 8 }, () => []);
  assert.throws(() => checkGame(KEY, report("CAT", { moves: eight, ending: undefined }), dictionary), /the game is over/);
});

// Intent: anyone can watch the games that were judged, so a replay ends on the judged board.
test("a stored game replays to the same letters, board and score", async () => {
  const swaps = SAMPLE.replace("    letters =", '    if words_left == 4: return [(rack[0], ("A", -1))]\n    letters =');
  const { games } = await judge(swaps, runLocalReferee, 3);
  for (const { game, firstRack } of games) {
    assert.equal(game.turns.length, 7);
    const replayed = game.turns.reduce(replayTurn, dealGame(firstRack));
    assert.deepEqual(
      { ...replayed, rack: [...replayed.rack].sort(), bag: [...replayed.bag].sort() },
      { ...game, rack: [...game.rack].sort(), bag: [...game.bag].sort() },
    );
  }
});

// Intent: nobody else's bot runs on a developer's computer.
test("a judge without a sealed server needs its own computer's database and pages", () => {
  const local = { NODE_ENV: "production", JUDGE: "local" } as const;
  for (const url of ["postgresql://a@127.0.0.1:54329/b", "postgres://localhost/b"]) {
    assert.equal(chooseReferee({ ...local, DATABASE_URL: url }), runLocalReferee);
  }
  for (const url of ["postgresql://a@db.example.com/b", "postgres://localhost/b?host=db.example.com", "host=db"]) {
    assert.throws(() => chooseReferee({ ...local, DATABASE_URL: url }), /needs a database on this computer/, url);
  }
  for (const host of ["localhost:3000", "127.0.0.1:3000", "[::1]:3000"]) assert.ok(acceptsBotsFrom(host, local), host);
  for (const host of ["192.168.1.5:3000", "localhost.example.com", null]) assert.ok(!acceptsBotsFrom(host, local), `${host}`);
  assert.ok(acceptsBotsFrom("bots.example.com", { NODE_ENV: "production" }));
});

test("a run that is called off leaves no bot behind", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "called-off-"));
  const file = join(folder, "bot");
  const loops = `import os
open(${JSON.stringify(file)}, "w").write(str(os.getpid()))
games = 0
def make_move(board, rack, bag, words_left):
    global games
    games += words_left == 7
    while games == 2: pass
    return []
`;
  const calledOff = new AbortController();
  const run = runLocalReferee({ key: KEY, games: [1, 2] }, loops, () => calledOff.abort(new Error("called off")), calledOff.signal);
  await assert.rejects(run, /called off/);
  const pid = Number(readFileSync(file, "utf8"));
  const isRunning = () => {
    try {
      return process.kill(pid, 0);
    } catch {
      return false;
    }
  };
  t.after(() => {
    if (isRunning()) process.kill(pid, "SIGKILL");
    rmSync(folder, { recursive: true });
  });
  // A stopped process is listed until the system has cleared it away.
  for (const end = performance.now() + 2_000; isRunning() && performance.now() < end; ) await setImmediate();
  assert.ok(!isRunning());
});

// Intent: hostile bots show that the sealed server holds.
test("a hostile bot passes only when its attack was tried to the end", async (t) => {
  t.mock.method(console, "log", () => {});
  const folder = mkdtempSync(join(tmpdir(), "hostile-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const passes = async (ending: string) => {
    const file = join(folder, "bot.py");
    await writeFile(file, `# Expect: failed: .*RuntimeError: HELD$\ndef make_move(board, rack, bag, words_left):\n    ${ending}\n`);
    return judgeFiles(runLocalReferee, [file]);
  };
  assert.equal(await passes('raise RuntimeError("HELD")'), true);
  assert.equal(await passes('raise RuntimeError("REACHED /etc/shadow")'), false);
  assert.equal(await passes('raise ImportError("no module named socket")'), false);
  assert.equal(await passes("return []"), false);
});

test("bots are judged without a sealed server only for JUDGE=local, and never on Vercel", () => {
  assert.throws(() => chooseReferee({ NODE_ENV: "production", JUDGE: "local", VERCEL: "1" }), /Vercel refuses it/);
  assert.throws(() => chooseReferee({ NODE_ENV: "production", JUDGE: "locale" }), /can be "sandbox" or "local"/);
  assert.equal(chooseReferee({ NODE_ENV: "production", JUDGE: "local" }), runLocalReferee);
  assert.notEqual(chooseReferee({ NODE_ENV: "production", VERCEL: "1" }), runLocalReferee);
});

/**
 * Stands in for a sandbox: a new folder on this computer, without the separate users. Only Linux
 * can show that those keep a bot in, with `npm run judge:vercel -- bots/hostile/*.py`.
 */
function folderSandbox() {
  const folder = mkdtempSync(join(tmpdir(), "sandbox-"));
  after(() => rmSync(folder, { recursive: true, force: true }));
  const state = { folder, stopped: false };
  const sandbox: JudgingSandbox = {
    async writeFiles(files) {
      for (const { path, content } of files) {
        await mkdir(dirname(join(folder, path)), { recursive: true });
        await writeFile(join(folder, path), content!);
      }
    },
    async runCommand({ cmd, args, stdout, stderr, signal }) {
      const unsealed = args.filter((arg) => arg !== "--sealed");
      const [program, ...rest] = cmd === "nice" ? unsealed.slice(2) : [cmd, ...unsealed];
      const child = spawn(program!, rest, { cwd: folder, signal });
      child.stdout.on("data", (data: Buffer) => stdout?.write(data));
      child.stderr.on("data", (data: Buffer) => stderr?.write(data));
      const [exitCode] = (await once(child, "close")) as [number];
      return { exitCode };
    },
    stop: async () => {
      state.stopped = true;
      return undefined as never;
    },
  };
  return { state, sandbox };
}

test("a sandbox gets every file the referee needs, and is stopped afterwards", async () => {
  const { state, sandbox } = folderSandbox();
  const { games } = await judge(SAMPLE, runInSandbox(async () => sandbox), 2);
  assert.deepEqual(games.map(({ game }) => game.turns.length), [7, 7]);
  assert.ok(!existsSync(join(state.folder, "judge/job/job.json")), "the key that decides the letters is still there");
  assert.ok(state.stopped);
});

test("a sandbox whose referee fails is stopped, and the run is not counted", async () => {
  const { state, sandbox } = folderSandbox();
  const broken = { ...sandbox, runCommand: async () => ({ exitCode: 1 }) };
  await assert.rejects(judge(SAMPLE, runInSandbox(async () => broken), 2), /ended with exit code 1/);
  assert.ok(state.stopped);
});
