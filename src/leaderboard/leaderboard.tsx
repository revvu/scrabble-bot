"use client";

import Link from "next/link";
import { useState } from "react";
import { Board } from "../components/board.tsx";
import { ButtonLink } from "../components/button.tsx";
import type { Board as Letters } from "../engine/board.ts";
import type { RankedBot } from "../server/results.ts";
import styles from "./leaderboard.module.css";

type LeaderboardProps = {
  /** Undefined while the site has no database. */
  bots: readonly RankedBot[] | undefined;
  /** The board of each bot's best game, by the bot's id. */
  boards: Readonly<Record<string, Letters>>;
  /** How many to show next, when there are more. */
  next: number | undefined;
};

/** Choosing a bot puts its best game on the board. */
export function Leaderboard({ bots, boards, next }: LeaderboardProps) {
  const [chosen, setChosen] = useState<string>();
  const shown = bots?.find(({ id }) => id === chosen) ?? bots?.[0];
  return (
    <main className={styles.page}>
      <div>
        <Board
          letters={(shown && boards[shown.id]) ?? {}}
          label={shown ? `The best game of ${shown.name}` : "An empty board"}
        />
        {shown && (
          <p className={styles.caption} role="status">
            {shown.name} scored {shown.best} here, its best game. Its worst was {shown.worst}.
          </p>
        )}
      </div>
      <div>
        <h1>Leaderboard</h1>
        <p className={styles.about}>Average of ten games, seven words each.</p>
        {bots && bots.length > 0 ? (
          <ol className={styles.table} aria-label="Bots by average">
            {bots.map(({ id, rank, name, average, yours }) => (
              <li key={id} className={id === shown!.id ? styles.chosen : undefined}>
                <button
                  type="button"
                  className={styles.bot}
                  aria-pressed={id === shown!.id}
                  onClick={() => setChosen(id)}
                >
                  <span className={styles.rank}>{rank}</span>
                  <span className={styles.name}>
                    <span>{name}</span>
                    {yours && <span className={styles.yours}>yours</span>}
                  </span>
                  <span className={styles.average}>{average.toFixed(1)}</span>
                </button>
                <Link href={`/watch?ranked=${id}`} className={styles.watch} aria-label={`Watch ${name}`}>
                  <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M7 4.5L19 12L7 19.5Z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                  </svg>
                  Watch
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className={styles.empty}>
            {bots ? "No bot has been judged yet. Yours could be the first." : "This site is not connected to a database, so there is no leaderboard yet."}
          </p>
        )}
        <div className={styles.actions}>
          <ButtonLink look="primary" href="/bot">
            Submit a bot
          </ButtonLink>
          {next && (
            <ButtonLink href={`/leaderboard?show=${next}`} scroll={false} prefetch={false}>
              Show more
            </ButtonLink>
          )}
        </div>
      </div>
    </main>
  );
}
