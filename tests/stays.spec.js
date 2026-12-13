import {expect, test} from "@playwright/test";
import {enterGuide} from "./support/guide.js";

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
  await button("Browse Upolu stays").click();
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
