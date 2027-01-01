import { BOT_FILE_LIMIT_BYTES, TOO_LARGE } from "../../../runner/limits.ts";
import { acceptsBotsFrom, chooseReferee } from "../../../judge/choose-referee.ts";
import { keepPerson } from "../../../server/cookie.ts";
import { NotAccepted, submitBot } from "../../../server/submit-bot.ts";
import { answer, judgeAfterwards, refuse, withDatabase } from "../../../server/web.ts";

/** Judging goes on after the answer is sent. */
export const maxDuration = 300;

/** JSON can write one byte of code as six characters. */
const LONGEST_BODY = BOT_FILE_LIMIT_BYTES * 6 + 1_000;

/** Submits a bot: { name, code }. */
export async function POST(request: Request): Promise<Response> {
  // Another site could otherwise use up a person's submissions for the day.
  if (!isFromThisSite(request)) return refuse("Bots can only be submitted from this site.", 403);
  // Checked before the code is stored: a judge that cannot start would leave it waiting for good.
  try {
    chooseReferee();
  } catch (error) {
    console.error(error);
    return refuse("The judge of this site is not set up correctly, so bots cannot be submitted.", 503);
  }
  if (!acceptsBotsFrom(request.headers.get("host"))) {
    return refuse("This site judges bots on its own computer, so they can only be submitted there.", 403);
  }
  if (Number(request.headers.get("content-length") ?? Infinity) > LONGEST_BODY) return refuse(TOO_LARGE, 413);
  const body = (await request.json().catch(() => undefined)) as { name?: unknown; code?: unknown } | undefined;
  const { name, code } = body ?? {};
  if (typeof name !== "string" || typeof code !== "string") return refuse("Send a name and code.", 400);

  return withDatabase(async (database) => {
    const person = await keepPerson(database);
    try {
      const id = await submitBot(database, person, { name, code });
      judgeAfterwards(database);
      return answer({ id }, 201);
    } catch (error) {
      if (error instanceof NotAccepted) return refuse(error.message, 400);
      throw error;
    }
  });
}

function isFromThisSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin !== null && URL.canParse(origin) && new URL(origin).host === request.headers.get("host");
}
