import {expect, test} from "@playwright/test";
import {stat} from "node:fs/promises";
import {goldenStudies, studies} from "../src/character-studies.js";

test("published timings preserve the existing sheet and add ten Golden Edge loops", async () => {
  const atlases = studies.filter(study => study.frames);
  expect(atlases).toHaveLength(200);
  expect(new Set(atlases.map(study => study.id)).size).toBe(50);
  expect(studies[84].id).toBe("linelight");
  for (const study of atlases) {
    expect(study.frames.every(index => Number.isInteger(index) && index >= 0 && index < study.cols * study.rows)).toBe(true);
  }
  for (const asset of new Set(atlases.map(study => study.asset))) {
    expect((await stat(new URL(`../public/assets/character/${asset}.webp`, import.meta.url))).size).toBeGreaterThan(0);
  }
  expect(new Set(goldenStudies.map(study => study.movie)).size).toBe(10);
  for (const study of goldenStudies) {
    expect(study.fps).toBe(60);
    for (const dir of ["", "previews/"]) {
      expect((await stat(new URL(`../public/assets/character/${dir}${study.movie}`, import.meta.url))).size).toBeGreaterThan(0);
    }
  }
});

test("Golden Edge videos scrub, wrap and switch back to the original sheets", async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("./");
  await page.getByRole("button", {name:"Character sheet", exact:true}).click();
  const sheet = page.locator("#character-sheet");
  const cards = sheet.locator("[data-study]");
  await expect(cards.first()).toContainText("201");
  await sheet.getByLabel("Collection").selectOption({label:"Golden Edge"});
  await expect(cards).toHaveCount(10);
  const preview = cards.first().locator("video");
  await expect(preview).toHaveJSProperty("videoWidth",352);
  await expect(preview).toHaveJSProperty("paused",true);
  await cards.first().click();
  const film = sheet.locator(".cs-current video");
  await expect(film).toHaveJSProperty("videoWidth",800);
  await expect(film).toHaveJSProperty("duration",3);
  await sheet.getByRole("button",{name:"Previous drawing"}).click();
  await expect(sheet.locator("[data-frame]")).toHaveText("Frame 180 / 180");
  await expect.poll(() => film.evaluate(v=>v.currentTime)).toBeCloseTo(179.5/60,3);
  await sheet.getByLabel("Overlay previous").check();
  await expect.poll(() => sheet.locator(".cs-ghost video").evaluate(v=>v.currentTime)).toBeCloseTo(178.5/60,3);
  await sheet.getByRole("button",{name:"Next drawing"}).click();
  await expect(sheet.locator("[data-frame]")).toHaveText("Frame 1 / 180");
  await expect(sheet.getByRole("link",{name:"MP4"})).toHaveAttribute("href",/gold-smile\.mp4$/);
  await sheet.getByRole("button",{name:"Play study"}).click();
  await expect.poll(() => film.evaluate(v=>v.currentTime)).toBeGreaterThan(.1);
  await page.keyboard.press("Escape");
  await sheet.getByLabel("Animation timing").selectOption({label:"Long hold"});
  await expect(cards).toHaveCount(50);
  await cards.filter({hasText:"The golden edge"}).click();
  await expect(sheet.locator(".cs-current video")).toHaveCount(0);
  await expect(sheet.locator("[data-frame]")).toHaveText("Drawing 1 / 9");
  await expect(sheet.getByRole("link",{name:"Atlas"})).toHaveAttribute("href",/linelight\.webp$/);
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
