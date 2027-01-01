import { createHash, randomBytes } from "node:crypto";
import type { Database } from "./database.ts";

/** There are no accounts: whoever has this cookie owns the bots that were submitted with it. */
export const PERSON_COOKIE = "person";

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

const hash = (token: string) => createHash("sha256").update(token).digest();

export async function findPerson(database: Database, token: string | undefined): Promise<string | undefined> {
  if (token === undefined || !TOKEN.test(token)) return undefined;
  const rows = await database.query<{ id: string }>("select id from people where token_hash = $1", [hash(token)]);
  return rows[0]?.id;
}

export async function createPerson(database: Database): Promise<{ id: string; token: string }> {
  const token = randomBytes(32).toString("base64url");
  const rows = await database.query<{ id: string }>(
    "insert into people (token_hash) values ($1) returning id",
    [hash(token)],
  );
  return { id: rows[0]!.id, token };
}
