"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../components/button.tsx";
import { describeTurn, ScoreSheet } from "../components/score-sheet.tsx";
import { Tile } from "../components/tile.tsx";
import { HumanGame } from "./human-game.ts";
import styles from "./human-table.module.css";
import { useStore } from "./store.ts";
import { TableView } from "./table-view.tsx";
import { useTileDrag } from "./use-tile-drag.tsx";

const NOTHING_CHOSEN: ReadonlySet<number> = new Set();

/** The buttons go under the board when `panel` takes their place beside the score. */
export function HumanTable({ panel }: { panel?: ReactNode }) {
  const [game] = useState(() => new HumanGame());
  const state = useStore(game);
  const { grab, dragged } = useTileDrag(game);

  useEffect(() => {
    void game.start();
    return () => game.stop();
  }, [game]);

  const next = game.legalMove();
  const buttons = (
    <div className={panel ? styles.row : styles.buttons}>
      <Buttons game={game} />
    </div>
  );
  const message = (
    <p role="status" className={styles.message}>
      {messageFor(state)}
    </p>
  );
  return (
    <>
      <TableView
        table={game.table}
        short={panel !== undefined}
        boardActions={{
          waiting: state.chosen !== undefined,
          held: new Set(Object.keys(state.held)),
          onSquare: (square) => game.chooseSquare(square),
          onGrab: (square, event) => grab({ square }, event),
        }}
        rackActions={{
          chosen: state.swapping ?? (state.chosen === undefined ? NOTHING_CHOSEN : new Set([state.chosen])),
          onTile: (slot) => game.chooseTile(slot),
          onGrab: (slot, event) => grab({ slot }, event),
        }}
        below={panel && buttons}
        panel={
          <>
            {panel ?? buttons}
            {message}
          </>
        }
        score={<ScoreSheet game={state.game} next={next && describeTurn(next)} />}
      />
      {dragged}
      {state.blank && <BlankLetters onChoose={(letter) => game.nameBlank(letter)} />}
    </>
  );
}

function messageFor({ message, swapping, game }: HumanGame["state"]): string | undefined {
  if (message) return message;
  if (swapping) return "Choose the tiles to swap. A swap uses one of your words.";
  return game?.wordsLeft === 0 ? "You have played all seven words." : undefined;
}

function Buttons({ game }: { game: HumanGame }) {
  const { busy, held, swapping, game: current } = useStore(game);
  if (swapping) {
    return (
      <>
        <Button look="primary" disabled={busy || swapping.size === 0} onClick={() => void game.swap()}>
          {swapping.size < 2 ? "Swap tile" : `Swap ${swapping.size} tiles`}
        </Button>
        <Button disabled={busy} onClick={() => game.cancelSwap()}>
          Keep them
        </Button>
      </>
    );
  }
  const over = current?.wordsLeft === 0;
  const nothingHeld = Object.keys(held).length === 0;
  return (
    <>
      {over ? (
        <Button look="primary" disabled={busy} onClick={() => void game.start()}>
          New game
        </Button>
      ) : (
        <Button look="primary" disabled={busy || nothingHeld} onClick={() => void game.play()}>
          Play word
        </Button>
      )}
      <Button disabled={busy || over} onClick={() => game.startSwap()}>
        Swap tiles
      </Button>
      <Button disabled={busy || nothingHeld} onClick={() => void game.takeBack()}>
        Take back
      </Button>
    </>
  );
}

function BlankLetters({ onChoose }: { onChoose: (letter?: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} className={styles.letters} aria-labelledby="blank-title" onClose={() => onChoose()}>
      <h2 id="blank-title">Which letter is the blank?</h2>
      <ul>
        {[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((letter) => (
          <li key={letter}>
            <button type="button" aria-label={letter} onClick={() => onChoose(letter)}>
              <Tile letter={letter.toLowerCase()} />
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
