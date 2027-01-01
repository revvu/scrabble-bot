import type { Job } from "../referee/protocol.ts";

/**
 * Runs the referee somewhere and hands over each line it writes. Rejects when the referee could
 * not run to its end, which is never the bot's doing.
 */
export type RunReferee = (
  job: Job,
  code: string,
  onLine: (line: string) => void,
  signal: AbortSignal,
) => Promise<void>;

const LONGEST_LINE = 1_000_000;

/** Turns text that arrives in pieces into whole lines. An endless one is handed over cut off. */
export function splitLines(onLine: (line: string) => void): (text: string) => void {
  let unread = "";
  return (text) => {
    const lines = (unread + text).split("\n");
    unread = lines.pop() ?? "";
    if (unread.length > LONGEST_LINE) lines.push(unread);
    lines.forEach(onLine);
  };
}
