import type { CSSProperties, PointerEvent } from "react";
import { BLANK, letterValue } from "../engine/letters.ts";
import styles from "./rack.module.css";
import { Tile } from "./tile.tsx";

export type RackActions = {
  chosen: ReadonlySet<number>;
  onTile: (slot: number) => void;
  onGrab: (slot: number, event: PointerEvent) => void;
};

function tileName(letter: string): string {
  const points = letterValue(letter);
  return letter === BLANK ? "Blank" : `${letter}, ${points} point${points === 1 ? "" : "s"}`;
}

export function Rack({ tiles, actions }: { tiles: readonly (string | undefined)[]; actions?: RackActions }) {
  return (
    <div role="group" aria-label="Rack" className={styles.row}>
      <div className={styles.back} />
      {tiles.map((letter, slot) => {
        const shared = {
          "data-slot": slot,
          className: styles.slot,
          style: { "--slot": slot } as CSSProperties,
        };
        const tile = letter !== undefined && <Tile letter={letter} />;
        if (!actions || letter === undefined) {
          return (
            <div key={slot} {...shared}>
              {tile}
              {letter !== undefined && <span className="sr-only">{tileName(letter)}</span>}
            </div>
          );
        }
        return (
          <button
            key={slot}
            type="button"
            {...shared}
            aria-label={tileName(letter)}
            aria-pressed={actions.chosen.has(slot)}
            onClick={() => actions.onTile(slot)}
            onPointerDown={(event) => actions.onGrab(slot, event)}
          >
            {tile}
          </button>
        );
      })}
      <div className={styles.front} />
      <Bag />
    </div>
  );
}

function Bag() {
  return (
    <svg className={styles.bag} data-bag viewBox="0 0 100 116" aria-hidden="true">
      <path d="M26 34 C8 50 2 74 6 92 C9 108 28 112 50 112 C72 112 91 108 94 92 C98 74 92 50 74 34 Z" fill="var(--dark-blue)" />
      <path
        d="M36 44 C26 60 22 78 26 96 M52 42 C52 60 52 78 54 98 M66 44 C74 60 76 76 74 94"
        fill="none"
        stroke="#174767"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path d="M22 8 C30 14 36 5 44 10 C50 14 57 5 64 10 C70 14 74 7 79 9 C75 19 73 25 74 33 H26 C27 25 26 17 22 8 Z" fill="var(--blue)" />
      <path d="M25 11 C32 16 37 8 44 12 C50 16 57 8 64 12 C69 16 73 11 76 12 C74 17 73 20 72 23 C58 27 42 27 28 23 C28 19 27 15 25 11 Z" fill="#10344c" />
      <rect x="23" y="30" width="54" height="6" rx="3" fill="var(--cream)" />
      <path d="M72 34 C84 40 86 50 82 60" fill="none" stroke="var(--cream)" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="82" cy="62" r="3.4" fill="var(--cream)" />
    </svg>
  );
}
