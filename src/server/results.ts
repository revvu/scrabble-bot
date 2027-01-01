import type { Board } from "../engine/board.ts";
import type { Turn } from "../engine/game.ts";
import type { EndCause } from "../runner/bot.ts";
import type { Database } from "./database.ts";

/**
 * What everyone may see. Nothing here reads a submission's code, its problem or the reason a game
 * ended, which can all quote the code.
 */
export type RankedBot = {
  id: string;
  rank: number;
  name: string;
  average: number;
  best: number;
  worst: number;
  yours: boolean;
};

export type ReplayGame = {
  number: number;
  score: number;
  rack: string[];
  turns: Turn[];
  ended: EndCause | null;
};

export type Replays = { id: string; name: string; average: number; games: ReplayGame[] };

const RANKED = `
  select bots.id, bots.name, bots.person_id, bots.ranked_submission_id, total / 10.0::float8 as average, best, worst,
    (row_number() over (order by total desc, best desc, created_at, bots.id))::int as rank
  from bots join submissions on submissions.id = ranked_submission_id
`;

export async function readLeaderboard(
  database: Database,
  personId: string | undefined,
  limit: number,
): Promise<{ bots: RankedBot[]; more: boolean }> {
  const rows = await database.query<RankedBot>(
    `select id, rank, name, average, best, worst, person_id is not distinct from $1 as yours
     from (${RANKED}) as ranked order by rank limit $2`,
    [personId ?? null, limit + 1],
  );
  return { bots: rows.slice(0, limit), more: rows.length > limit };
}

/** The board at the end of each bot's best game, by the bot's id. */
export async function readBestBoards(database: Database, botIds: string[]): Promise<Record<string, Board>> {
  const rows = await database.query<{ id: string; turns: Turn[] }>(
    `select distinct on (bots.id) bots.id, turns
     from bots join games on submission_id = ranked_submission_id
     where bots.id = any($1) order by bots.id, score desc, number`,
    [botIds],
  );
  return Object.fromEntries(rows.map(({ id, turns }) => [id, Object.assign({}, ...turns.map(({ placed }) => placed))]));
}

/** One person's ranked bots, however far down they are. */
export async function readOwnBots(database: Database, personId: string): Promise<RankedBot[]> {
  return database.query<RankedBot>(
    `select id, rank, name, average, best, worst, true as yours
     from (${RANKED}) as ranked where person_id = $1 order by rank`,
    [personId],
  );
}

export async function readReplays(database: Database, botId: string): Promise<Replays | undefined> {
  const [bot] = await database.query<Omit<Replays, "games"> & { submission: string }>(
    `select bots.id, name, total / 10.0::float8 as average, submissions.id as submission
     from bots join submissions on submissions.id = ranked_submission_id where bots.id = $1`,
    [botId],
  );
  if (!bot) return undefined;
  const { submission, ...rest } = bot;
  const games = await database.query<ReplayGame>(
    "select number, score, rack, turns, ended from games where submission_id = $1 order by number",
    [submission],
  );
  return { ...rest, games };
}

export type OwnSubmission = {
  id: string;
  botId: string;
  name: string;
  status: "queued" | "judging" | "done" | "refused" | "failed";
  problem: string | null;
  /** How many bots are judged first. */
  ahead: number;
  games: { number: number; score: number; ended: EndCause | null; reason: string | null; slowestMs: number }[];
  /** Its place on the leaderboard, while this is the submission that counts. */
  rank: number | null;
};

/** With everything there is to know, so only for the person who submitted it. */
export async function readOwnSubmission(
  database: Database,
  personId: string,
  id: string,
): Promise<OwnSubmission | undefined> {
  const [submission] = await database.query<Omit<OwnSubmission, "games">>(
    `select own.id, own.bot_id as "botId", bots.name, own.status, own.problem,
       (select count(*)::int from submissions as other
        where own.status = 'queued' and other.status in ('queued', 'judging') and other.created_at < own.created_at) as ahead,
       (select rank from (${RANKED}) as ranked where ranked_submission_id = own.id) as rank
     from submissions as own join bots on bots.id = own.bot_id
     where own.id = $1 and own.person_id = $2`,
    [id, personId],
  );
  if (!submission) return undefined;
  const games = await database.query<OwnSubmission["games"][number]>(
    `select number, score, ended, ended_reason as reason, slowest_ms as "slowestMs"
     from games where submission_id = $1 order by number`,
    [id],
  );
  return { ...submission, games };
}
