import { runLocalReferee } from "./local-referee.ts";
import type { RunReferee } from "./run-referee.ts";
import { runInSandbox } from "./sandbox-referee.ts";

/** Bots are judged in Vercel Sandbox unless JUDGE=local asks for this computer. */
export function chooseReferee(environment: NodeJS.ProcessEnv = process.env): RunReferee {
  const { JUDGE: judge, VERCEL: onVercel } = environment;
  if (judge === undefined || judge === "" || judge === "sandbox") return runInSandbox();
  if (judge !== "local") throw new Error(`JUDGE is "${judge}", and can be "sandbox" or "local".`);
  if (onVercel) throw new Error("JUDGE=local runs bots without a sealed server, so Vercel refuses it.");
  return runLocalReferee;
}
