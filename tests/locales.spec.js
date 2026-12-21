import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { places, notes } from "../src/content.js";
import { startWelcome, chooseLanguage } from "./support/guide.js";
import { historyEvents } from "../src/history-events.js";

test("each offline language includes the complete place guide and handbook", () => {
  const dir = new URL("../src/locales/", import.meta.url);
  const source = [
    "The fine mat", "Fresh fish, lime and coconut cream, served chilled.", "Quick help",
    "A young coconut, please.", "Show meaning", "Hide meaning", "Open Trip Budget",
    "Search filters", "No matching filters", "Health & safety", "More places", "Ferry terminals", "Command centre",
    "Device backup", "Download backup", "Restore backup", "Onboarding sounds",
    "This backup contains {0} saved places and {1} trip entries.",
    "Open guide", "Design previews", "Preview Apia", "Tap Enable Location to continue.",
    "Replay onboarding", "Go to map", "Enable Location", "Tap here to return to your location.",
    "Update available", "Update", "Later", "Reloads this tab.", "Updating…",
    "Save your changes first.", "Couldn’t update. Try again.",
    ...places.flatMap(place => [place.intro, place.story, place.visit, place.more.story, place.more.visit]),
    ...notes.flatMap(note => [note.title, note.body]),
    ...historyEvents.flatMap(event => [event.title, event.body, event.artCaption]),
  ].filter(Boolean);
  const fields = text => (text.match(/\{\d+\}/g) ?? []).sort();
  let reference;
  for (const file of readdirSync(dir)) {
    const catalog = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
    const keys = Object.keys(catalog).sort();
    reference ??= keys;
    expect(keys, file).toEqual(reference);
    expect(source.filter(text => !catalog[text]?.trim()), file).toEqual([]);
    expect(keys.filter(key => fields(key).join() !== fields(catalog[key]).join()), file).toEqual([]);
  }
});

test("long translations keep settings, menu text and Upgrade clear of adjacent controls", async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(() => localStorage.setItem("sou-radio-enabled","off"));
  for (const code of ["fj","de","nl"]) {
    await page.setViewportSize({width:411,height:727});
    await page.goto("./");
    await startWelcome(page, false);
    await chooseLanguage(page,code);
    await expect(page.locator("html")).toHaveAttribute("lang",code);
    const next = page.locator("#intro-next");
    await next.click();
    await next.click();
    const localized = JSON.parse(readFileSync(new URL(`../src/locales/${code}.json`, import.meta.url),"utf8"));
    await expect(page.locator("#tour-locate")).toHaveAccessibleName(localized["Enable Location"]);
    await page.locator("#tour-locate").click();
    await next.click();
    await next.click();
    const plan = page.locator("#tour-membership");
    await expect(plan).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const heading = await plan.locator("h2").boundingBox();
    const upgrade = await plan.locator(".plan-upgrade").boundingBox();
    expect(heading.y + heading.height <= upgrade.y + 1 || heading.x + heading.width <= upgrade.x).toBe(true);
    await next.click();
    await page.setViewportSize({width:320,height:568});
    await page.locator("#menu-button").click();
    const menu = page.locator("#menu-sheet");
    await expect(menu).toBeVisible();
    expect(await menu.locator("button").evaluateAll(buttons =>
      buttons.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.textContent))).toEqual([]);
    await page.locator("#menu-button").click();
    await page.locator("#activity-filter").click();
    const filter = page.locator("#place-filters");
    const search = filter.locator("input");
    await expect(search).toHaveAttribute("placeholder", localized["Search filters"]);
    await search.fill(localized["Internet access"]);
    await expect(filter.locator('[data-filter="Internet access"]')).toBeVisible();
    expect(await filter.locator(".filter-list").evaluate(node => node.scrollWidth - node.clientWidth)).toBe(0);
    await filter.locator("[data-dismiss-filters]").click();
    await page.locator("#settings").click();
    await expect(page.locator("#page [data-export]")).toBeAttached();
    await expect(page.locator(".settings-content")).not.toContainText(/Device backup|Download backup|Restore backup|Onboarding sounds/);
  }
});
