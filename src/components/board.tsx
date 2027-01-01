"use client";

import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { bonusAt, CENTER, COLUMNS, SIZE, squareAt, type Board as Letters } from "../engine/board.ts";
import { letterValue } from "../engine/letters.ts";
import styles from "./board.module.css";
import { BONUS_COLORS } from "./bonus-colors.ts";
import { Tile } from "./tile.tsx";

/** The space around the squares: 30 for the labels, 14 on the other sides. */
const LABELS = 30;
const MARGIN = 14;
const PITCH = 48;

type Area = { columns: readonly [from: number, to: number]; rows: readonly [from: number, to: number] };
const WHOLE_BOARD: Area = { columns: [0, SIZE - 1], rows: [0, SIZE - 1] };

/** The small points on the sides of a bonus square. Sides on the edge of the board have none. */
function spikes(x: number, y: number, pitch: number, count: number, open: Record<string, boolean>): string {
  const scale = pitch / PITCH;
  const half = (pitch / 2) - 1.06 * scale;
  const [wide, long] = [3.4 * scale, 5.7 * scale];
  const gap = (count === 2 ? 16 : 12) * scale;
  const paths: string[] = [];
  for (let index = 0; index < count; index++) {
    const along = (index - (count - 1) / 2) * gap;
    if (open.up) paths.push(`M${x + along - wide} ${y - half}l${wide} ${-long}l${wide} ${long}Z`);
    if (open.down) paths.push(`M${x + along - wide} ${y + half}l${wide} ${long}l${wide} ${-long}Z`);
    if (open.left) paths.push(`M${x - half} ${y + along - wide}l${-long} ${wide}l${long} ${wide}Z`);
    if (open.right) paths.push(`M${x + half} ${y + along - wide}l${long} ${wide}l${-long} ${wide}Z`);
  }
  return paths.join("");
}

const STAR = "M0 -16.3L4.3 -4.9L16.4 -4.3L6.9 3.2L10.2 15L0 8.3L-10.2 15L-6.9 3.2L-16.4 -4.3L-4.3 -4.9Z";

function Squares({ letters, area, pitch }: { letters: Letters; area: Area; pitch: number }) {
  const scale = pitch / PITCH;
  const inset = 1.06 * scale;
  const columns = range(area.columns);
  const rows = range(area.rows);
  const width = LABELS + columns.length * pitch + MARGIN;
  const height = LABELS + rows.length * pitch + MARGIN;
  const middle = (index: number) => LABELS + (index + 0.5) * pitch;
  const cells = rows.flatMap((row, y) =>
    columns.map((column, x) => ({
      column,
      row,
      x: middle(x),
      y: middle(y),
      bonus: bonusAt(column, row),
      name: squareAt(column, row),
    })),
  );
  const open = cells.filter(({ bonus, name }) => bonus && !(name in letters) && name !== CENTER);
  return (
    <svg className={styles.squares} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {cells.map(({ x, y, bonus, name }) => (
        <rect
          key={name}
          x={x - pitch / 2 + inset}
          y={y - pitch / 2 + inset}
          width={pitch - 2 * inset}
          height={pitch - 2 * inset}
          fill={bonus ? BONUS_COLORS[bonus].fill : "var(--square)"}
        />
      ))}
      {open.map(({ x, y, column, row, bonus, name }) => (
        <path
          key={name}
          fill={BONUS_COLORS[bonus!].fill}
          d={spikes(x, y, pitch, bonus!.startsWith("triple") ? 3 : 2, {
            up: row > area.rows[0],
            down: row < area.rows[1],
            left: column > area.columns[0],
            right: column < area.columns[1],
          })}
        />
      ))}
      <g className={styles.names} fontSize={9.4 * scale}>
        {open.map(({ x, y, bonus, name }) =>
          [...bonus!.toUpperCase().split(" "), "SCORE"].map((word, line) => (
            <text key={name + word} x={x} y={y + (-7.61 + line * 10.9) * scale} fill={BONUS_COLORS[bonus!].text}>
              {word}
            </text>
          )),
        )}
      </g>
      {cells
        .filter(({ name }) => name === CENTER && !(name in letters))
        .map(({ x, y, name }) => (
          <path key={name} d={STAR} transform={`translate(${x} ${y}) scale(${scale})`} fill="var(--ink)" />
        ))}
      <g fontSize={15} fill="var(--ink)">
        {columns.map((column, x) => (
          <text key={column} x={middle(x)} y={22}>
            {COLUMNS[column]}
          </text>
        ))}
        {rows.map((row, y) => (
          <text key={row} x={16} y={middle(y) + 5}>
            {row + 1}
          </text>
        ))}
      </g>
    </svg>
  );
}

function range([from, to]: readonly [number, number]): number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index);
}

function describeSquare(name: string, column: number, row: number, letter: string | undefined): string {
  if (letter === undefined) return [name, bonusAt(column, row)].filter(Boolean).join(", ");
  const points = letterValue(letter);
  return `${name}, ${letter.toUpperCase()}, ${points === 0 ? "blank" : `${points} point${points === 1 ? "" : "s"}`}`;
}

/** What a person can do on the board. Without it, the board only shows a game. */
export type BoardActions = {
  /** True while a tile waits for its square. */
  waiting: boolean;
  /** Tiles of the move being made, which can still be picked up. */
  held: ReadonlySet<string>;
  onSquare: (square: string) => void;
  onGrab: (square: string, event: PointerEvent) => void;
};

export type BoardProps = {
  letters: Letters;
  /** Squares whose tiles are outlined. */
  fresh?: ReadonlySet<string>;
  /** Squares that tiles are on their way to. */
  targets?: ReadonlySet<string>;
  actions?: BoardActions;
  area?: Area;
  pitch?: number;
  label?: string;
};

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export function Board({
  letters,
  fresh,
  targets,
  actions,
  area = WHOLE_BOARD,
  pitch = PITCH,
  label = "Board",
}: BoardProps) {
  const root = useRef<HTMLDivElement>(null);
  const columns = range(area.columns);
  const rows = range(area.rows);

  function moveFocus(event: KeyboardEvent, column: number, row: number) {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const name = squareAt(column + arrow[0], row + arrow[1]);
    root.current?.querySelector<HTMLElement>(`[data-square="${name}"]`)?.focus();
  }

  return (
    <div
      ref={root}
      role="group"
      aria-label={label}
      className={[styles.board, area === WHOLE_BOARD && styles.whole, actions?.waiting && styles.waiting]
        .filter(Boolean)
        .join(" ")}
      style={
        {
          "--board-width": LABELS + columns.length * pitch + MARGIN,
          "--board-height": LABELS + rows.length * pitch + MARGIN,
          "--pitch": pitch,
        } as CSSProperties
      }
    >
      <Squares letters={letters} area={area} pitch={pitch} />
      {rows.flatMap((row, y) =>
        columns.map((column, x) => {
          const name = squareAt(column, row);
          const letter = letters[name];
          const held = actions?.held.has(name);
          const shared = {
            "data-square": name,
            className: [styles.square, held && styles.held, targets?.has(name) && styles.target]
              .filter(Boolean)
              .join(" "),
            style: { "--column": x, "--row": y } as CSSProperties,
          };
          const tile = letter !== undefined && <Tile letter={letter} fresh={fresh?.has(name)} />;
          if (!actions) {
            return (
              <div key={name} {...shared}>
                {tile}
              </div>
            );
          }
          return (
            <button
              key={name}
              type="button"
              {...shared}
              // Tab reaches the board once, and the arrow keys move between squares.
              tabIndex={name === CENTER ? 0 : -1}
              aria-label={describeSquare(name, column, row, letter)}
              onClick={() => actions.onSquare(name)}
              onKeyDown={(event) => moveFocus(event, column, row)}
              onPointerDown={held ? (event) => actions.onGrab(name, event) : undefined}
            >
              {tile}
            </button>
          );
        }),
      )}
    </div>
  );
}
