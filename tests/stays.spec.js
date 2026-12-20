import {expect, test} from "@playwright/test";
import {enterGuide} from "./support/guide.js";

test("global search finds both waterfalls, unmapped stays and visitor-service pins", async ({page}) => {
  await page.goto("./");
  await enterGuide(page);
  await page.locator("#search").click();
  const search = page.locator("#query");
  await search.fill("Amoa Resort");
  await expect(page.locator("#results strong").first()).toHaveText("Amoa Resort");
  await search.fill("waterfall");
  await expect(page.locator("#results strong")).toHaveText(["Afu Aau Falls","Papapapaitai Falls"]);
  await search.fill("Aganoa Lodge Samoa");
  await page.locator("#results [data-stay]").first().click();
  await expect(page.locator(".stay-list h3")).toHaveText(["Aganoa Lodge Samoa"]);
  await expect(page.locator(".stay-list [data-stay]")).toHaveCount(0);
  await page.locator("#dialog [data-close]").click();
  await page.locator("#search").click();
  await search.fill("Maota Airport");
  await page.locator("#results [data-service]").first().click();
  await expect(page.locator("#card h2")).toHaveText("Airports");
  await expect(page.locator(".leaflet-popup-content")).toContainText("Maota Airport");
  await expect(page.locator('#islands [aria-pressed="true"]')).toHaveText("Savaiʻi");
});

test("stay filters can combine rates and direct contacts without showing a blank map", async ({page}) => {
  await page.goto("./");
  await enterGuide(page);
  await page.locator("#menu-button").click();
  await page.locator('#menu-sheet [data-tab="Travel & Accommodation"]').click();
  await page.locator('[data-stays="Savaiʻi"]').first().click();
  const list = page.locator(".stay-list");
  const rows = list.locator(".stay-detail");
  await expect(rows).toHaveCount(28);
  await list.getByText("Direct contact", {exact:true}).click();
  const email = list.locator('a[href^="mailto:"]');
  await expect(email.first()).toBeAttached();
  await list.getByText("Published rates", {exact:true}).click();
  expect(await rows.count()).toBeGreaterThan(0);
  expect(await rows.count()).toBeLessThan(28);
  await expect(list.getByText("No published rates.")).toHaveCount(0);
  await list.locator("[data-stay]").first().click();
  await expect(page.locator("#dialog")).toBeHidden();
  await expect(page.locator(".leaflet-popup-content .stay-detail")).toBeVisible();
});

test("stay search keeps the dialog anchored, restores rows and reports anonymous timing", async ({page}) => {
  const events = [];
  page.on("request", request => {
    if (!request.url().endsWith("__diagnostics/v1/events")) return;
    events.push(...request.postDataJSON().events.filter(event => event.screen === "directory"));
  });
  await page.addInitScript(() => localStorage.setItem("sou-radio-enabled","off"));
  await page.goto("./");
  await enterGuide(page);
  const button = name => page.getByRole("button", {name, exact:true});
  await button("Menu").click();
  await button("Travel & Accommodation").click();
  await button("Upolu 123 stays").click();
  const search = page.getByRole("searchbox", {name:"Search stays by name"});
  const headings = page.locator(".stay-list h3");
  const close = button("Close");
  await search.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const names = await headings.allTextContents();
  expect(names.length).toBeGreaterThan(1);
  const bounds = () => Promise.all([search.boundingBox(),close.boundingBox()]);
  const initial = await bounds();
  await search.fill("zz-private-no-match");
  await expect(page.getByText("No stays match this name.")).toBeVisible();
  expect(await bounds()).toEqual(initial);
  await search.fill("Taufua");
  await expect(headings).toHaveText(["Taufua Beach Fales"]);
  expect(await bounds()).toEqual(initial);
  await search.fill("");
  expect(await headings.allTextContents()).toEqual(names);
  expect(await bounds()).toEqual(initial);
  await expect(search).toBeFocused();
  // Exercise the link measurement without contacting an outside site.
  await page.locator(".stay-list a").first().evaluate(link => {
    link.addEventListener("click", event => event.preventDefault(), {once:true});
    link.click();
  });
  await expect.poll(() => events.map(e => e.action), {timeout:15000})
    .toEqual(expect.arrayContaining(["render","filter","select"]));
  expect(JSON.stringify(events)).not.toMatch(/zz-private|Taufua|https?:|tel:/i);
});
