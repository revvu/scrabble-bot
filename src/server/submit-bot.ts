import { createHash, randomBytes } from "node:crypto";
import { isTooLarge, TOO_LARGE } from "../runner/limits.ts";
import { SUBMISSIONS_PER_DAY, type NameState } from "../submit/rules.ts";
import { readBotName } from "./bot-name.ts";
import type { Database, Query } from "./database.ts";

/** Each one keeps a server busy for up to a few minutes, which the site's owner pays for. */
export const LONGEST_QUEUE = 20;

const NAME_TAKEN = "This name is taken.";

/** Why a bot was not accepted, in words for the person who submitted it. */
export class NotAccepted extends Error {}

/** Line endings and trailing spaces do not make it other code. */
function hashCode(code: string): Buffer {
  const plain = code.replace(/[ \t\r]+$/gm, "").trim();
  return createHash("sha256").update(plain).digest();
}

/** Puts a bot in line to be judged. Returns the submission's id. */
export async function submitBot(
  database: Database,
  personId: string,
  submitted: { name: string; code: string },
): Promise<string> {
  const read = readBotName(submitted.name);
  if ("problem" in read) throw new NotAccepted(read.problem);
  const { code } = submitted;
  if (isTooLarge(code)) throw new NotAccepted(TOO_LARGE);
  // Postgres cannot store this character, and Python does not accept it in a file.
  if (code.includes("\0")) throw new NotAccepted("The code holds a null character, which Python cannot read.");

  return database.transaction(async (client) => {
    // One at a time for each person, so that two submissions at once count as two.
    await client.query("select 1 from people where id = $1 for update", [personId]);
    await checkLimits(client, personId, hashCode(code));
    const botId = await ownBot(client, personId, read);
    const { rows } = await client.query<{ id: string }>(
      `insert into submissions (bot_id, person_id, code, code_hash, letters_key)
       values ($1, $2, $3, $4, $5)
       on conflict (bot_id) where status in ('queued', 'judging') do nothing
       returning id`,
      [botId, personId, code, hashCode(code), randomBytes(32).toString("hex")],
    );
    if (!rows[0]) throw new NotAccepted("This bot is being judged now. Submit it again when that is done.");
    return rows[0].id;
  });
}

async function checkLimits(client: Query, personId: string, codeHash: Buffer): Promise<void> {
  // A run that the judge itself could not finish does not count against anyone.
  const { rows } = await client.query<{ today: number; repeated: boolean; waiting: number }>(
    `select
       count(*) filter (
         where created_at > now() - interval '1 day' and (status <> 'failed' or bot_started)
       )::int as today,
       coalesce(bool_or(code_hash = $2 and status <> 'failed'), false) as repeated,
       (select count(*)::int from submissions where status = 'queued') as waiting
     from submissions where person_id = $1`,
    [personId, codeHash],
  );
  const { today, repeated, waiting } = rows[0]!;
  if (repeated) throw new NotAccepted("You already submitted this code. Change it to have it judged again.");
  if (today >= SUBMISSIONS_PER_DAY) {
    throw new NotAccepted(`You can submit ${SUBMISSIONS_PER_DAY} times a day. Try again tomorrow.`);
  }
  if (waiting >= LONGEST_QUEUE) {
    throw new NotAccepted("Many bots are waiting to be judged. Try again in a few minutes.");
  }
}

/** The person's bot with this name, which is made now if nobody has the name yet. */
async function ownBot(client: Query, personId: string, { name, key }: { name: string; key: string }): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    `insert into bots (person_id, name, name_key) values ($1, $2, $3)
     on conflict (name_key) do update set name = excluded.name where bots.person_id = excluded.person_id
     returning id`,
    [personId, name, key],
  );
  if (!rows[0]) throw new NotAccepted(NAME_TAKEN);
  return rows[0].id;
}

export async function checkName(
  database: Database,
  personId: string | undefined,
  text: string,
): Promise<{ state: NameState; problem?: string }> {
  const read = readBotName(text);
  if ("problem" in read) return { state: "unusable", problem: read.problem };
  const [owner] = await database.query<{ person_id: string }>("select person_id from bots where name_key = $1", [read.key]);
  if (!owner) return { state: "free" };
  return owner.person_id === personId ? { state: "yours" } : { state: "taken", problem: NAME_TAKEN };
}
