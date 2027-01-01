import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { freePort, startPostgres } from "../scripts/postgres.ts";
import type { RunReferee } from "../src/judge/run-referee.ts";
import type { RefereeMessage } from "../src/referee/protocol.ts";
import { Database } from "../src/server/database.ts";
import { judgeWaiting } from "../src/server/judge-queue.ts";
import { createPerson, findPerson } from "../src/server/person.ts";
import { readLeaderboard, readOwnSubmission, readReplays } from "../src/server/results.ts";
import { checkName, LONGEST_QUEUE, NotAccepted, submitBot } from "../src/server/submit-bot.ts";

const folder = mkdtempSync(join(tmpdir(), "database-"));
const postgres = await startPostgres(folder, await freePort());
const database = new Database(postgres.url);
after(async () => {
  await database.close();
  postgres.process.kill("SIGINT");
  await once(postgres.process, "exit");
  rmSync(folder, { recursive: true });
});

let ann: string;
let ben: string;
before(() => database.query("select 1"));
beforeEach(async () => {
  await database.query("truncate people, bots, submissions, games");
  ann = (await createPerson(database)).id;
  ben = (await createPerson(database)).id;
});

/**
 * Stands in for a referee, whose own games test/judge.test.ts plays. In this one a bot's first
 * move is illegal in every game, which scores 0.
 */
function referee(stopAfter = Infinity) {
  const asked: { key: string; games: number[] }[] = [];
  const run: RunReferee = async (job, code, onLine) => {
    asked.push(job);
    const send = (message: RefereeMessage) => onLine(JSON.stringify(message));
    for (const number of job.games.slice(0, stopAfter)) {
      send({ kind: "game", number, moves: [], ending: { cause: "illegal", reason: `illegal move near ${code}` }, slowestMs: 9 });
    }
    if (stopAfter < job.games.length) throw new Error("The server went away.");
    send({ kind: "done" });
  };
  return { run, asked };
}

const refusesToLoad: RunReferee = async (_job, _code, onLine) => {
  onLine(JSON.stringify({ kind: "refused", reason: "SyntaxError" }));
  onLine(JSON.stringify({ kind: "done" }));
};

let codes = 0;
const newCode = () => `# version ${codes++}`;
const submit = (person: string, name: string, code = newCode()) => submitBot(database, person, { name, code });

/** Has a bot judged and then gives it a score. */
async function ranked(person: string, name: string, total: number, best: number): Promise<string> {
  const id = await submit(person, name);
  await judgeWaiting(database, referee().run);
  await database.query("update submissions set total = $2, best = $3 where id = $1", [id, total, best]);
  return id;
}

async function board(): Promise<[name: string, average: number][]> {
  const { bots } = await readLeaderboard(database, undefined, 100);
  assert.deepEqual(bots.map(({ rank }) => rank), bots.map((_, index) => index + 1));
  return bots.map(({ name, average }) => [name, average]);
}

test("a name belongs to the first person who uses it, whatever its capitals", async () => {
  await submit(ann, "Parallel Parker");
  await assert.rejects(submit(ben, "parallel  PARKER"), /This name is taken/);
  assert.equal((await checkName(database, ben, "PARALLEL PARKER")).state, "taken");
  assert.equal((await checkName(database, ann, "PARALLEL PARKER")).state, "yours");
  assert.equal((await checkName(database, ben, "Parallel")).state, "free");
});

test("two people who want a name at the same moment do not both get it", async () => {
  const results = await Promise.allSettled([submit(ann, "Otto"), submit(ben, "otto")]);
  const refusals = results.filter((result) => result.status === "rejected").map(({ reason }) => String(reason));
  assert.deepEqual(refusals, ["Error: This name is taken."]);
});

test("a name has 3 to 24 plain characters and is not rude", async () => {
  for (const name of ["ab", "x".repeat(25), "Оtto", "...", "fuck off", "f.u.c.k"]) {
    await assert.rejects(submit(ann, name), NotAccepted, `${name} was accepted`);
  }
  for (const name of ["abc", "x".repeat(24), "Q's No. 1-bot!", "Scunthorpe"]) {
    assert.equal((await checkName(database, ann, name)).state, "free", name);
  }
});

test("people who submit at the same moment do not overfill the line", async () => {
  for (let count = 1; count < LONGEST_QUEUE; count++) {
    await submit((await createPerson(database)).id, `Bot ${count}`);
  }
  const people = [ann, ben, (await createPerson(database)).id, (await createPerson(database)).id];
  const results = await Promise.allSettled(people.map((person, index) => submit(person, `Last ${index}`)));
  assert.equal(results.filter(({ status }) => status === "fulfilled").length, 1);
});

// A file can hold 100,000 characters. Work that grows with the square of that takes minutes.
test("a file that is mostly spaces is accepted at once", { timeout: 5_000 }, async () => {
  const code = `a = 1${" ".repeat(99_000)}+ 2`;
  const id = await submit(ann, "Otto", code);
  const stored = await database.query(
    "select name, status, code from submissions join bots on bots.id = bot_id where submissions.id = $1",
    [id],
  );
  assert.deepEqual(stored, [{ name: "Otto", status: "queued", code }]);
});

test("a person can submit five times a day, and others still can", async () => {
  for (const name of ["Bot 1", "Bot 2", "Bot 3", "Bot 4", "Bot 5"]) await submit(ann, name);
  await assert.rejects(submit(ann, "Bot 6"), /5 times a day/);
  await submit(ben, "Bot 6");
  await database.query("update submissions set created_at = now() - interval '25 hours' where person_id = $1", [ann]);
  await submit(ann, "Bot 7");
});

test("a bot waits for its own run to end, and a full line takes no more", async () => {
  await submit(ann, "Otto");
  await assert.rejects(submit(ann, "Otto"), /being judged now/);
  for (let count = 1; count < LONGEST_QUEUE; count++) {
    await submit((await createPerson(database)).id, `Bot ${count}`);
  }
  await assert.rejects(submit(ben, "Late Comer"), /Many bots are waiting/);
});

test("the same code is not judged twice, even with other spaces at the ends of its lines", async () => {
  const first = await submit(ann, "Otto", "a = 1\nb = 2\n");
  await assert.rejects(submit(ann, "Another", "a = 1  \r\nb = 2"), /already submitted this code/);

  await database.query("update submissions set status = 'failed' where id = $1", [first]);
  await submit(ann, "Otto", "a = 1\nb = 2\n");
});

test("a newer version replaces the score, even when it is lower", async () => {
  await ranked(ann, "Otto", 500, 90);
  await ranked(ann, "OTTO", 300, 50);
  assert.deepEqual(await board(), [["OTTO", 30]]);
});

test("a version that does not load leaves the earlier score", async () => {
  await ranked(ann, "Otto", 500, 90);
  const id = await submit(ann, "Otto");
  await judgeWaiting(database, refusesToLoad);
  const submission = await readOwnSubmission(database, ann, id);
  assert.deepEqual([submission?.status, submission?.problem, submission?.rank], ["refused", "SyntaxError", null]);
  assert.deepEqual(await board(), [["Otto", 50]]);
});

test("equal averages rank by the best game, and then the earlier one is first", async () => {
  await ranked(ann, "Early", 400, 80);
  await ranked(ann, "Late", 400, 80);
  await ranked(ben, "Higher Best", 400, 95);
  await ranked(ben, "Higher Average", 401, 60);
  assert.deepEqual(await board(), [["Higher Average", 40.1], ["Higher Best", 40], ["Early", 40], ["Late", 40]]);
});

const waitNoMore = () => database.query("update submissions set wait_until = now()");

test("a run that the server broke goes on with the missing games and the same letters", async () => {
  const id = await submit(ann, "Otto");
  const broken = referee(3);
  await judgeWaiting(database, broken.run);
  assert.equal((await readOwnSubmission(database, ann, id))?.status, "queued");
  assert.deepEqual(await board(), []);

  await waitNoMore();
  const working = referee();
  await judgeWaiting(database, working.run);
  assert.deepEqual(working.asked, [{ key: broken.asked[0]!.key, games: [4, 5, 6, 7, 8, 9, 10] }]);
  assert.deepEqual(await board(), [["Otto", 0]]);
});

test("after three broken runs there is no score, and nothing counts against the person", async () => {
  const code = newCode();
  const id = await submit(ann, "Otto", code);
  // The bot played in each run before the judge failed.
  const broken = referee(2);
  for (let attempt = 1; attempt <= 4; attempt++) {
    await judgeWaiting(database, broken.run);
    await waitNoMore();
  }
  assert.equal(broken.asked.length, 3);
  assert.equal((await readOwnSubmission(database, ann, id))?.status, "failed");
  assert.deepEqual(await board(), []);

  await submit(ann, "Otto", code);
  for (const name of ["Bot 2", "Bot 3", "Bot 4", "Bot 5"]) await submit(ann, name);
});

test("a run whose site disappeared is taken over, and cannot write any more", async () => {
  const id = await submit(ann, "Otto");
  const savedGames = async () => (await readOwnSubmission(database, ann, id))!.games;
  const { promise: held, resolve: release } = Promise.withResolvers<void>();
  const lost = judgeWaiting(database, async (job, code, onLine, signal) => {
    const lines: string[] = [];
    await referee().run(job, `the lost run of ${code}`, (line) => lines.push(line), signal);
    lines.splice(0, 1).forEach(onLine);
    await held;
    // Without the games that the second run has played by now.
    lines.slice(3).forEach(onLine);
  });
  while ((await savedGames()).length === 0);
  await waitNoMore();
  // The second run stops after 3 games, so the first could still fill in the others.
  await judgeWaiting(database, referee(3).run);
  release();
  await lost;
  const submission = await readOwnSubmission(database, ann, id);
  assert.equal(submission?.status, "queued");
  assert.deepEqual(submission.games.map(({ number, reason }) => [number, /lost/.test(reason!)]), [[1, true], [2, false], [3, false], [4, false]]);
});

test("at most four bots are judged at the same time", async () => {
  for (const name of ["Bot 1", "Bot 2", "Bot 3", "Bot 4", "Bot 5"]) await submit(ann, name);
  const { promise: held, resolve: release } = Promise.withResolvers<void>();
  let running = 0;
  let most = 0;
  const { promise: full, resolve: fill } = Promise.withResolvers<void>();
  const { promise: tooMany, resolve: overfill } = Promise.withResolvers<void>();
  const run: RunReferee = async (job, code, onLine, signal) => {
    most = Math.max(most, ++running);
    if (running === 4) fill();
    if (running === 5) overfill();
    await held;
    await referee().run(job, code, onLine, signal);
    running--;
  };
  const four = [1, 2, 3, 4].map(() => judgeWaiting(database, run));
  await full;
  const fifth = judgeWaiting(database, run);
  await Promise.race([fifth, tooMany]);
  release();
  await Promise.all([...four, fifth]);
  assert.equal(most, 4);
  assert.equal((await board()).length, 5);
});

// Intent: the leaderboard shows a bot's play to everyone and its code to nobody else. The
// stand-in's reason quotes the code, as Python's errors do.
test("what everyone can read holds no code, and only its owner sees a submission", async () => {
  const id = await submit(ann, "Otto", "secret = 'plan'");
  await judgeWaiting(database, referee().run);
  const { bots } = await readLeaderboard(database, ben, 10);
  const replays = await readReplays(database, bots[0]!.id);
  assert.equal(replays?.games.length, 10);
  assert.doesNotMatch(JSON.stringify([bots, replays]), /secret|plan/);
  assert.equal(await readOwnSubmission(database, ben, id), undefined);
  assert.match((await readOwnSubmission(database, ann, id))!.games[0]!.reason!, /secret = 'plan'/);
});

test("the database alone does not let anyone act for a person", async () => {
  const { id, token } = await createPerson(database);
  assert.equal(await findPerson(database, token), id);
  const rows = await database.query("select * from people");
  assert.ok(!JSON.stringify(rows).includes(token));
  assert.equal(await findPerson(database, token.replace(/^./, (first) => (first === "A" ? "B" : "A"))), undefined);
});
