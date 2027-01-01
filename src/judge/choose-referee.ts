import { runLocalReferee } from "./local-referee.ts";
import type { RunReferee } from "./run-referee.ts";
import { runInSandbox } from "./sandbox-referee.ts";

const isThisComputer = (hostname: string) => ["localhost", "127.0.0.1", "[::1]"].includes(hostname);

function isOnThisComputer(databaseUrl: string): boolean {
  if (!URL.canParse(databaseUrl)) return false;
  const { hostname, searchParams } = new URL(databaseUrl);
  // Postgres addresses can name another server after the question mark.
  return isThisComputer(hostname) && !searchParams.has("host");
}

/** Bots are judged in Vercel Sandbox unless JUDGE=local asks for this computer. */
export function chooseReferee(environment: NodeJS.ProcessEnv = process.env): RunReferee {
  const { JUDGE: judge, VERCEL: onVercel, DATABASE_URL: databaseUrl } = environment;
  if (judge === undefined || judge === "" || judge === "sandbox") return runInSandbox();
  if (judge !== "local") throw new Error(`JUDGE is "${judge}", and can be "sandbox" or "local".`);
  if (onVercel) throw new Error("JUDGE=local runs bots without a sealed server, so Vercel refuses it.");
  if (databaseUrl && !isOnThisComputer(databaseUrl)) {
    throw new Error("JUDGE=local would run other people's bots here, so it needs a database on this computer.");
  }
  return runLocalReferee;
}

/** While bots run on this computer, only a page that was opened on it may submit one. */
export function acceptsBotsFrom(host: string | null, { JUDGE: judge }: NodeJS.ProcessEnv = process.env): boolean {
  if (judge !== "local") return true;
  return host !== null && URL.canParse(`http://${host}`) && isThisComputer(new URL(`http://${host}`).hostname);
}
