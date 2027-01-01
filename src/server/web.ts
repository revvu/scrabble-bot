import { after } from "next/server";
import { database, type Database } from "./database.ts";
import { judgeWaiting } from "./judge-queue.ts";

export const NOT_CONNECTED = "This site has no database yet, so bots cannot be submitted.";

const PRIVATE = { headers: { "Cache-Control": "no-store" } };

export function answer(body: unknown, status = 200): Response {
  return Response.json(body, { ...PRIVATE, status });
}

export function refuse(problem: string, status: number): Response {
  return answer({ problem }, status);
}

/** Runs a route with the database, and turns what goes wrong into an answer without details. */
export async function withDatabase(work: (database: Database) => Promise<Response>): Promise<Response> {
  const connected = database();
  if (!connected) return refuse(NOT_CONNECTED, 503);
  try {
    return await work(connected);
  } catch (error) {
    console.error(error);
    return refuse("Something went wrong on the site. Try again in a minute.", 500);
  }
}

/** Judges waiting bots after the answer is sent. */
export function judgeAfterwards(connected: Database): void {
  after(() => judgeWaiting(connected).catch((error: unknown) => console.error("Judging stopped.", error)));
}

export const isId = (text: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(text);
