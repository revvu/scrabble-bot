"use client";

import type { ReactNode } from "react";
import { Button } from "../components/button.tsx";
import { ScoreSheet } from "../components/score-sheet.tsx";
import { SPEEDS, type WatchedGame } from "../table/bot-game.ts";
import { asSentence } from "../table/sentence.ts";
import { useStore } from "../table/store.ts";
import { TableView } from "../table/table-view.tsx";
import styles from "./watch.module.css";

type WatchedGameViewProps = {
  watched: WatchedGame;
  select: ReactNode;
  /** What to do when the game is over. */
  next: { name: string; start: () => void };
  /** Said before the first word. */
  starting?: string;
  /** After the buttons that play the game. */
  button?: ReactNode;
  /** Under what the game says about itself. */
  children?: ReactNode;
};

/** A table where the words come by themselves, with the buttons to hold and speed them up. */
export function WatchedGameView({ watched, select, next, starting, button, children }: WatchedGameViewProps) {
  const { game, phase, paused, speed, endedEarly } = useStore(watched);
  const [reason, ...trace] = endedEarly?.split("\n") ?? [];
  return (
    <TableView
      table={watched.table}
      short
      below={
        <>
          {phase === "over" ? (
            <Button look="primary" className={styles.pause} onClick={next.start}>
              {next.name}
            </Button>
          ) : (
            <Button look="primary" className={styles.pause} onClick={() => watched.setPaused(!paused)}>
              <Icon path={paused ? "M3 1.5V12.5L12 7Z" : "M3 1.5H5.5V12.5H3Z M8.5 1.5H11V12.5H8.5Z"} />
              {paused ? "Play" : "Pause"}
            </Button>
          )}
          <Button className={styles.next} disabled={phase !== "playing"} onClick={() => watched.nextWord()}>
            <Icon path="M2 1.5V12.5L9.5 7Z M10.3 1.5H12.3V12.5H10.3Z" />
            Next word
          </Button>
          {button}
          <fieldset className={styles.speeds}>
            <legend>Speed</legend>
            {SPEEDS.map((each) => (
              <label key={each}>
                <input
                  type="radio"
                  name="speed"
                  className="sr-only"
                  checked={speed === each}
                  onChange={() => watched.setSpeed(each)}
                />
                {each}×
              </label>
            ))}
          </fieldset>
        </>
      }
      panel={
        <>
          {select}
          <div role="status" className={styles.status}>
            {phase === "starting" && starting && <p>{starting}</p>}
            {reason && (
              <>
                <p className={styles.problem}>The game ended early.</p>
                <p>{asSentence(reason)}</p>
              </>
            )}
          </div>
          {children}
        </>
      }
      score={<ScoreSheet game={game} />}
      after={trace.length > 0 && <pre className={styles.trace}>{trace.join("\n")}</pre>}
    />
  );
}

function Icon({ path }: { path: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d={path} fill="currentColor" />
    </svg>
  );
}
