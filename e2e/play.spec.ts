import { expect, test, type Page } from "@playwright/test";
import { bagCounts, fixSeed, rackTiles, square, sum } from "./site.ts";

// Intent: a person plays alone with seven words. Tiles move from the
// rack to the board and out of the bag, random letters are drawn, and the curve shows what is left.

/** With this seed the first rack is a blank, O, R, T, R, A and D. */
const SEED_WITH_ROAD = 11;

async function startGame(page: Page) {
  await fixSeed(page, SEED_WITH_ROAD);
  await page.goto("/play");
  await expect(rackTiles(page)).toHaveCount(7);
}

async function placeByClick(page: Page, tile: string, name: string) {
  await rackTiles(page).filter({ has: page.locator(`text="${tile}"`) }).first().click();
  await square(page, name).click();
  await expect(square(page, name)).toHaveAccessibleName(new RegExp(`^${name}, ${tile}`));
}

test("a word moves from the rack to the board, scores, and is replaced from the bag", async ({ page }) => {
  await startGame(page);
  const before = await bagCounts(page);
  expect(sum(Object.values(before))).toBe(93);

  await placeByClick(page, "R", "H8");
  await placeByClick(page, "O", "I8");
  await rackTiles(page).filter({ hasText: "A" }).dragTo(square(page, "J8"));
  await expect(square(page, "J8")).toHaveAccessibleName("J8, A, 1 point");
  await rackTiles(page).filter({ hasText: "D" }).focus();
  await page.keyboard.press("Enter");
  await square(page, "H8").focus();
  for (let step = 0; step < 3; step++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(square(page, "K8")).toHaveAccessibleName("K8, D, 2 points");

  const score = page.getByRole("region", { name: "Score" });
  await expect(score.getByRole("row", { name: "ROAD 10" })).toBeVisible();
  await expect(score.getByRole("status")).toHaveText("0");

  // A blank on a double letter still adds nothing: (1 + 1 + 1 + 2) × 2.
  await page.getByRole("button", { name: "Blank" }).click();
  await square(page, "L8").click();
  await page.getByRole("button", { name: "S", exact: true }).click();
  await expect(square(page, "L8")).toHaveAccessibleName("L8, S, blank");
  await page.getByRole("button", { name: "Play word" }).click();

  await expect(score.getByRole("row", { name: "ROADS 10" })).toBeVisible();
  await expect(score.getByRole("status")).toHaveText("10");
  await expect(score.getByText("6 words left")).toBeVisible();
  await expect(rackTiles(page)).toHaveCount(7);
  expect(sum(Object.values(await bagCounts(page)))).toBe(88);
});

test("a word that is not in the dictionary is refused and its tiles can be taken back", async ({ page }) => {
  await startGame(page);
  for (const [tile, name] of [["T", "H8"], ["D", "I8"], ["A", "J8"]] as const) await placeByClick(page, tile, name);
  await page.getByRole("button", { name: "Play word" }).click();
  await expect(page.getByText("TDA is not a word.")).toBeVisible();
  await expect(page.getByText("7 words left")).toBeVisible();

  await square(page, "I8").click();
  await expect(rackTiles(page)).toHaveCount(5);
  await page.getByRole("button", { name: "Take back" }).click();
  await expect(rackTiles(page)).toHaveCount(7);
  await expect(square(page, "H8")).toHaveAccessibleName("H8, double word");
});

test("a swap uses one of the seven words, and a new game follows the last one", async ({ page }) => {
  await startGame(page);
  for (let left = 6; left >= 0; left--) {
    await page.getByRole("button", { name: "Swap tiles" }).click();
    await rackTiles(page).nth(0).click();
    await rackTiles(page).nth(3).click();
    await page.getByRole("button", { name: "Swap 2 tiles" }).click();
    await expect(page.getByText(`${left} ${left === 1 ? "word" : "words"} left`)).toBeVisible();
    await expect(rackTiles(page)).toHaveCount(7);
    expect(sum(Object.values(await bagCounts(page)))).toBe(93);
  }
  await expect(page.getByRole("button", { name: "Swap tiles" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();
  // The game is over, so a tile stays on the rack.
  await rackTiles(page).first().click();
  await square(page, "H8").click();
  await rackTiles(page).last().dragTo(square(page, "H8"));
  await expect(rackTiles(page)).toHaveCount(7);
  await expect(square(page, "H8")).toHaveAccessibleName("H8, double word");
  await page.getByRole("button", { name: "New game" }).click();
  await expect(page.getByText("7 words left")).toBeVisible();
  await expect(rackTiles(page)).toHaveCount(7);
});

// Intent: a game is played with seven tiles, so a tile cannot land on another one.
test("a tile dropped where another is about to land does not replace it", async ({ page }) => {
  await page.addInitScript(() => {
    const { animate } = Element.prototype;
    Element.prototype.animate = function (keyframes, options) {
      const slow = (window as { slow?: boolean }).slow && typeof options === "object";
      return animate.call(this, keyframes, slow ? { ...options, duration: 3000 } : options);
    };
  });
  await startGame(page);
  await placeByClick(page, "D", "H8");
  await placeByClick(page, "A", "I8");
  await page.evaluate(() => Object.assign(window, { slow: true }));
  // A returns to the first free slot, which is where T and D are then dropped.
  const free = await page.locator("[data-slot]").evaluateAll((slots) =>
    slots.find((slot) => slot.tagName !== "BUTTON")!.getAttribute("data-slot"),
  );
  await square(page, "I8").click();
  const landing = page.locator(`[data-slot="${free}"]`);
  await rackTiles(page).filter({ hasText: "T" }).dragTo(landing);
  await square(page, "H8").dragTo(landing);
  await expect(rackTiles(page)).toHaveCount(7);
  const letters = await rackTiles(page).evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute("aria-label")));
  expect(letters.map((name) => name![0]).sort()).toEqual(["A", "B", "D", "O", "R", "R", "T"]);
});

// Intent: a tile takes 0.26 seconds to the board and 0.34 seconds from the bag,
// and no motion at all when a person asks their computer for less of it.
async function recordFlights(page: Page) {
  await page.addInitScript(() => {
    const flights: unknown[] = [];
    Object.assign(window, { flights });
    const { animate } = Element.prototype;
    Element.prototype.animate = function (keyframes, options) {
      const duration = typeof options === "object" ? options?.duration : options;
      flights.push([(this as HTMLElement).dataset.looseTile, duration]);
      return animate.call(this, keyframes, options);
    };
  });
  return () => page.evaluate(() => (window as unknown as { flights: [string, number][] }).flights);
}

test("tiles fly in their set times", async ({ page }) => {
  const flights = await recordFlights(page);
  await startGame(page);
  expect(await flights()).toEqual([..."?ORTRAD"].map((letter) => [letter, 340]));
  await placeByClick(page, "T", "H8");
  expect((await flights()).at(-1)).toEqual(["T", 260]);
});

test("with reduced motion, tiles appear in place", async ({ page }) => {
  const flights = await recordFlights(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await startGame(page);
  await placeByClick(page, "T", "H8");
  expect(await flights()).toEqual([]);
});
