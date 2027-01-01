import { chooseReferee } from "../judge/choose-referee.ts";
import { judgeBot, type JudgedGame } from "../judge/judge-bot.ts";
import { JUDGED_GAMES, JUDGING_LIMIT_MS } from "../judge/limits.ts";
import type { RunReferee } from "../judge/run-referee.ts";
import type { Database } from "./database.ts";

const MOST_ATTEMPTS = 3;
const MOST_AT_ONCE = 4;
/** How long a run is trusted without a sign of life from the site that started it. */
const LEASE_SECONDS = 45;
const SIGN_OF_LIFE_MS = 15_000;
/** The time a request has on the server, as the routes set with maxDuration. */
const REQUEST_LIMIT_MS = 300_000;
/** Any number, the same in every copy of this site. */
const QUEUE_LOCK = 7_140_002;

type Claimed = { id: string; code: string; letters_key: string; attempts: number };

/**
 * Judges waiting bots until none is left or this request's time runs out. Every page that waits
 * for a result calls it, so a run whose server disappeared is picked up by the next one.
 */
export async function judgeWaiting(database: Database, run: RunReferee = chooseReferee()): Promise<void> {
  const enoughTimeUntil = performance.now() + REQUEST_LIMIT_MS - JUDGING_LIMIT_MS - 30_000;
  while (performance.now() < enoughTimeUntil) {
    const claimed = await claim(database);
    if (!claimed) return;
    await judge(database, run, claimed);
  }
}

async function claim(database: Database): Promise<Claimed | undefined> {
  return database.transaction(async (client) => {
    await client.query("select pg_advisory_xact_lock($1)", [QUEUE_LOCK]);
    await client.query(
      `update submissions set status = 'failed'
       where status in ('queued', 'judging') and wait_until < now() and attempts >= $1`,
      [MOST_ATTEMPTS],
    );
    const { rows } = await client.query<Claimed>(
      `update submissions
       set status = 'judging', attempts = attempts + 1, wait_until = now() + make_interval(secs => $1)
       where id = (
         select id from submissions
         where status in ('queued', 'judging') and wait_until <= now()
         order by created_at limit 1
       )
       and (select count(*) from submissions where status = 'judging' and wait_until > now()) < $2
       returning id, code, letters_key, attempts`,
      [LEASE_SECONDS, MOST_AT_ONCE],
    );
    return rows[0];
  });
}

async function judge(database: Database, run: RunReferee, { id, code, letters_key, attempts }: Claimed): Promise<void> {
  /** Changes the submission only while this is still the run that judges it. */
  const update = async (change: string, ...values: unknown[]) => {
    const rows = await database.query(
      `update submissions set ${change} where id = $1 and attempts = $2 and status = 'judging' returning id`,
      [id, attempts, ...values],
    );
    if (rows.length === 0) throw new Error("Another run took over.");
  };

  const lost = new AbortController();
  const signOfLife = setInterval(() => {
    update(`wait_until = now() + make_interval(secs => ${LEASE_SECONDS})`).catch((error: unknown) => lost.abort(error));
  }, SIGN_OF_LIFE_MS);
  try {
    const finished = await database.query<{ number: number }>("select number from games where submission_id = $1", [id]);
    const numbers = Array.from({ length: JUDGED_GAMES }, (_, index) => index + 1);
    const refused = await judgeBot({
      run,
      code,
      key: letters_key,
      // Games of an earlier attempt stand. Playing them again would give a bot a second chance.
      games: numbers.filter((number) => !finished.some((game) => game.number === number)),
      onReady: () => update("bot_started = true"),
      onGame: (game) => saveGame(database, id, attempts, game),
      signal: lost.signal,
    });
    if (refused === undefined) await rank(database, id, attempts);
    else await update("status = 'refused', problem = $3", refused);
  } catch (error) {
    console.error(`Submission ${id} was not judged on attempt ${attempts}.`, error);
    // A short wait, since what made it fail may pass.
    await update(
      "status = $3, wait_until = now() + make_interval(secs => 5 * attempts)",
      attempts >= MOST_ATTEMPTS ? "failed" : "queued",
    ).catch((problem: unknown) => console.error(`Submission ${id} was left as it is.`, problem));
  } finally {
    clearInterval(signOfLife);
  }
}

async function saveGame(
  database: Database,
  submissionId: string,
  attempts: number,
  { number, firstRack, game, ending, slowestMs }: JudgedGame,
): Promise<void> {
  const rows = await database.query(
    `insert into games (submission_id, number, score, rack, turns, ended, ended_reason, slowest_ms)
     select id, $3, $4, $5, $6, $7, $8, $9 from submissions
     where id = $1 and attempts = $2 and status = 'judging'
     returning number`,
    [
      submissionId,
      attempts,
      number,
      game.score,
      firstRack,
      JSON.stringify(game.turns),
      ending?.cause,
      ending?.reason,
      slowestMs,
    ],
  );
  if (rows.length === 0) throw new Error("Another run took over.");
}

/** Gives the submission its score and makes it the one that counts, even when it is lower. */
async function rank(database: Database, id: string, attempts: number): Promise<void> {
  await database.transaction(async (client) => {
    const { rows } = await client.query<{ bot_id: string }>(
      `update submissions set status = 'done', total = played.total, best = played.best, worst = played.worst
       from (
         select sum(score) as total, max(score) as best, min(score) as worst, count(*) as games
         from games where submission_id = $1
       ) as played
       where id = $1 and attempts = $2 and status = 'judging' and played.games = $3
       returning bot_id`,
      [id, attempts, JUDGED_GAMES],
    );
    if (!rows[0]) throw new Error("Another run took over, or a game is missing.");
    await client.query("update bots set ranked_submission_id = $1 where id = $2", [id, rows[0].bot_id]);
  });
}
