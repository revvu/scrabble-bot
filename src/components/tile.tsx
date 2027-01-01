import { BLANK, letterValue } from "../engine/letters.ts";
import styles from "./tile.module.css";

/** A lowercase letter is a blank that stands for it, and "?" is a blank without a letter. */
export function Tile({ letter, fresh, lifted }: { letter: string; fresh?: boolean; lifted?: boolean }) {
  const value = letterValue(letter);
  const isBlank = letter !== letter.toUpperCase();
  const looks = [styles.tile, fresh && styles.fresh, lifted && styles.lifted, isBlank && styles.blank];
  return (
    <span className={looks.filter(Boolean).join(" ")} aria-hidden="true">
      {letter === BLANK ? "" : letter.toUpperCase()}
      {value > 0 && <span className={styles.value}>{value}</span>}
    </span>
  );
}
