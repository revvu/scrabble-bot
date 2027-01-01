import { expect, test } from "@playwright/test";

// Intent: an instructions page that ends with a very simple bot.
test("the guide leads from the rules to the sample bot in the editor", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "How to play" }).click();
  const titles = [
    "Seven words",
    "Placing tiles",
    "Colored squares",
    "Blanks and swaps",
    "What a bot gets",
    "What it returns",
    "Words and limits",
  ];
  for (const title of titles) {
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await page.getByRole("link", { name: "Next" }).click();
  }
  await expect(page.getByRole("heading", { level: 1, name: "A first bot" })).toBeVisible();
  await page.getByRole("button", { name: "Open it in the editor" }).click();
  await expect(page.getByRole("textbox", { name: /Python code/ })).toContainText("it plays the first word it finds");
});
