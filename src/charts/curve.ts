export type Point = { x: number; y: number };

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * A smooth path through every point that never rises above or falls below its neighbours
 * (Fritsch-Carlson). Expects evenly spaced points.
 */
export function smoothPath(points: readonly Point[]): string {
  const slopes = points.slice(1).map(({ y }, index) => y - points[index]!.y);
  const tangents = points.map((_, index) => {
    const before = slopes[index - 1] ?? slopes[index] ?? 0;
    const after = slopes[index] ?? before;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return points
    .map(({ x, y }, index) => {
      if (index === 0) return `M${round(x)} ${round(y)}`;
      const from = points[index - 1]!;
      const third = (x - from.x) / 3;
      const leaving = `${round(from.x + third)} ${round(from.y + tangents[index - 1]! / 3)}`;
      const arriving = `${round(x - third)} ${round(y - tangents[index]! / 3)}`;
      return `C${leaving} ${arriving} ${round(x)} ${round(y)}`;
    })
    .join(" ");
}
