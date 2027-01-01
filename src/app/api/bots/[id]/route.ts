import { readReplays } from "../../../../server/results.ts";
import { answer, isId, refuse, withDatabase } from "../../../../server/web.ts";

const MISSING = "This bot is not on the leaderboard.";

/** A ranked bot's ten judged games, for anyone. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  if (!isId(id)) return refuse(MISSING, 404);
  return withDatabase(async (database) => {
    const replays = await readReplays(database, id);
    return replays ? answer(replays) : refuse(MISSING, 404);
  });
}
