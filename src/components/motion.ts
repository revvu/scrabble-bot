/** How long tiles take to move. */
export const TO_BOARD_MS = 260;
export const FROM_BAG_MS = 340;
/** How long after one tile the next one leaves. */
export const STAGGER_MS = 130;

export function prefersReducedMotion(): boolean {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}
