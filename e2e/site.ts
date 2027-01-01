import { expect, type Locator, type Page } from "@playwright/test";

/**
 * The site takes its seeds from the browser's random numbers, so fixing those repeats a game.
 * Returns the seed that the site then uses.
 */
export async function fixSeed(page: Page, number: number): Promise<string> {
  await page.addInitScript((value) => {
    crypto.getRandomValues = <T extends ArrayBufferView | null>(array: T): T => {
      if (array instanceof Uint32Array) array.fill(value);
      return array;
    };
  }, number);
  return number.toString(16).padStart(8, "0").repeat(4);
}

/** Saves a bot the way a person does, in the editor. */
export async function writeBot(page: Page, name: string, code: string): Promise<void> {
  await page.goto("/how-to-play/a-first-bot");
  await page.getByRole("button", { name: "Open it in the editor" }).click();
  await page.getByLabel("Bot name").fill(name);
  await openFile(page, code);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
}

export async function openFile(page: Page, code: string): Promise<void> {
  const file = { name: "bot.py", mimeType: "text/x-python", buffer: Buffer.from(code) };
  await page.locator("input[type=file]").setInputFiles(file);
}

/** Replaces the code the way a paste does, without the clipboard of the computer that runs the test. */
export async function paste(page: Page, code: string): Promise<void> {
  const editor = page.getByRole("textbox", { name: /Python code/ });
  await editor.press("ControlOrMeta+a");
  await editor.evaluate((element, text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", text);
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }, code);
}

export const rackTiles = (page: Page): Locator => page.getByRole("group", { name: "Rack" }).getByRole("button");

export const square = (page: Page, name: string): Locator => page.locator(`[data-square="${name}"]`);

/** How many of each letter the page says are in the bag. */
export async function bagCounts(page: Page): Promise<Record<string, number>> {
  const items = await page.locator("[data-letter-counts] li").evaluateAll((all) =>
    all.map((item) => {
      const { letter, count } = (item as HTMLElement).dataset;
      return [letter!, Number(count)] as const;
    }),
  );
  return Object.fromEntries(items);
}

export const sum = (numbers: readonly number[]): number => numbers.reduce((total, each) => total + each, 0);
