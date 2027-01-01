"use client";

import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { Tile } from "../components/tile.tsx";
import styles from "./flights.module.css";
import type { Flight, Spot } from "./table.ts";

/** Tiles on their way, above everything else on the page. */
export function Flights({ flights }: { flights: readonly Flight[] }) {
  return flights.map((flight) => <FlyingTile key={flight.id} {...flight} />);
}

function FlyingTile({ letter, from, to, ms, land }: Flight) {
  const element = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const [x, y, scale] = [from.x - to.x, from.y - to.y, from.size / to.size];
    const turn = x > 0 ? -8 : 8;
    const animation = element.current!.animate(
      [
        { transform: `translate(${x}px, ${y}px) scale(${scale})` },
        {
          transform: `translate(${x / 2}px, ${y / 2 - 26}px) scale(${(1 + scale) / 2}) rotate(${turn}deg)`,
        },
        { transform: "none" },
      ],
      { duration: ms, easing: "ease-in-out", fill: "both" },
    );
    animation.onfinish = land;
    return () => animation.cancel();
  }, [from, to, ms, land]);
  return <LooseTile elementRef={element} letter={letter} spot={to} />;
}

export function LooseTile({
  letter,
  spot,
  elementRef,
}: {
  letter: string;
  spot: Spot;
  elementRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={elementRef}
      className={styles.loose}
      data-loose-tile={letter}
      style={
        {
          left: spot.x - spot.size / 2,
          top: spot.y - spot.size / 2,
          "--tile": `${spot.size}px`,
        } as CSSProperties
      }
    >
      <Tile letter={letter} fresh lifted />
    </div>
  );
}
