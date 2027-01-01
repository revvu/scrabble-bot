import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { openFile, writeBot } from "./site.ts";

const SAMPLE = readFileSync("bots/first_word.py", "utf8");

/** Names stay taken, and every test here shares one database, which other tests may use too. */
const newName = (start: string) => `${start} ${Math.random().toString(36).slice(2, 8)}`;

async function submit(page: Page, name: string, code: string): Promise<void> {
  await writeBot(page, name, code);
  await page.getByRole("button", { name: "Submit to the leaderboard" }).click();
  await expect(page).toHaveURL(/\/judging\?id=/);
}

const isJudged = (page: Page, name: string) =>
  expect(page.getByRole("heading", { name: new RegExp(`^${name} is number \\d+$`) })).toBeVisible({ timeout: 40_000 });

const squares = (page: Page) => page.getByRole("progressbar", { name: "Games judged" }).locator("[data-game=finished]");

// Intent: submit a bot's code under a unique name, have it play ten games, see its average on a
// global leaderboard, and watch it from there. The play is public and the code is not.
test("a submitted bot is judged, ranked, and watched by someone else who cannot read its code", async ({ page, browser }) => {
  const name = newName("Otto");
  await submit(page, name, `${SAMPLE}\nPRIVATE_PLAN = "${name}"\n`);
  await isJudged(page, name);
  const scores = (await squares(page).allTextContents()).map(Number);
  expect(scores).toHaveLength(10);
  const average = (scores.reduce((sum, each) => sum + each) / 10).toFixed(1);
  await expect(page.getByText(`It averaged ${average}.`)).toBeVisible();

  const someoneElse = await (await browser.newContext()).newPage();
  const received: string[] = [];
  someoneElse.on("response", async (response) => {
    if (/text|json|script/.test(response.headers()["content-type"] ?? "")) received.push(await response.text().catch(() => ""));
  });
  await someoneElse.goto(page.url());
  await expect(someoneElse.getByRole("heading", { name: "This run cannot be shown" })).toBeVisible();

  await someoneElse.goto("/leaderboard?show=1000");
  const row = someoneElse.getByRole("listitem").filter({ hasText: name });
  await expect(row).toContainText(average);
  await expect(row).not.toContainText("yours");
  await row.getByRole("link", { name: `Watch ${name}` }).click();

  const judged = someoneElse.getByRole("group", { name: "Its ten judged games" }).getByRole("radio");
  await expect(judged).toHaveCount(10);
  const last = scores.length - 1;
  await judged.nth(last).check({ force: true });
  await someoneElse.getByRole("radio", { name: "4×" }).check({ force: true });
  await expect(someoneElse.getByText("0 words left")).toBeVisible();
  await expect(someoneElse.getByRole("region", { name: "Score" }).getByRole("status")).toHaveText(String(scores[last]));
  expect(received.join("")).toContain(name);
  expect(received.join("")).not.toContain("PRIVATE_PLAN");
});

// Intent: names are unique across the whole leaderboard.
test("a name that someone else uses cannot be submitted", async ({ page, browser }) => {
  const name = newName("Mine");
  await submit(page, name, `${SAMPLE}\n# ${name}\n`);
  const other = await (await browser.newContext()).newPage();
  await writeBot(other, name.toUpperCase(), SAMPLE);
  await expect(other.getByText("This name is taken.")).toBeVisible();
  await expect(other.getByRole("button", { name: "Submit to the leaderboard" })).toBeDisabled();
});

// A bug this holds down: the built site left out the dictionary's second list, so it threw away
// the judged games of any bot that played one of the words added to ENABLE, such as EW.
test("a judged bot may play the words that were added to the dictionary", async ({ page }) => {
  const playsAddition = `
def make_move(board, rack, bag, words_left):
    if not board:
        for word in ("QI", "ZA", "EW", "OK"):
            if all(letter in rack for letter in word):
                return [(word[0], ("H", 8)), (word[1], ("I", 8))]
        return [(tile, ("A", -1)) for tile in rack if tile not in "QZWKE"]
    return []
`;
  const name = newName("Additions");
  await submit(page, name, playsAddition);
  await isJudged(page, name);
  const scores = (await squares(page).allTextContents()).map(Number);
  // EW on the center square scores the least of the four: (E1 + W4) x 2.
  expect(Math.max(...scores)).toBeGreaterThanOrEqual(10);
});

// Intent: a quick check in the browser before a bot is sent.
test("a bot that stops early in its quick game is sent only when its writer insists", async ({ page }) => {
  await writeBot(page, newName("Broken"), "def make_move(board, rack, bag, words_left):\n    return 1 / 0\n");
  await page.getByRole("button", { name: "Submit to the leaderboard" }).click();
  await expect(page.getByText("It stopped early in a quick game here.")).toBeVisible();
  await expect(page.getByText("ZeroDivisionError")).toBeVisible();
  await expect(page).toHaveURL(/\/bot\?/);

  await page.getByRole("button", { name: "Submit it anyway" }).click();
  await expect(page.getByText("It averaged 0.0.")).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText(/10 games:/)).toBeVisible();

  await page.goto("/how-to-play/a-first-bot");
  await page.getByRole("button", { name: "Open it in the editor" }).click();
  await page.getByLabel("Bot name").fill(newName("Fixed"));
  await openFile(page, `${SAMPLE}\n# ${Math.random()}\n`);
  await page.getByRole("button", { name: "Submit to the leaderboard" }).click();
  await expect(page).toHaveURL(/\/judging\?id=/);
});

// Intent: every page works on a phone.
for (const width of [360, 1024]) {
  test(`the pages fit a screen ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await submit(page, newName("WWWWWWWWWWWWWWWWW"), `${SAMPLE}\n# ${width}\n`);
    for (const path of [page.url(), "/", "/leaderboard", "/bot"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(width);
    }
  });
}
