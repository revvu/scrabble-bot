import { asSentence } from "../table/sentence.ts";
import styles from "./test-bot.module.css";

type GameState = "waiting" | "playing" | { score: number; early: boolean };

/** One game on the board of games, with its score once it is finished. */
export function GameSquare({ state }: { state: GameState }) {
  if (state === "waiting") return <span className={styles.game} />;
  if (state === "playing") return <span className={`${styles.game} ${styles.playing}`} data-game="playing" />;
  return (
    <span className={`${styles.game} ${styles.finished} ${state.early ? styles.early : ""}`} data-game="finished">
      {state.score}
    </span>
  );
}

type ProblemsProps = {
  /** Why the bot could not play at all. */
  problem?: string;
  /** Why each game ended early, when it did. */
  endings: readonly (string | undefined)[];
};

/** Each thing that went wrong once, with how many games it ended. */
export function Problems({ problem, endings }: ProblemsProps) {
  const counts = new Map<string, number>();
  for (const ending of endings) {
    if (ending) counts.set(ending, (counts.get(ending) ?? 0) + 1);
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
