import assert from "node:assert/strict";
import { test } from "node:test";
import { bonusAt, SIZE, type Board } from "../src/engine/board.ts";
import { playMove, startGame, type Game } from "../src/engine/game.ts";
import { countLetters, startingBag } from "../src/engine/letters.ts";
import { checkMove, readMove, type Move, type Placement } from "../src/engine/move.ts";
import { seededRandom } from "../src/engine/random.ts";
import { loadDictionary } from "../src/runner/word-lists.ts";

const dictionary = loadDictionary();

const across = (letters: string, column: string, row: number): Move =>
  [...letters].map((letter, i): Placement => [letter, [String.fromCharCode(column.charCodeAt(0) + i), row]]);
const down = (letters: string, column: string, row: number): Move =>
  [...letters].map((letter, i): Placement => [letter, [column, row + i]]);

const CAT: Board = { H8: "C", I8: "A", J8: "T" };

function points(board: Board, rack: string, move: Move): number {
  const result = checkMove(board, [...rack], move, dictionary);
  assert.ok(result.legal, result.legal ? "" : result.reason);
  return result.points;
}

function refusal(board: Board, rack: string, move: Move): string {
  const result = checkMove(board, [...rack], move, dictionary);
  assert.ok(!result.legal, "the move was accepted");
  return result.reason;
}

// Intent: each direction of a move is checked for legality, and then its points are computed.
test("CAT scores 10, and SIZE down from K8 scores 32 for CATS and SIZE", () => {
  assert.equal(points({}, "CATEEEE", across("CAT", "H", 8)), 10);
  assert.equal(points(CAT, "SIZEEEE", down("SIZE", "K", 8)), 32);
});

test("a wrong word in either direction refuses the move and is named", () => {
  assert.equal(refusal(CAT, "XIZEEEE", down("XIZE", "K", 8)), "XIZE and CATX are not words");
  assert.equal(refusal(CAT, "ZENEEEE", down("ZEN", "K", 8)), "CATZ is not a word");
  assert.equal(refusal(CAT, "SZEEEEE", down("SZ", "K", 8)), "SZ is not a word");
});

// Intent: the rules on scoring. Values are worked out by hand from the printed board.
test("bonus squares, the full rack bonus and blanks score as in the rules", () => {
  // (Q10 + U1 + I1 + Z10) x 2 on the center square.
  assert.equal(points({}, "QUIZEEE", across("QUIZ", "H", 8)), 44);
  assert.equal(points({}, "QUI?EEE", across("QUIz", "H", 8)), 24);
  // 7 letters of 1, with I doubled on L8, x 2, and 50 for using all 7 tiles.
  assert.equal(points({}, "RETAINS", across("RETAINS", "H", 8)), 66);
  // CATS over the center square again: its bonus was used up by CAT.
  assert.equal(points(CAT, "SEEEEEE", down("S", "K", 8)), 6);
});

test("the board has the standard number of each bonus square", () => {
  const found: Record<string, number> = {};
  for (let column = 0; column < SIZE; column++) {
    for (let row = 0; row < SIZE; row++) {
      const bonus = bonusAt(column, row);
      if (bonus) found[bonus] = (found[bonus] ?? 0) + 1;
      assert.equal(bonusAt(row, column), bonus);
      assert.equal(bonusAt(SIZE - 1 - column, row), bonus);
    }
  }
  assert.deepEqual(found, { "triple word": 8, "double word": 17, "triple letter": 12, "double letter": 24 });
});

// Intent: the rules on placement.
test("a move that breaks a placement rule is refused with the reason", () => {
  const cases: [Board, string, Move, RegExp][] = [
    [{}, "CATEEEE", across("CAT", "A", 1), /must cover H8/],
    [{}, "CATEEEE", across("A", "H", 8), /at least 2 letters/],
    [CAT, "CATEEEE", across("CAT", "A", 1), /do not touch/],
    [CAT, "SIZEEEE", [...down("SI", "K", 8), ...down("E", "K", 11)], /gap/],
    [CAT, "SOEEEEE", [["S", ["K", 8]], ["O", ["L", 9]]], /one line/],
    [CAT, "SEEEEEE", across("S", "J", 8), /J8 is already filled/],
    [CAT, "SEEEEEE", [["S", ["K", 8]], ["E", ["K", 8]]], /K8 is used twice/],
    [CAT, "SEEEEEE", across("S", "K", 16), /K16 is not on the board/],
    [CAT, "SEEEEEE", across("S", "P", 8), /P8 is not on the board/],
    [CAT, "EEEEEEE", across("S", "K", 8), /S is not on the rack/],
    [CAT, "SEEEEEE", down("SEES", "K", 8), /S is not on the rack/],
    [CAT, "SEEEEEE", across("s", "K", 8), /no blank on the rack/],
    [CAT, "?EEEEEE", across("?", "K", 8), /lowercase letter/],
  ];
  for (const [board, rack, move, reason] of cases) assert.match(refusal(board, rack, move), reason);
});

test("new tiles may fill the spaces around letters already on the board", () => {
  // SCATS: S on G8 and S on K8 around CAT, with no bonus square under either.
  assert.equal(points(CAT, "SSEEEEE", [["S", ["G", 8]], ["S", ["K", 8]]]), 7);
});

// Intent: the contract for make_move().
test("an answer of the wrong shape is refused before it reaches the board", () => {
  const answers = [
    null,
    {},
    "CAT",
    7,
    ["C"],
    [["C", "H8"]],
    [["CA", ["H", 8]]],
    [[["c"], ["H", 8]]],
    [["C", [["H"], 8]]],
    [["C", ["H", 8.5]]],
    [["C", ["H", "8"]]],
  ];
  for (const answer of answers) {
    assert.equal(readMove(answer).legal, false, JSON.stringify(answer));
  }
  assert.equal(readMove([["C", ["H", 8]]]).legal, true);
});

function play(game: Game, move: Move, random = seededRandom("play")): Game {
  const result = playMove(game, move, dictionary, random);
  assert.ok(result.legal, result.legal ? "" : result.reason);
  return result.game;
}

const exchange = (tiles: readonly string[]): Move => tiles.map((tile) => [tile, ["A", -1]]);

// Intent: an exchange uses one of the 7 words.
test("an exchange uses a word, scores 0 and cannot draw the same tiles back", () => {
  const start = startGame(seededRandom("exchange"));
  const swapped = start.rack.slice(0, 3);
  // This source always draws the last tile of the bag, which is where returned tiles go.
  const game = play(start, exchange(swapped), () => 0.999999);
  assert.equal(game.wordsLeft, 6);
  assert.equal(game.score, 0);
  assert.deepEqual(game.turns[0]!.drawn, start.bag.slice(-3).reverse());
  assert.deepEqual(countLetters([...game.rack, ...game.bag]), countLetters(startingBag()));
});

test("one move cannot exchange and place, and only tiles on the rack can be exchanged", () => {
  assert.match(refusal({}, "CAT?EEE", [...across("CAT", "H", 8), ...exchange(["E"])]), /both exchange and place/);
  assert.match(refusal({}, "CATEEEE", exchange(["?"])), /not on the rack/);
  assert.equal(points({}, "CAT?EEE", exchange(["?"])), 0);
});

// Intent: a game is 7 words, and a pass uses one.
test("a pass uses a word, and the game is over after 7", () => {
  let game = startGame(seededRandom("pass"));
  for (let left = 6; left >= 0; left--) {
    game = play(game, []);
    assert.equal(game.wordsLeft, left);
  }
  assert.equal(playMove(game, [], dictionary, seededRandom("pass")).legal, false);
});

// Intent: placed letters are replaced by random letters from the bag.
test("placed tiles leave the rack and as many are drawn from the bag", () => {
  const start: Game = { ...startGame(seededRandom("draw")), rack: [..."CAT?EEE"] };
  const game = play(start, across("CAt", "H", 8));
  assert.equal(game.rack.length, 7);
  assert.deepEqual(game.rack.slice(0, 4), [..."TEEE"]);
  assert.equal(game.bag.length, start.bag.length - 3);
  assert.deepEqual(countLetters([...game.rack.slice(4), ...game.bag]), countLetters(start.bag));
});

// Intent: a seed repeats a game.
test("a seed repeats its letters and other seeds change them", () => {
  const racks = ["1/1", "1/2", "2/1"].map((seed) => startGame(seededRandom(seed)).rack.join(""));
  assert.equal(startGame(seededRandom("1/1")).rack.join(""), racks[0]);
  assert.equal(new Set(racks).size, 3);
});

// Intent: the repository holds the dictionary and the starting letters.
test("the bag holds 100 tiles and the word list holds ENABLE and the additions", () => {
  assert.equal(startingBag().length, 100);
  assert.deepEqual(
    ["E", "Q", "S", "?"].map((letter) => countLetters(startingBag())[letter]),
    [12, 1, 4, 2],
  );
  for (const word of ["aa", "QUIZ", "QI", "za", "ZENS"]) assert.ok(dictionary.has(word), word);
  for (const word of ["CATX", "XIZE"]) assert.ok(!dictionary.has(word), word);
  assert.equal(dictionary.has(""), false);
});
