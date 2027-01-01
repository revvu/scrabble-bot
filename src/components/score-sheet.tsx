import { WORDS_PER_GAME, type Game, type Turn } from "../engine/game.ts";
import styles from "./score-sheet.module.css";

type Line = { name: string; points: number };

export function describeTurn({ kind, words, tiles, points }: Pick<Turn, "kind" | "words" | "tiles" | "points">): Line {
  if (kind === "words") return { name: words[0]!.word, points };
  if (kind === "pass") return { name: "Passed", points };
  return { name: `Swapped ${tiles.length} ${tiles.length === 1 ? "tile" : "tiles"}`, points };
}

export function wordsLeftText(wordsLeft: number): string {
  return `${wordsLeft} ${wordsLeft === 1 ? "word" : "words"} left`;
}

/** `next` is the move on the board that has not been played yet. */
export function ScoreSheet({ game, next }: { game?: Game; next?: Line }) {
  const lines = (game?.turns ?? []).map(describeTurn);
  const all: (Line | undefined)[] = next ? [...lines, next] : lines;
  return (
    <section className={styles.sheet} aria-label="Score">
      <div className={styles.head}>
        <h2>Score</h2>
        <span>{wordsLeftText(game?.wordsLeft ?? WORDS_PER_GAME)}</span>
      </div>
      <table>
        <tbody>
          {Array.from({ length: WORDS_PER_GAME }, (_, index) => (
            <tr key={index} className={next && index === lines.length ? styles.next : undefined}>
              <td>{all[index]?.name}</td>
              <td>{all[index]?.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.total}>
        <span>Total</span>
        <output>{game?.score ?? 0}</output>
      </div>
    </section>
  );
}
