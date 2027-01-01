export type Histogram = {
  /** The score where the first bar starts. */
  start: number;
  /** How many points wide a bar is. */
  width: number;
  /** How many games fall in each bar. A score on an edge belongs to the bar on its right. */
  counts: number[];
  /** Where the lines across the chart are, from 0. */
  ticks: number[];
};

export const BARS = 10;

/** The smallest of these factors times a power of ten that is big enough, for round labels. */
function roundStep(atLeast: number, factors: readonly number[]): number {
  const power = 10 ** Math.floor(Math.log10(atLeast));
  return factors.map((factor) => factor * power).find((step) => step >= atLeast)!;
}

const BAR_FACTORS = [1, 1.5, 2, 2.5, 3, 4, 5, 10];
const TICK_FACTORS = [1, 2, 5, 10];

/** Always ten bars, so that they keep their places as games finish. */
export function buildHistogram(scores: readonly number[]): Histogram {
  const lowest = scores.length > 0 ? Math.min(...scores) : 0;
  const highest = scores.length > 0 ? Math.max(...scores) : 0;

  let width = roundStep(Math.max(5, (highest - lowest + 1) / BARS), BAR_FACTORS);
  const needed = () => Math.floor(highest / width) - Math.floor(lowest / width) + 1;
  while (needed() > BARS) width = roundStep(width * 1.01, BAR_FACTORS);
  const spare = Math.floor((BARS - needed()) / 2);
  const start = Math.max(0, Math.floor(lowest / width) - spare) * width;

  const counts = Array<number>(BARS).fill(0);
  for (const score of scores) counts[Math.floor((score - start) / width)]!++;

  // At least up to 6 games, so that the first few bars do not fill the chart.
  const tallest = Math.max(6, ...counts);
  const tick = roundStep(Math.max(2, tallest / 4), TICK_FACTORS);
  const lines = Math.ceil(tallest / tick);
  return { start, width, counts, ticks: Array.from({ length: lines + 1 }, (_, line) => line * tick) };
}

export function average(scores: readonly number[]): number {
  return scores.reduce((sum, score) => sum + score, 0) / scores.length;
}
