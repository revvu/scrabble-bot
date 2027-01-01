"use client";

import { useState } from "react";
import { average, buildHistogram } from "../charts/histogram.ts";
import styles from "./histogram.module.css";

const LEFT = 30;
const PITCH = 68;
const TOP = 50;
const BOTTOM = 394;
const WIDTH = 710;
const HEIGHT = 430;

const games = (count: number) => `${count} ${count === 1 ? "game" : "games"}`;

export function Histogram({ scores }: { scores: readonly number[] }) {
  const [pointed, setPointed] = useState<number>();
  const { start, width, counts, ticks } = buildHistogram(scores);
  const highest = ticks.at(-1)!;
  const y = (count: number) => BOTTOM - (count / highest) * (BOTTOM - TOP);
  const x = (score: number) => LEFT + ((score - start) / width) * PITCH;
  const range = (bar: number) => `${start + bar * width} to ${start + (bar + 1) * width - 1}`;
  const mean = scores.length > 0 ? average(scores) : undefined;
  const labelLeft = mean !== undefined && x(mean) > 540;

  return (
    <div className={styles.histogram}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
        {ticks.map((tick) => (
          <g key={tick}>
            <rect x={LEFT} y={y(tick) - 0.5} width={WIDTH - LEFT} height="1" fill="var(--ink)" opacity={tick ? 0.16 : 0.75} />
            <text x="20" y={y(tick) + 5} textAnchor="end">
              {tick}
            </text>
          </g>
        ))}
        {counts.map((count, bar) => (
          <g key={bar} onPointerEnter={() => setPointed(bar)} onPointerLeave={() => setPointed(undefined)}>
            <rect x={LEFT + bar * PITCH} y={TOP} width={PITCH} height={BOTTOM - TOP} fill="transparent" />
            <rect
              data-bar={bar}
              x={LEFT + bar * PITCH + 2}
              y={y(count)}
              width={PITCH - 4}
              height={BOTTOM - y(count)}
              fill={pointed === bar ? "var(--dark-blue)" : "var(--blue)"}
            />
          </g>
        ))}
        {scores.length > 0 &&
          counts.map((_, bar) => bar * 2).filter((edge) => edge <= counts.length).map((edge) => (
            <text
              key={edge}
              x={LEFT + edge * PITCH}
              y={BOTTOM + 24}
              textAnchor={edge === 0 ? "start" : edge === counts.length ? "end" : "middle"}
            >
              {start + edge * width}
            </text>
          ))}
        {mean !== undefined && (
          <g pointerEvents="none">
            <rect x={x(mean) - 1.5} y="22" width="3" height={BOTTOM - 22} fill="var(--red)" />
            <text className={styles.average} x={x(mean) + (labelLeft ? -10 : 10)} y="38" textAnchor={labelLeft ? "end" : "start"}>
              Average {mean.toFixed(1)}
            </text>
          </g>
        )}
      </svg>
      {pointed !== undefined && counts[pointed]! > 0 && (
        <div
          className={styles.reading}
          style={{
            left: `${((LEFT + (pointed + 0.5) * PITCH) / WIDTH) * 100}%`,
            top: `${((y(counts[pointed]!) - 8) / HEIGHT) * 100}%`,
          }}
        >
          {range(pointed)}: {games(counts[pointed]!)}
        </div>
      )}
      {/* A table ignores the height of 1 pixel that hides it, so the element around it is hidden. */}
      <div className="sr-only">
        <table>
          <caption>
            Games by score{mean !== undefined && `, average ${mean.toFixed(1)}`}
          </caption>
          <tbody>
            {counts.map((count, bar) => (
              <tr key={bar}>
                <th scope="row">{range(bar)}</th>
                <td>{games(count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
