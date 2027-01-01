import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { seededRandom } from "../src/engine/random.ts";
import { playBotGame } from "../src/runner/play-bot-game.ts";
import { PythonBot } from "../src/runner/python-bot.ts";
import { loadDictionary } from "../src/runner/word-lists.ts";

const dictionary = loadDictionary();
const folder = mkdtempSync(join(tmpdir(), "bots-"));
after(() => rmSync(folder, { recursive: true }));

let files = 0;
function writeBot(source: string): PythonBot {
  const file = join(folder, `bot${files++}.py`);
  writeFileSync(file, source);
  return new PythonBot(file, "python3");
}

// This seed draws the rack R R P G E T ?, so the first word can be PET.
const SEED = "fixture/832";
const PLAYS_PET = `
def make_move(board, rack, bag, words_left):
    if words_left == 7:
        return [("P", ("H", 8)), ("E", ("I", 8)), ("T", ("J", 8))]
`;

async function playOne(bot: PythonBot) {
  return playBotGame(bot, dictionary, seededRandom(SEED));
}

// Intent: a bot's first late move, illegal move or crash ends its game, and it keeps the points
// it had by then.
// A bot can find the stream that its answers are sent on, and write to it.
const SENDS = "    import sys; sys.modules['__main__'].replies.";
const endings: [name: string, secondMove: string, reason: RegExp][] = [
  ["loops forever", "    while True: pass", /^no move within 0.5 seconds$/],
  ["checks words forever", "    while True: check_word('CAT')", /^no move within 0.5 seconds$/],
  ["raises an error", "    return rack[99]", /IndexError/],
  ["calls sys.exit()", "    import sys; sys.exit()", /SystemExit/],
  ["ends its process", "    import os; os._exit(3)", /ended by itself \(exit code 3\)/],
  ["forgets to return", "    board.clear()", /illegal move: make_move\(\) returned None/],
  ["plays a tile it does not have", "    return [('Z', ('K', 8))]", /illegal move: Z is not on the rack/],
  ["fails with an object of its own", SENDS + `write('error {"toString": 1}\\n')`, /make_move\(\) failed\n\{"toString": 1\}/],
  ["answers with lists 40,000 deep", SENDS + "write('move [' + '[' * 40000 + ']' * 40000 + ']\\n')", /a list this deep/],
  ["says something unknown", SENDS + "write('hello\\n')", /something that is not an answer$/],
  ["returns an endless answer", "    return 'A' * 1000000", /too long/],
];
for (const [name, secondMove, reason] of endings) {
  test(`a bot that ${name} ends the game and keeps its points`, async () => {
    const bot = writeBot(PLAYS_PET + secondMove);
    try {
      const first = await playOne(bot);
      assert.match(first.endedEarly ?? "the game was finished", reason);
      assert.equal(first.game.turns.length, 1);
      // (P3 + E1 + T1) x 2 on the center square.
      assert.equal(first.game.score, 10);
      // The next game still plays, on a fresh process where the last one was stopped.
      assert.equal((await playOne(bot)).game.score, 10);
    } finally {
      bot.stop();
    }
  });
}

// Intent: the contract make_move(board, rack, bag, words_left) with check_word().
test("a bot receives the position as it is documented", async () => {
  const bot = writeBot(`${PLAYS_PET}
    assert board == {("H", 8): "P", ("I", 8): "E", ("J", 8): "T"}, board
    assert len(rack) == 7 and rack[:4] == ["R", "R", "G", "?"], rack
    assert len(bag) == 27 and sum(bag.values()) == 90, bag
    assert words_left == 6, words_left
    assert check_word("quiz") and check_word("QI") and not check_word("CATX")
    assert not check_word("") and not check_word("a\u00df")
    print("move [] printed by the bot")
    board.clear(); rack.clear()
    raise RuntimeError("all held")
`);
  const { endedEarly } = await playOne(bot);
  bot.stop();
  assert.match(endedEarly ?? "", /RuntimeError: all held$/);
});

// Intent: bots use Python's standard library only.
test("a file that cannot be used as a bot says why", async () => {
  const cases: [string, RegExp][] = [
    ["def make_move(", /SyntaxError/],
    ["x = 1", /does not define make_move/],
    ["import pip", /No module named 'pip'/],
  ];
  for (const [source, reason] of cases) {
    const bot = writeBot(source);
    const problem = await bot.load();
    bot.stop();
    assert.match(problem ?? "the bot was loaded", reason);
  }
});
