import { cookies } from "next/headers";
import type { Database } from "./database.ts";
import { createPerson, findPerson } from "./person.ts";

/** There are no accounts: whoever has this cookie owns the bots that were submitted with it. */
const PERSON_COOKIE = "person";

export async function currentPerson(database: Database): Promise<string | undefined> {
  return findPerson(database, (await cookies()).get(PERSON_COOKIE)?.value);
}

const FOUR_HUNDRED_DAYS = 400 * 24 * 60 * 60;

/** The person who submits. Browsers keep a cookie for at most 400 days, so this renews it. */
export async function keepPerson(database: Database): Promise<string> {
  const jar = await cookies();
  const known = await currentPerson(database);
  const { id, token } = known
    ? { id: known, token: jar.get(PERSON_COOKIE)!.value }
    : await createPerson(database);
  jar.set(PERSON_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // `next start` serves http on this computer, where some browsers drop a secure cookie.
    secure: Boolean(process.env.VERCEL),
    path: "/",
    maxAge: FOUR_HUNDRED_DAYS,
  });
  return id;
}
