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
test("portrait loader cycles ten effects, remembers the selection and exits", async ({ page }) => {
  await page.clock.install();
  await page.goto("./");
  const next = page.getByRole("button", { name: "Next glasses effect" });
  const previous = page.getByRole("button", { name: "Previous glasses effect" });
  await page.getByRole("button", { name: "Hold screen" }).click();
  await page.clock.fastForward(10000);
  await expect(page.getByRole("button", { name: "Enter guide" })).toBeVisible();
  await expect(page.locator("#effect-name")).toContainText("01 / 10");
  await previous.click();
  await expect(page.locator("#effect-name")).toContainText("10 / 10");
  const drawings = new Set();
  for (let i = 1; i <= 10; i++) {
    await next.click();
    await expect(page.locator("#effect-name")).toContainText(String(i).padStart(2, "0") + " / 10");
    drawings.add(await page.locator("#lens-art").innerHTML());
  }
  expect(drawings.size).toBe(10);
  await page.getByRole("button", { name: "Enter guide" }).click();
  await expect(page.locator("#portrait-loader")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("#effect-name")).toContainText("Island voyage");
  await expect(page.locator("#portrait-loader")).toHaveCount(0);
});
