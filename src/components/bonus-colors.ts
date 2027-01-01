import type { Bonus } from "../engine/board.ts";

export const BONUS_COLORS: Readonly<Record<Bonus, { fill: string; text: string }>> = {
  "double letter": { fill: "var(--light-blue)", text: "var(--ink)" },
  "triple letter": { fill: "var(--blue)", text: "#fff" },
  "double word": { fill: "var(--pink)", text: "var(--ink)" },
  "triple word": { fill: "var(--red)", text: "#fff" },
};
