"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useReplays } from "../browser/site.ts";
import { ButtonLink } from "../components/button.tsx";
import type { Replays } from "../server/results.ts";
import { WatchedGame, type Speed } from "../table/bot-game.ts";
import { replayPlayer } from "../table/player.ts";
import { WatchedGameView } from "./watched-game-view.tsx";
import missing from "./missing-bot.module.css";
import styles from "./watch-ranked.module.css";

/** A bot of the leaderboard, whose judged games can be watched and whose code cannot be run here. */
export function WatchRanked({ id, select }: { id: string; select: (name?: string) => ReactNode }) {
  const replays = useReplays(id);
  if (replays === "loading") return null;
  if (replays instanceof Error) {
    return (
      <main className={missing.missing}>
        <h1>This bot cannot be watched</h1>
        <p>{replays.message}</p>
        <div>
          <ButtonLink look="primary" href="/leaderboard">
            See the leaderboard
          </ButtonLink>
        </div>
      </main>
    );
  }
  return <JudgedGames replays={replays} select={select(replays.name)} />;
}

function JudgedGames({ replays: { games }, select }: { replays: Replays; select: ReactNode }) {
  const best = Math.max(...games.map(({ score }) => score));
  const [shown, setShown] = useState(() => ({
    index: games.findIndex(({ score }) => score === best),
    speed: 1 as Speed,
  }));
  const game = games[shown.index]!;
  const watched = useWatchedReplay(games, shown.index, shown.speed);
  const show = (index: number) => setShown({ index, speed: watched.state.speed });

  return (
    <WatchedGameView
      watched={watched}
      select={select}
      next={{ name: "Next game", start: () => show((shown.index + 1) % games.length) }}
    >
      <fieldset className={styles.games}>
        <legend>Its ten judged games</legend>
        {games.map(({ number, score, ended }, index) => (
          <label key={number} className={ended ? styles.early : undefined}>
            <input
              type="radio"
              name="game"
              className="sr-only"
              aria-label={`Game ${number}, ${score} points${ended ? ", ended early" : ""}`}
              checked={game.number === number}
              onChange={() => show(index)}
            />
            {score}
          </label>
        ))}
      </fieldset>
    </WatchedGameView>
  );
}

/** A new table for each game, which starts at once and keeps the speed of the last one. */
function useWatchedReplay(games: Replays["games"], index: number, speed: Speed): WatchedGame {
  const make = () => ({ index, watched: new WatchedGame(() => replayPlayer(games[index]!), speed) });
  const [current, setCurrent] = useState(make);
  let shown = current;
  if (current.index !== index) {
    shown = make();
    setCurrent(shown);
  }
  const { watched } = shown;
  useEffect(() => {
    void watched.start();
    return () => watched.stop();
  }, [watched]);
  return watched;
}
