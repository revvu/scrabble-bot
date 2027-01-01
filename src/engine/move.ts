import { bonusAt, CENTER, COLUMNS, SIZE, squareAt, type Board } from "./board.ts";
import type { Dictionary } from "./dictionary.ts";
import { BLANK, letterValue } from "./letters.ts";

export type Placement = readonly [letter: string, square: readonly [column: string, row: number]];

/** Tiles to squares. Every square ("A", -1) is an exchange, and an empty list is a pass. */
export type Move = readonly Placement[];

export type ScoredWord = { word: string; squares: string[]; points: number };

export type LegalMove = {
  legal: true;
  kind: "words" | "exchange" | "pass";
  /** What leaves the rack. A blank is "?" here. */
  tiles: string[];
  /** What lands on the board. A blank is a lowercase letter here. */
  placed: Record<string, string>;
  words: ScoredWord[];
  points: number;
};

export type IllegalMove = { legal: false; reason: string };

export const RACK_SIZE = 7;
export const FULL_RACK_BONUS = 50;

const EXCHANGE_ROW = -1;

function illegal(reason: string): IllegalMove {
  return { legal: false, reason };
}

function show(item: unknown): string {
  try {
    return (JSON.stringify(item) ?? "nothing").slice(0, 60);
  } catch {
    // Thousands of lists inside each other are too deep to write out.
    return "a list this deep";
  }
}

/** Checks the shape of an answer that came from outside, such as from a bot. */
export function readMove(answer: unknown): { legal: true; move: Move } | IllegalMove {
  if (answer === null) return illegal("make_move() returned None; return [] to pass");
  if (!Array.isArray(answer)) return illegal("make_move() must return a list");
  for (const item of answer) {
    const [letter, square] = Array.isArray(item) && item.length === 2 ? item : [];
    const [column, row] = Array.isArray(square) && square.length === 2 ? square : [];
    const isText = typeof letter === "string" && typeof column === "string";
    const fits = isText && /^[A-Za-z?]$/.test(letter) && /^[A-Za-z]$/.test(column);
    if (!fits || !Number.isInteger(row)) {
      return illegal(`each item must look like ("C", ("H", 8)), not ${show(item)}`);
    }
  }
  return { legal: true, move: answer as Move };
}

/** The first tile in `tiles` that `rack` cannot supply. */
function missingTile(rack: readonly string[], tiles: readonly string[]): string | undefined {
  const left = [...rack];
  return tiles.find((tile) => {
    const index = left.indexOf(tile);
    if (index >= 0) left.splice(index, 1);
    return index < 0;
  });
}

function checkExchange(rack: readonly string[], move: Move): LegalMove | IllegalMove {
  const tiles = move.map(([letter]) => letter);
  const missing = missingTile(rack, tiles);
  if (missing !== undefined) return illegal(`cannot exchange ${missing}, which is not on the rack`);
  return { legal: true, kind: "exchange", tiles, placed: {}, words: [], points: 0 };
}

type Position = { column: number; row: number };
type Direction = { across: 0 | 1; down: 0 | 1 };

const ACROSS: Direction = { across: 1, down: 0 };
const DOWN: Direction = { across: 0, down: 1 };

function step({ column, row }: Position, { across, down }: Direction, distance: number): Position {
  return { column: column + across * distance, row: row + down * distance };
}

/** The unbroken run of letters through a square, from its first letter to its last. */
function runThrough(board: Board, from: Position, direction: Direction): Position[] {
  const filled = ({ column, row }: Position) => squareAt(column, row) in board;
  let start = from;
  while (filled(step(start, direction, -1))) start = step(start, direction, -1);
  const run = [];
  for (let at = start; filled(at); at = step(at, direction, 1)) run.push(at);
  return run;
}

function scoreWord(board: Board, placed: Board, run: readonly Position[]): ScoredWord {
  let sum = 0;
  let multiplier = 1;
  let word = "";
  const squares = [];
  for (const { column, row } of run) {
    const square = squareAt(column, row);
    const letter = board[square] ?? "";
    let value = letterValue(letter);
    if (square in placed) {
      const bonus = bonusAt(column, row);
      if (bonus === "double letter") value *= 2;
      if (bonus === "triple letter") value *= 3;
      if (bonus === "double word") multiplier *= 2;
      if (bonus === "triple word") multiplier *= 3;
    }
    sum += value;
    word += letter.toUpperCase();
    squares.push(square);
  }
  return { word, squares, points: sum * multiplier };
}

function checkWords(
  board: Board,
  rack: readonly string[],
  move: Move,
  dictionary: Dictionary,
): LegalMove | IllegalMove {
  const placed: Record<string, string> = {};
  const positions: Position[] = [];
  for (const [letter, [columnName, rowNumber]] of move) {
    const square = `${columnName}${rowNumber}`;
    const column = COLUMNS.indexOf(columnName);
    const row = rowNumber - 1;
    if (letter === BLANK) return illegal("a blank is played as the lowercase letter it stands for");
    if (column < 0 || row < 0 || row >= SIZE) return illegal(`${square} is not on the board`);
    if (square in board) return illegal(`${square} is already filled`);
    if (square in placed) return illegal(`${square} is used twice in one move`);
    placed[square] = letter;
    positions.push({ column, row });
  }

  const tiles = move.map(([letter]) => (/[a-z]/.test(letter) ? BLANK : letter));
  const missing = missingTile(rack, tiles);
  if (missing !== undefined) {
    return illegal(missing === BLANK ? "there is no blank on the rack" : `${missing} is not on the rack`);
  }

  const first = positions[0]!;
  const sameRow = positions.every(({ row }) => row === first.row);
  const sameColumn = positions.every(({ column }) => column === first.column);
  if (!sameRow && !sameColumn) return illegal("the tiles are not in one line");

  const after = { ...board, ...placed };
  const line = runThrough(after, first, sameRow ? ACROSS : DOWN);
  const reached = new Set(line.map(({ column, row }) => squareAt(column, row)));
  if (!Object.keys(placed).every((square) => reached.has(square))) {
    return illegal("there is a gap between the tiles");
  }

  const crossDirection = sameRow ? DOWN : ACROSS;
  const runs = [line, ...positions.map((position) => runThrough(after, position, crossDirection))];
  const wordRuns = runs.filter((run) => run.length > 1);

  if (Object.keys(board).length === 0) {
    if (!(CENTER in placed)) return illegal(`the first word must cover ${CENTER}`);
    if (wordRuns.length === 0) return illegal("the first word needs at least 2 letters");
  } else if (!wordRuns.some((run) => run.some(({ column, row }) => squareAt(column, row) in board))) {
    return illegal("the tiles do not touch a word on the board");
  }

  const words = wordRuns.map((run) => scoreWord(after, placed, run));
  const unknown = words.filter(({ word }) => !dictionary.has(word)).map(({ word }) => word);
  if (unknown.length > 0) {
    return illegal(`${unknown.join(" and ")} ${unknown.length > 1 ? "are not words" : "is not a word"}`);
  }

  const bonus = tiles.length === RACK_SIZE ? FULL_RACK_BONUS : 0;
  const points = words.reduce((sum, word) => sum + word.points, bonus);
  return { legal: true, kind: "words", tiles, placed, words, points };
}

/** Checks every word a move makes, in both directions, and adds up its points. */
export function checkMove(
  board: Board,
  rack: readonly string[],
  move: Move,
  dictionary: Dictionary,
): LegalMove | IllegalMove {
  if (move.length === 0) {
    return { legal: true, kind: "pass", tiles: [], placed: {}, words: [], points: 0 };
  }
  const exchanged = move.filter(([, [column, row]]) => column === "A" && row === EXCHANGE_ROW);
  if (exchanged.length === move.length) return checkExchange(rack, move);
  if (exchanged.length > 0) return illegal("one move cannot both exchange and place tiles");
  return checkWords(board, rack, move, dictionary);
}
