import { randomBytes } from "node:crypto";
import { statSync } from "node:fs";
import { constants } from "node:os";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { bonusAt, COLUMNS, SIZE, squareAt, type Board } from "./engine/board.ts";
import type { Turn } from "./engine/game.ts";
import { FULL_RACK_BONUS, RACK_SIZE } from "./engine/move.ts";
import { seededRandom } from "./engine/random.ts";
import { BOT_FILE_LIMIT_BYTES } from "./runner/limits.ts";
import { loadDictionary } from "./runner/word-lists.ts";
import { playBotGame } from "./runner/play-bot-game.ts";
import { PythonBot } from "./runner/python-bot.ts";

const USAGE = `Play a Python bot and see its scores.

  npm run bot -- <bot.py> [options]

  --games <number>   how many games to play (10)
  --seed <text>      repeat the same letters; without it every run is different
  --show             print each move and the final board
  --python <path>    the Python to use (python3)
  --help             print this text
`;

class UsageError extends Error {}

function readArguments() {
  let parsed;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      options: {
        games: { type: "string", default: "10" },
        seed: { type: "string" },
        show: { type: "boolean", default: false },
        python: { type: "string", default: process.platform === "win32" ? "python" : "python3" },
        help: { type: "boolean", default: false },
      },
    });
  } catch (error) {
    throw new UsageError((error as Error).message);
  }
  const { values, positionals } = parsed;
  if (values.help) return undefined;

  if (positionals.length !== 1) throw new UsageError("Name one bot file, such as bots/first_word.py.");
  const file = resolve(positionals[0]!);
  const stats = statSync(file, { throwIfNoEntry: false });
  if (!stats?.isFile()) throw new UsageError(`There is no file at ${file}.`);
  if (stats.size > BOT_FILE_LIMIT_BYTES) {
    throw new UsageError(`A bot file can hold up to ${BOT_FILE_LIMIT_BYTES / 1000} KB.`);
  }
  if (!/^[1-9]\d{0,8}$/.test(values.games)) {
    throw new UsageError("--games takes a whole number from 1.");
  }
  return {
    file,
    games: Number(values.games),
    seed: values.seed ?? randomBytes(4).toString("hex"),
    show: values.show,
    python: values.python,
  };
}

function describeTurn(turn: Turn): string {
  if (turn.kind === "pass") return "passed";
  if (turn.kind === "exchange") return `exchanged ${turn.tiles.join(" ")} for ${turn.drawn.join(" ")}`;
  const placed = Object.entries(turn.placed).map(([square, letter]) => `${letter} ${square}`);
  const words = turn.words.map(({ word, points }) => `${word} ${points}`);
  if (turn.tiles.length === RACK_SIZE) words.push(`all ${RACK_SIZE} tiles ${FULL_RACK_BONUS}`);
  return `${turn.points} points (${words.join(", ")}) with ${placed.join(", ")}`;
}

const BONUS_MARKS = { "double letter": "'", "triple letter": '"', "double word": "-", "triple word": "=" };

function drawBoard(board: Board): string {
  const rows = [`     ${[...COLUMNS].join(" ")}`];
  for (let row = 0; row < SIZE; row++) {
    const squares = [...COLUMNS].map((_, column) => {
      const bonus = bonusAt(column, row);
      return board[squareAt(column, row)] ?? (bonus ? BONUS_MARKS[bonus] : ".");
    });
    rows.push(`  ${String(row + 1).padStart(2)} ${squares.join(" ")}`);
  }
  return rows.join("\n");
}

async function main(): Promise<void> {
  const options = readArguments();
  if (!options) return void console.log(USAGE);

  const dictionary = loadDictionary();
  const bot = new PythonBot(options.file, options.python);
  const problem = await bot.load();
  if (problem !== undefined) throw new Error(problem);

  const width = String(options.games).length;
  console.log(`Seed ${options.seed}`);
  const scores: number[] = [];
  let slowest = 0;
  for (let number = 1; number <= options.games; number++) {
    const random = seededRandom(`${options.seed}/${number}`);
    const { game, endedEarly, slowestMoveMs } = await playBotGame(bot, dictionary, random);
    scores.push(game.score);
    slowest = Math.max(slowest, slowestMoveMs);

    if (options.show) {
      game.turns.forEach((turn, index) => console.log(`  Word ${index + 1}: ${describeTurn(turn)}`));
    }
    const ending = endedEarly === undefined ? "" : `  ended on word ${game.turns.length + 1}, ${endedEarly}`;
    console.log(`Game ${String(number).padStart(width)}  ${String(game.score).padStart(4)} points${ending}`);
    if (options.show) console.log(`${drawBoard(game.board)}\n`);
  }
  bot.stop();

  const average = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  console.log(`\nAverage ${average.toFixed(1)}`);
  console.log(`Best ${scores.reduce((a, b) => Math.max(a, b))}`);
  console.log(`Worst ${scores.reduce((a, b) => Math.min(a, b))}`);
  console.log(`Slowest move ${(slowest / 1000).toFixed(3)} seconds`);
}

// The bot runs in its own process group, which Ctrl+C and a closed terminal do not reach. Only the
// runner's exit handler stops it, and a signal that ends this process by default skips that handler.
for (const signal of ["SIGHUP", "SIGINT", "SIGQUIT", "SIGTERM"] as const) {
  process.once(signal, () => process.exit(128 + constants.signals[signal]));
}

try {
  await main();
} catch (error) {
  console.error((error as Error).message);
  if (error instanceof UsageError) console.error(`\n${USAGE}`);
  process.exit(1);
}
