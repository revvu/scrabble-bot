"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { keepTestAverage, useSavedBots } from "../browser/saved-bots.ts";
import { average } from "../charts/histogram.ts";
import { Button, ButtonLink } from "../components/button.tsx";
import { Histogram } from "../components/histogram.tsx";
import { MOVE_LIMIT_MS } from "../runner/limits.ts";
import type { BotGame } from "../runner/play-bot-game.ts";
import { asSentence } from "../table/sentence.ts";
import { useStore } from "../table/store.ts";
import { chooseBot, sampleBot, type WatchableBot } from "./bot-choices.ts";
import { MissingBot } from "./missing-bot.tsx";
import styles from "./test-bot.module.css";
import { finishedGames, TEST_GAMES, TestRun, type TestGame } from "./test-run.ts";

export function TestBot({ sampleCode }: { sampleCode: string }) {
  const saved = useSavedBots();
  const id = useSearchParams().get("bot");
  if (!saved) return null;
  const bot = chooseBot(id, saved, sampleBot(sampleCode));
  if (!bot) return <MissingBot />;
  return <Test key={bot.id} bot={bot} />;
}

function Test({ bot }: { bot: WatchableBot }) {
  const [{ run, code }] = useState(() => ({ run: new TestRun(bot.code), code: bot.code }));
  const { games, phase, problem, timeLeft } = useStore(run);
  const results = finishedGames(games);
  const scores = results.map(({ game }) => game.score);

  useEffect(() => {
    void run.start();
    return () => run.stop();
  }, [run]);

  const testAverage = phase === "finished" && bot.own ? average(scores) : undefined;
  useEffect(() => {
    if (testAverage !== undefined) keepTestAverage(bot.id, code, testAverage);
  }, [bot.id, code, testAverage]);

  const active = phase === "starting" || phase === "running";
  const slowest = Math.max(0, ...results.map(({ slowestMoveMs }) => slowestMoveMs));
  return (
    <main className={styles.page}>
      <div className={styles.title}>
        <h1>Testing {bot.name}</h1>
        <p>This runs on your computer.</p>
      </div>
      <div className={styles.games}>
        <div
          role="progressbar"
          aria-label="Games played"
          aria-valuemin={0}
          aria-valuemax={TEST_GAMES}
          aria-valuenow={results.length}
          className={styles.board}
        >
          {games.map((game, index) => (
            <Game key={index} game={game} />
          ))}
        </div>
        <p className={styles.words}>
          <strong>
            {results.length} of {TEST_GAMES} games played
          </strong>
          <span>{phase === "starting" ? "Starting Python" : phase === "running" && timeLeftText(timeLeft)}</span>
        </p>
        {results.length > 0 && (
          <p className={styles.slowest}>
            Slowest move {(slowest / 1000).toFixed(2)} s. The limit is {MOVE_LIMIT_MS / 1000} s.
          </p>
        )}
        <div className={styles.actions}>
          {active ? (
            <Button onClick={() => run.stop()}>Stop</Button>
          ) : (
            <Button look="primary" onClick={() => void run.start()}>
              Test again
            </Button>
          )}
          <ButtonLink href={`/watch?bot=${bot.id}`}>Watch it play</ButtonLink>
          {bot.own && <ButtonLink href={`/bot?id=${bot.id}`}>Edit code</ButtonLink>}
        </div>
      </div>
      <section className={styles.chart} aria-label="Games by score">
        <h2>Games by score</h2>
        <Histogram scores={scores} />
      </section>
      <Problems problem={problem} results={results} />
    </main>
  );
}

function Game({ game }: { game: TestGame }) {
  if (game === "waiting") return <span className={styles.game} />;
  if (game === "playing") return <span className={`${styles.game} ${styles.playing}`} data-game="playing" />;
  const early = game.endedEarly === undefined ? "" : styles.early;
  return (
    <span className={`${styles.game} ${styles.finished} ${early}`} data-game="finished">
      {game.game.score}
    </span>
  );
}

/** Each thing that went wrong once, with how many games it ended. */
function Problems({ problem, results }: { problem?: string; results: readonly BotGame[] }) {
  const counts = new Map<string, number>();
  for (const { endedEarly } of results) {
    if (endedEarly) counts.set(endedEarly, (counts.get(endedEarly) ?? 0) + 1);
  }
  const all = [...counts].sort(([, one], [, other]) => other - one);
  if (problem === undefined && all.length === 0) return null;
  return (
    <section className={styles.problems} aria-label="Problems">
      <h2>{problem === undefined ? "Games that ended early" : "The bot could not play"}</h2>
      {problem === undefined && <p>Their scores are red. The points so far still count.</p>}
      <ul>
        {(problem === undefined ? all : [[problem, 0] as const]).map(([text, count]) => {
          const [reason, ...trace] = text.split("\n");
          return (
            <li key={text}>
              {count > 0 && <strong>{count === 1 ? "1 game: " : `${count} games: `}</strong>}
              {asSentence(reason!)}
              {trace.length > 0 && <pre>{trace.join("\n")}</pre>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function timeLeftText(milliseconds: number | undefined): string | undefined {
  if (milliseconds === undefined) return undefined;
  const seconds = milliseconds / 1000;
  if (seconds < 5) return "A few seconds left";
  if (seconds < 90) return `About ${Math.ceil(seconds / 5) * 5} seconds left`;
  return `About ${Math.round(seconds / 60)} minutes left`;
}
