import type { NextRequest } from "next/server";
import { checkName } from "../../../server/submit-bot.ts";
import { answer, currentPerson, withDatabase } from "../../../server/web.ts";

/** Whether this browser could submit a bot under a name: /api/names?name=Quillfeather */
export async function GET(request: NextRequest): Promise<Response> {
  const name = request.nextUrl.searchParams.get("name") ?? "";
  return withDatabase(async (database) => answer(await checkName(database, await currentPerson(database), name)));
}
