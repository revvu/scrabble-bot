"use client";

import type { ReactNode } from "react";
import { Board, type BoardActions } from "../components/board.tsx";
import { LetterCurve } from "../components/letter-curve.tsx";
import { Rack, type RackActions } from "../components/rack.tsx";
import { Flights } from "./flights.tsx";
import { useStore } from "./store.ts";
import type { Table } from "./table.ts";
import styles from "./table-view.module.css";

type TableViewProps = {
  table: Table;
  boardActions?: BoardActions;
  rackActions?: RackActions;
  /** Under the board. */
  below?: ReactNode;
  /** Beside the score. */
  panel: ReactNode;
  score: ReactNode;
  /** Under the score. */
  after?: ReactNode;
  /** A little less height for the curve, when there are buttons under the board. */
  short?: boolean;
};

/** The board on the left, and the curve, the rack and the score on the right. */
export function TableView({ table, boardActions, rackActions, below, panel, score, after, short }: TableViewProps) {
  const { board, fresh, targets, rack, counts, before, curveMs, flights } = useStore(table);
  return (
    <main
      className={`${styles.view} ${short ? styles.short : ""}`}
      ref={(element) => {
        table.root = element;
      }}
    >
      <div>
        <Board letters={board} fresh={fresh} targets={targets} actions={boardActions} />
        {below && <div className={styles.below}>{below}</div>}
      </div>
      <div className={styles.side}>
        <LetterCurve counts={counts} before={before} durationMs={curveMs} plotHeight={short ? 190 : 206} />
        <div className={styles.rack}>
          <Rack tiles={rack} actions={rackActions} />
        </div>
        <div className={styles.panel}>
          <div>{panel}</div>
          {score}
        </div>
        {after}
      </div>
      <Flights flights={flights} />
    </main>
  );
}
