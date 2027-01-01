import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fixSeed, openFile, rackTiles, writeBot } from "./site.ts";

const SAMPLE = readFileSync("bots/first_word.py", "utf8");

// Intent: pick a bot from a list, watch it play with the number of words left, or play there
// yourself.
test("a person watches a bot word by word, and can play there too", async ({ page }) => {
  await writeBot(page, "Hangs Down", SAMPLE);
  await page.getByRole("link", { name: "Watch" }).click();
  const who = page.getByRole("combobox", { name: "Who plays" });
  await who.click();
  await page.getByRole("option", { name: "First Word" }).click();
  await page.getByRole("button", { name: "Pause" }).click();

  const nextWord = page.getByRole("button", { name: "Next word" });
  for (const left of [6, 5]) {
    await nextWord.click();
    await expect(page.getByText(`${left} words left`)).toBeVisible();
  }
  // Longer than the time between two words at normal speed.
  await page.waitForTimeout(2500);
  await expect(page.getByText("5 words left")).toBeVisible();

  await page.getByRole("radio", { name: "4×" }).check({ force: true });
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByText("0 words left")).toBeVisible();
  await expect(page.getByRole("button", { name: "New game" })).toBeVisible();

  await who.click();
  await page.getByRole("option", { name: "Hangs Down Not tested" }).click();
  await expect(page.getByText("6 words left")).toBeVisible();

  await who.click();
  await page.getByRole("option", { name: "Play it yourself" }).click();
  await expect(rackTiles(page)).toHaveCount(7);
  await expect(page.getByRole("button", { name: "Play word" })).toBeVisible();
});

// Intent: 50 games run on the person's own computer, a histogram fills
// as they finish, and a progress bar shows the games in motion. The terminal is the reference for
// the rules, so the same seed has to give the same 50 scores here.
test("50 games in the browser score as they do in the terminal", async ({ page }) => {
  const seed = await fixSeed(page, 7);
  await writeBot(page, "Hangs Down", SAMPLE);
  await page.getByRole("button", { name: "Test 50 games" }).click();

  const progress = page.getByRole("progressbar", { name: "Games played" });
  await expect(progress.locator("[data-game=playing]").first()).toBeVisible();
  await expect(progress).toHaveAttribute("aria-valuenow", "50");

  const terminal = execFileSync("node", ["src/cli.ts", "bots/first_word.py", "--games", "50", "--seed", seed], {
    encoding: "utf8",
  });
  const expected = [...terminal.matchAll(/^Game +\d+ +(\d+) points/gm)].map(([, score]) => score!);
  expect(expected).toHaveLength(50);
  await expect(progress.locator("[data-game=finished]")).toHaveText(expected);

  const average = /^Average ([\d.]+)$/m.exec(terminal)![1]!;
  await expect(page.locator("svg").getByText(`Average ${average}`)).toBeVisible();
  const bars = await page.getByRole("table", { name: "Games by score" }).getByRole("cell").allTextContents();
  expect(bars.map(parseFloat).reduce((sum, each) => sum + each)).toBe(50);

  await page.getByRole("link", { name: "Watch it play" }).click();
  await page.getByRole("combobox").click();
  await expect(page.getByRole("option", { name: `Hangs Down ${average}` })).toBeVisible();
});

test("a stopped test keeps the games that finished", async ({ page }) => {
  await writeBot(page, "Slow", `import time\n${SAMPLE.replace("    letters =", "    time.sleep(0.1)\n    letters =")}`);
  await page.getByRole("button", { name: "Test 50 games" }).click();
  const finished = page.locator("[data-game=finished]");
  await expect(finished.nth(3)).toBeVisible();
  await page.getByRole("button", { name: "Stop" }).click();
  const scores = await finished.allTextContents();
  expect(scores.length).toBeGreaterThanOrEqual(4);
  expect(scores.length).toBeLessThan(50);
  await page.waitForTimeout(1500);
  await expect(finished).toHaveText(scores);
  await expect(page.getByText(`${scores.length} of 50 games played`)).toBeVisible();
});

// Intent: every bot has a unique name. A pasted bot is still there on
// the next visit, because there is no account to keep it in.
test("a bot stays in the browser, and its name cannot be used twice", async ({ page }) => {
  await writeBot(page, "Hangs Down", "def make_move(board, rack, bag, words_left):\n    return []\n");
  await page.reload();
  await expect(page.getByLabel("Bot name")).toHaveValue("Hangs Down");
  await expect(page.getByRole("textbox", { name: /Python code/ })).toContainText("return []");

  await page.getByRole("button", { name: "New bot" }).click();
  await expect(page.getByLabel("Bot name")).toHaveValue("Draft 1");
  await page.getByLabel("Bot name").fill("hangs down");
  await expect(page.getByText("You already use this name.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Test 50 games" })).toBeDisabled();
});

// Intent: a bot has half a second for a move, and a late, failed or illegal move ends that game
// with the points it has.
const MOVE = "def make_move(board, rack, bag, words_left):";
const BROKEN = [
  ["a bot that never answers", `${MOVE}\n    while True: pass`, "No move within 0.5 seconds"],
  [
    "a bot that ignores being interrupted",
    `${MOVE}\n    while True:\n        try:\n            while True: pass\n        except BaseException: pass`,
    "No move within 0.5 seconds",
  ],
  ["a bot with an error", `${MOVE}\n    return 1 / 0`, "ZeroDivisionError: division by zero"],
  [
    "a bot with an illegal move",
    `${MOVE}\n    return [(next(tile for tile in rack if tile != "?"), ("A", 1))]`,
    "Illegal move: the first word must cover H8",
  ],
  ["a file that is not Python", "def make_move(", "SyntaxError: '(' was never closed"],
  ["a bot that reaches for the page", `import js\n${MOVE}\n    return []`, "ModuleNotFoundError"],
] as const;

for (const [name, code, reason] of BROKEN) {
  test(`${name} ends its game with a reason`, async ({ page }) => {
    await writeBot(page, "Broken", code);
    await page.getByRole("button", { name: "Watch it play" }).click();
    await expect(page.getByText("The game ended early.")).toBeVisible();
    await expect(page.getByText(reason)).toBeVisible();

    // The page still works, and the same bot can be repaired.
    await page.getByRole("link", { name: "Edit code" }).click();
    await openFile(page, SAMPLE);
    await page.getByRole("button", { name: "Watch it play" }).click();
    await expect(page.getByText("6 words left")).toBeVisible();
  });
}
