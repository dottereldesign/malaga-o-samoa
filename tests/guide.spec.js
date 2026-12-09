import { test, expect } from "@playwright/test";
test("islands, place notes, search, saved stops and offline reopening", async ({
  page,
  context,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  await page.getByRole("button", { name: "Savaiʻi", exact: true }).click();
  await expect(page.locator("#card h2")).toHaveText("Saleaula Lava Field");
  await page.getByRole("button", { name: "Add to saved places" }).click();
  await page.getByRole("button", { name: "Read story" }).click();
  await expect(page.locator("dialog")).toContainText("Matavanu");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Find a place" }).click();
  await page.getByRole("searchbox").fill("Lufilufi");
  await page.getByRole("button", { name: /Piula Cave Pool Upolu/ }).click();
  await expect(page.locator("#card h2")).toHaveText("Piula Cave Pool");
  await page.getByRole("button", { name: "Field guide", exact: true }).click();
  await page.getByRole("button", { name: "Next page" }).click();
  await page.getByRole("button", { name: /The Mau in Apia/ }).click();
  await expect(page.locator("dialog")).toContainText("1929");
  await page.keyboard.press("Escape");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBeTruthy();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  await page.getByRole("button", { name: "Saved", exact: true }).click();
  await expect(page.locator("#page")).toContainText("Saleaula Lava Field");
  expect(errors).toEqual([]);
});
test("fixed mobile shell fits short and wide viewports", async ({ page }) => {
  await page.goto("./");
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const metrics = await page.evaluate(() => ({
      scroll: document.documentElement.scrollHeight,
      nav: document.querySelector("#nav").getBoundingClientRect().bottom,
      width: document.querySelector("#app").clientWidth,
      atlas: document.querySelector("#atlas").clientHeight,
    }));
    expect(metrics.scroll).toBeLessThanOrEqual(height);
    expect(metrics.nav).toBeLessThanOrEqual(height + 1);
    expect(metrics.width).toBeLessThanOrEqual(480);
    expect(metrics.atlas).toBeGreaterThan(80);
  }
});
