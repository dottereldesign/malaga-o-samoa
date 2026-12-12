import {expect, test} from "@playwright/test";
import {stat} from "node:fs/promises";
import {studies} from "../src/character-studies.js";

test("every published timing references a complete drawing atlas", async () => {
  expect(studies).toHaveLength(200);
  expect(new Set(studies.map(study => study.id)).size).toBe(50);
  for (const study of studies) {
    expect(study.frames.every(index => Number.isInteger(index) && index >= 0 && index < study.cols * study.rows)).toBe(true);
  }
  for (const asset of new Set(studies.map(study => study.asset))) {
    expect((await stat(new URL(`../public/assets/character/${asset}.webp`, import.meta.url))).size).toBeGreaterThan(0);
  }
});

test("character sheet opens from the welcome portrait and returns to the same step", async ({page}) => {
  await page.goto("./");
  const opener = page.getByRole("button", {name:"Character sheet", exact:true});
  const sheet = page.getByRole("dialog", {name:"Character sheet", exact:true});
  await expect(opener).toBeVisible();

  for (let visit = 0; visit < 2; visit++) {
    await opener.focus();
    await page.keyboard.press("Enter");
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(opener).toBeFocused();
    await expect(page.locator("#app")).toHaveAttribute("data-intro", "waiting");
    await expect(page.getByRole("button", {name:"Tap to start"})).toBeVisible();
    await expect(page.locator(".loader-flag")).toBeHidden();
  }
});

test("animation studies form two labelled columns within the phone viewport", async ({page}) => {
  await page.setViewportSize({width:360, height:740});
  await page.goto("./");
  await page.getByRole("button", {name:"Character sheet", exact:true}).click();
  const sheet = page.getByRole("dialog", {name:"Character sheet", exact:true});
  const studies = sheet.locator("button[data-study]");
  await expect(studies.nth(2)).toBeVisible();
  for (const index of [0, 1, 2]) await expect(studies.nth(index)).toHaveAccessibleName(/\S/);

  const [first, second, third] = await Promise.all([0, 1, 2].map(index => studies.nth(index).boundingBox()));
  expect(Math.abs(second.y - first.y)).toBeLessThan(2);
  expect(second.x).toBeGreaterThanOrEqual(first.x + first.width - 1);
  expect(Math.abs(third.x - first.x)).toBeLessThan(2);
  expect(third.y).toBeGreaterThanOrEqual(first.y + first.height - 1);
  expect(second.x + second.width).toBeLessThanOrEqual(360);
});
