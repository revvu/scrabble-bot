"use client";

import { useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { LooseTile } from "./flights.tsx";
import type { HumanGame } from "./human-game.ts";
import type { Place, Spot } from "./table.ts";

/** A press that moves less than this is a click. */
const DRAG_STARTS_AT_PX = 5;

function placeUnder(x: number, y: number): Place | undefined {
  const element = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-square], [data-slot]");
  if (!element) return undefined;
  const { square, slot } = element.dataset;
  return square === undefined ? { slot: Number(slot) } : { square };
}

/** Lets a person drag tiles between the rack and the board. */
export function useTileDrag(game: HumanGame): {
  grab: (from: Place, event: ReactPointerEvent) => void;
  dragged: ReactNode;
} {
  const [drag, setDrag] = useState<{ letter: string; spot: Spot }>();

  function grab(from: Place, event: ReactPointerEvent): void {
    const { table, state } = game;
    const letter = table.letterAt(from);
    const start = table.spotOf(from);
    if (event.button !== 0 || !letter || !start || !game.canMoveTiles || state.swapping) return;

    const source = event.currentTarget as HTMLElement;
    const { clientX, clientY, pointerId } = event;
    const listening = new AbortController();
    let spot: Spot | undefined;

    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      const [x, y] = [next.clientX - clientX, next.clientY - clientY];
      if (!spot && Math.hypot(x, y) < DRAG_STARTS_AT_PX) return;
      spot = { ...start, x: start.x + x, y: start.y + y };
      source.dataset.lifted = "";
      setDrag({ letter, spot });
    };
    const finish = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      listening.abort();
      if (!spot) return;
      delete source.dataset.lifted;
      setDrag(undefined);
      if (next.type === "pointercancel") return;
      swallowClick();
      game.move(from, placeUnder(next.clientX, next.clientY), spot);
    };
    const { signal } = listening;
    window.addEventListener("pointermove", move, { signal });
    window.addEventListener("pointerup", finish, { signal });
    window.addEventListener("pointercancel", finish, { signal });
  }

  return { grab, dragged: drag && <LooseTile {...drag} /> };
}

/** A tile dropped where it came from gets a click too, which would choose it. */
function swallowClick(): void {
  const stop = (event: Event) => event.stopPropagation();
  window.addEventListener("click", stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", stop, { capture: true }));
}
