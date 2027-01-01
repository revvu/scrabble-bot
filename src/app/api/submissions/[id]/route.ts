import { readOwnSubmission } from "../../../../server/results.ts";
import { currentPerson } from "../../../../server/cookie.ts";
import { answer, isId, judgeAfterwards, refuse, withDatabase } from "../../../../server/web.ts";

/** Judging goes on after the answer is sent. */
export const maxDuration = 300;

const MISSING = "There is no such submission in this browser.";

/** How one submission is doing, for the person who made it. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  if (!isId(id)) return refuse(MISSING, 404);
  return withDatabase(async (database) => {
    const person = await currentPerson(database);
    const submission = person && (await readOwnSubmission(database, person, id));
    if (!submission) return refuse(MISSING, 404);
    if (submission.status === "queued" || submission.status === "judging") judgeAfterwards(database);
    return answer(submission);
  });
}
