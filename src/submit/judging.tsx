"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useSavedBots } from "../browser/saved-bots.ts";
import { ask, SiteError } from "../browser/site.ts";
import { average } from "../charts/histogram.ts";
import { ButtonLink } from "../components/button.tsx";
import { Histogram } from "../components/histogram.tsx";
import { JUDGED_GAMES } from "../judge/limits.ts";
import { MOVE_LIMIT_MS } from "../runner/limits.ts";
import type { OwnSubmission } from "../server/results.ts";
import { GameSquare, Problems } from "../watch/game-results.tsx";
import missing from "../watch/missing-bot.module.css";
import styles from "../watch/test-bot.module.css";

const BETWEEN_LOOKS_MS = 1_000;

const isOver = ({ status }: OwnSubmission) => status !== "queued" && status !== "judging";

/** Asks again every second until the run is over. A request that failed in passing is tried again too. */
function useSubmission(id: string): { submission?: OwnSubmission; problem?: string } {
  const [state, setState] = useState<{ submission?: OwnSubmission; problem?: string }>({});
  useEffect(() => {
    const stopping = new AbortController();
    const { signal } = stopping;
    async function follow() {
      while (!signal.aborted) {
        try {
          const submission = await ask<OwnSubmission>(`/api/submissions/${encodeURIComponent(id)}`, { signal });
          setState({ submission });
          if (isOver(submission)) return;
        } catch (error) {
          if (signal.aborted) return;
          setState(({ submission }) => ({ submission, problem: (error as Error).message }));
          if (error instanceof SiteError && !error.passing) return;
        }
        await new Promise((resolve) => setTimeout(resolve, BETWEEN_LOOKS_MS));
      }
    }
    void follow();
    return () => stopping.abort();
  }, [id]);
  return state;
}

export function Judging() {
  const { submission, problem } = useSubmission(useSearchParams().get("id") ?? "");
  if (submission) return <Run submission={submission} problem={problem} />;
  if (problem === undefined) return null;
  return (
    <main className={missing.missing}>
      <h1>This run cannot be shown</h1>
      <p>{problem}</p>
      <div>
        <ButtonLink look="primary" href="/leaderboard">
          See the leaderboard
        </ButtonLink>
      </div>
    </main>
  );
}

function Run({ submission, problem }: { submission: OwnSubmission; problem?: string }) {
  const { botId, name, status, games, rank } = submission;
  const saved = useSavedBots();
  const own = saved?.find((bot) => bot.name.trim().toLowerCase() === name.toLowerCase());
  const scores = games.map(({ score }) => score);
  const slowest = Math.max(0, ...games.map(({ slowestMs }) => slowestMs));
  const numbers = Array.from({ length: JUDGED_GAMES }, (_, index) => index + 1);
  return (
    <main className={styles.page}>
      <div className={styles.title} role="status">
        <h1>{title(submission)}</h1>
        <p>{problem ?? explain(submission)}</p>
      </div>
      <div className={styles.games}>
        <div
          role="progressbar"
          aria-label="Games judged"
          aria-valuemin={0}
          aria-valuemax={JUDGED_GAMES}
          aria-valuenow={games.length}
          className={`${styles.board} ${styles.ten}`}
        >
          {numbers.map((number) => {
            const game = games.find((each) => each.number === number);
            const playing = status === "judging" && number === games.length + 1;
            return (
              <GameSquare
                key={number}
                state={game ? { score: game.score, early: game.ended !== null } : playing ? "playing" : "waiting"}
              />
            );
          })}
        </div>
        <p className={styles.words}>
          <strong>
            {games.length} of {JUDGED_GAMES} games played
          </strong>
        </p>
        {games.length > 0 && (
          <p className={styles.slowest}>
            Slowest move {(slowest / 1000).toFixed(2)} s. The limit is {MOVE_LIMIT_MS / 1000} s.
          </p>
        )}
        <div className={styles.actions}>
          {rank !== null && (
            <ButtonLink look="primary" href={`/watch?ranked=${botId}`}>
              Watch its games
            </ButtonLink>
          )}
          <ButtonLink href="/leaderboard">See the leaderboard</ButtonLink>
          {own && <ButtonLink href={`/bot?id=${own.id}`}>Edit code</ButtonLink>}
        </div>
      </div>
      <section className={styles.chart} aria-label="Games by score">
        <h2>Games by score</h2>
        <Histogram scores={scores} />
      </section>
      <Problems problem={submission.problem ?? undefined} endings={games.map(({ reason }) => reason ?? undefined)} />
    </main>
  );
}

function title({ name, status, rank }: OwnSubmission): string {
  if (status === "refused") return `${name} was not judged`;
  if (status === "failed") return "The judge did not finish";
  if (status === "done") return rank === null ? `${name} was judged` : `${name} is number ${rank}`;
  return `Judging ${name}`;
}

function explain({ status, ahead, games, rank }: OwnSubmission): string {
  if (status === "queued") {
    if (ahead === 0) return "It starts in a moment.";
    return ahead === 1 ? "One other bot is judged first." : `${ahead} other bots are judged first.`;
  }
  if (status === "judging") return "You can close this page. The bot is ranked when all ten games are played.";
  if (status === "refused") return "Its file could not be loaded, so it has no new score.";
  if (status === "failed") {
    return "That was not your bot's doing. No score was recorded, and you can submit the same code again.";
  }
  const mean = average(games.map(({ score }) => score)).toFixed(1);
  return rank === null ? `It averaged ${mean}. A newer version is on the leaderboard now.` : `It averaged ${mean}.`;
}
