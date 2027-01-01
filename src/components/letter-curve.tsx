"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { smoothPath } from "../charts/curve.ts";
import { BLANK, countLetters, startingBag } from "../engine/letters.ts";
import styles from "./letter-curve.module.css";
import { prefersReducedMotion } from "./motion.ts";

export type LetterCounts = Readonly<Record<string, number>>;

const FULL_BAG: LetterCounts = countLetters(startingBag());
const LETTERS = Object.keys(FULL_BAG);
const LEFT = 26;
const STEP = 20;
const TOP = 50;
const MOST = 12;

/** Moves from the old counts to the new ones over the given time. */
function useMovingCounts(counts: LetterCounts, durationMs: number): LetterCounts {
  const [shown, setShown] = useState(counts);
  const latest = useRef(counts);
  useEffect(() => {
    const from = latest.current;
    const show = (next: LetterCounts) => {
      latest.current = next;
      setShown(next);
    };
    if (durationMs === 0 || prefersReducedMotion()) return show(counts);
    const started = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min(1, Math.max(0, (now - started) / durationMs));
      show(
        Object.fromEntries(
          LETTERS.map((letter) => [letter, from[letter]! + (counts[letter]! - from[letter]!) * progress]),
        ),
      );
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [counts, durationMs]);
  return shown;
}

const name = (letter: string) => (letter === BLANK ? "Blank" : letter);

export type LetterCurveProps = {
  counts: LetterCounts;
  /** The counts before the last tiles left the bag. Their letters are marked. */
  before?: LetterCounts;
  durationMs?: number;
  /** From the line at 12 to the line at 0. */
  plotHeight?: number;
};

export function LetterCurve({ counts, before, durationMs = 0, plotHeight = 206 }: LetterCurveProps) {
  const shown = useMovingCounts(counts, durationMs);
  const [pointed, setPointed] = useState<number>();
  const bottom = TOP + plotHeight;
  const x = (index: number) => LEFT + index * STEP;
  const y = (count: number) => bottom - (count / MOST) * plotHeight;
  const path = (values: LetterCounts) =>
    smoothPath(LETTERS.map((letter, index) => ({ x: x(index), y: y(values[letter]!) })));
  const left = new Set(before ? LETTERS.filter((letter) => counts[letter]! < before[letter]!) : []);
  const now = path(shown);

  function point(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.round((((event.clientX - box.left) / box.width) * 556 - LEFT) / STEP);
    setPointed(index >= 0 && index < LETTERS.length ? index : undefined);
  }

  const letter = pointed === undefined ? undefined : LETTERS[pointed]!;
  return (
    <section className={styles.curve} aria-label="Letters in the bag">
      <h2 className={styles.title}>Letters in the bag</h2>
      <ul className={styles.key}>
        <Key label="Full bag" dashed />
        {before && <Key label="Before" color="var(--red)" width={2} />}
        <Key label="Now" color="var(--dark-blue)" width={3.5} />
      </ul>
      <div style={{ position: "relative" }}>
        <svg
          className={styles.chart}
          viewBox={`0 0 556 ${bottom + 32}`}
          aria-hidden="true"
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={() => setPointed(undefined)}
        >
          <rect width="556" height={bottom + 32} fill="transparent" />
          {[0, 4, 8, 12].map((line) => (
            <g key={line}>
              <rect x={LEFT} y={y(line) - 0.5} width="520" height="1" fill="var(--ink)" opacity={line ? 0.16 : 0.75} />
              <text x="17" y={y(line) + 5} fontSize="14" textAnchor="end">
                {line}
              </text>
            </g>
          ))}
          <path d={`${now} L${x(26)} ${bottom} L${LEFT} ${bottom} Z`} fill="var(--blue)" fillOpacity="0.2" />
          <path d={path(FULL_BAG)} fill="none" stroke="var(--ink)" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="2 5" />
          {before && <path d={path(before)} fill="none" stroke="var(--red)" strokeWidth="2" />}
          <path data-curve="now" d={now} fill="none" stroke="var(--dark-blue)" strokeWidth="3.5" strokeLinejoin="round" />
          {pointed !== undefined && (
            <rect x={x(pointed) - 0.5} y={TOP} width="1" height={plotHeight} fill="var(--ink)" opacity="0.5" />
          )}
          {LETTERS.map((each, index) => (
            <g key={each}>
              {(left.has(each) || pointed === index) && (
                <circle
                  cx={x(index)}
                  cy={y(shown[each]!)}
                  r="5.5"
                  fill={left.has(each) ? "var(--red)" : "var(--dark-blue)"}
                  stroke="var(--page)"
                  strokeWidth="2"
                />
              )}
              {each === BLANK ? (
                <rect
                  x={x(index) - 6}
                  y={bottom + 10}
                  width="12"
                  height="13"
                  rx="2"
                  fill="none"
                  stroke={left.has(each) ? "var(--red)" : "var(--ink)"}
                  strokeWidth="1.6"
                />
              ) : (
                <text
                  x={x(index)}
                  y={bottom + 23}
                  fontSize="16"
                  textAnchor="middle"
                  className={left.has(each) ? styles.marked : undefined}
                >
                  {each}
                </text>
              )}
            </g>
          ))}
        </svg>
        {letter !== undefined && (
          <div
            className={styles.reading}
            style={{
              left: `${Math.min(88, Math.max(12, (x(pointed!) / 556) * 100))}%`,
              top: `${((y(counts[letter]!) - 12) / (bottom + 32)) * 100}%`,
            }}
          >
            {name(letter)}: {counts[letter]} of {FULL_BAG[letter]} left
          </div>
        )}
      </div>
      <ul className="sr-only" data-letter-counts>
        {LETTERS.map((each) => (
          <li key={each} data-letter={each} data-count={counts[each]}>
            {name(each)}: {counts[each]} of {FULL_BAG[each]}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Key({ label, color = "var(--ink)", width, dashed }: { label: string; color?: string; width?: number; dashed?: boolean }) {
  return (
    <li>
      <svg width="22" height="6" viewBox="0 0 22 6" aria-hidden="true">
        {dashed ? (
          <path d="M1 3H21" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeDasharray="2 5" />
        ) : (
          <path d="M0 3H22" stroke={color} strokeWidth={width} />
        )}
      </svg>
      {label}
    </li>
  );
}
