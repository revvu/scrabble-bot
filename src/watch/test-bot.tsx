"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { keepTestAverage, useSavedBots } from "../browser/saved-bots.ts";
import { average } from "../charts/histogram.ts";
import { Button, ButtonLink } from "../components/button.tsx";
import { Histogram } from "../components/histogram.tsx";
import { MOVE_LIMIT_MS } from "../runner/limits.ts";
import { useStore } from "../table/store.ts";
import { chooseBot, sampleBot, type WatchableBot } from "./bot-choices.ts";
import { MissingBot } from "./missing-bot.tsx";
import styles from "./test-bot.module.css";
import { GameSquare, Problems } from "./game-results.tsx";
import { finishedGames, TEST_GAMES, TestRun } from "./test-run.ts";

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
            <GameSquare
              key={index}
              state={typeof game === "object" ? { score: game.game.score, early: game.endedEarly !== undefined } : game}
            />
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
      <Problems problem={problem} endings={results.map(({ endedEarly }) => endedEarly)} />
    </main>
  );
}

function timeLeftText(milliseconds: number | undefined): string | undefined {
  if (milliseconds === undefined) return undefined;
  const seconds = milliseconds / 1000;
  if (seconds < 5) return "A few seconds left";
  if (seconds < 90) return `About ${Math.ceil(seconds / 5) * 5} seconds left`;
  return `About ${Math.round(seconds / 60)} minutes left`;
}
