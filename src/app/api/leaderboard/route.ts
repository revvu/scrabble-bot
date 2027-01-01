import { readLeaderboard, readOwnBots } from "../../../server/results.ts";
import { currentPerson } from "../../../server/cookie.ts";
import { answer, withDatabase } from "../../../server/web.ts";

const MOST = 50;

/** The best bots, and this browser's own ones wherever they are. */
export async function GET(): Promise<Response> {
  return withDatabase(async (database) => {
    const person = await currentPerson(database);
    const [{ bots }, yours] = await Promise.all([
      readLeaderboard(database, person, MOST),
      person === undefined ? [] : readOwnBots(database, person),
    ]);
    return answer({ bots, yours });
  });
}
