"use client";

import { useEffect, useState } from "react";
import type { RankedBot, Replays } from "../server/results.ts";
import type { NameState } from "../submit/rules.ts";

/** Asks this site for something. What it refuses is an error with the words to show. */
export async function ask<Answer>(path: string, options?: RequestInit): Promise<Answer> {
  let response: Response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new Error("The site could not be reached. Check your connection and try again.");
  }
  const body = (await response.json().catch(() => undefined)) as (Answer & { problem?: string }) | undefined;
  if (!response.ok || body === undefined) {
    throw new Error(body?.problem ?? "Something went wrong on the site. Try again in a minute.");
  }
  return body;
}

export type Ranking = { bots: RankedBot[]; yours: RankedBot[] };

/** Undefined until it arrives, and when this site has no leaderboard. */
export function useRanking(): Ranking | undefined {
  const [ranking, setRanking] = useState<Ranking>();
  useEffect(() => {
    let current = true;
    ask<Ranking>("/api/leaderboard").then((answer) => current && setRanking(answer), () => {});
    return () => {
      current = false;
    };
  }, []);
  return ranking;
}

export function useReplays(botId: string): Replays | "loading" | Error {
  const [replays, setReplays] = useState<Replays | "loading" | Error>("loading");
  useEffect(() => {
    let current = true;
    setReplays("loading");
    ask<Replays>(`/api/bots/${encodeURIComponent(botId)}`).then(
      (answer) => current && setReplays(answer),
      (error: Error) => current && setReplays(error),
    );
    return () => {
      current = false;
    };
  }, [botId]);
  return replays;
}

export type NameAnswer = { state: NameState; problem?: string };

const PAUSE_IN_TYPING_MS = 300;

/** Whether a name can be used on the leaderboard. Undefined until the site has answered. */
export function useNameAnswer(name: string | undefined): NameAnswer | undefined {
  const [answer, setAnswer] = useState<NameAnswer & { name: string }>();
  useEffect(() => {
    if (name === undefined) return;
    let current = true;
    const timer = setTimeout(() => {
      ask<NameAnswer>(`/api/names?${new URLSearchParams({ name })}`).then(
        (received) => current && setAnswer({ ...received, name }),
        () => {},
      );
    }, PAUSE_IN_TYPING_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [name]);
  return answer?.name === name ? answer : undefined;
}
