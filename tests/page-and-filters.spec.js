import {test, expect} from "@playwright/test";
import {findPlace} from "./support/guide.js";
import {visitorServices} from "../src/visitor-services.js";
import {activityTypes} from "../src/field-content.js";

test.use({viewport:{width:390,height:844}, hasTouch:true, reducedMotion:"reduce"});
test.beforeEach(async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem("malaga-tour-complete","yes");
    localStorage.setItem("malaga-design-preview","off");
    localStorage.setItem("sou-radio-enabled","off");
  });
  await page.goto("./");
  await page.locator("#open-guide").tap();
  await expect(page.locator("#app")).not.toHaveAttribute("data-intro",/.*/);
});

test("filters sit over both map rows and preserve the camera, story and focus on return", async ({page}) => {
  await findPlace(page,"Lalomanu");
  await page.locator("#tab-story").tap();
  const trigger = page.locator("#activity-filter");
  const drawer = page.getByRole("region", {name:"Filter places"});
  const height = await page.locator("#atlas").boundingBox();
  const marker = page.locator("#map .chosen").first();
  const position = await marker.boundingBox();
  const card = await page.locator("#card").boundingBox();
  await trigger.tap();
  await expect(drawer).toBeVisible();
  await expect(page.locator("#dialog")).not.toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded","true");
  const bounds = await drawer.boundingBox();
  expect(bounds.x).toBeGreaterThan(25);
  expect(bounds.y).toBeLessThanOrEqual(height.y);
  expect(bounds.y + bounds.height).toBeGreaterThanOrEqual(card.y + card.height - 1);
  expect(await page.locator("#atlas").boundingBox()).toEqual(height);
  expect(await page.locator("#card").boundingBox()).toEqual(card);
  await expect(page.locator("#card")).toHaveAttribute("inert","");
  const keys = await drawer.locator("[data-filter]").evaluateAll(items => items.map(el=>el.dataset.filter));
  expect(keys.sort()).toEqual(["", ...Object.keys(activityTypes), ...Object.keys(visitorServices)].sort());
  await page.goBack();
  await expect(drawer).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.goForward();
  await expect(drawer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await trigger.tap();
  await page.touchscreen.tap(12, card.y+56);
  await expect(drawer).toBeHidden();
  await trigger.tap();
  await drawer.getByRole("button",{name:"All guide places"}).tap();
  await expect(drawer).toBeHidden();
  await expect(page.locator("#card")).not.toHaveAttribute("inert","");
  await expect(page.locator("#tab-story")).toHaveAttribute("aria-selected","true");
  expect(await marker.boundingBox()).toEqual(position);
  await page.goBack();
  await expect(page.locator("#card")).toBeHidden();
});

test("search reaches nested filters, clears, remembers selection, and restores the previous view", async ({page}) => {
  const trigger = page.locator("#activity-filter");
  const drawer = page.locator("#place-filters");
  const search = drawer.getByRole("searchbox");
  await trigger.tap();
  await search.fill("inaccessible filter");
  await expect(drawer.getByRole("status")).toHaveText("No matching filters");
  await search.fill("petrol");
  await expect(drawer.locator("[data-filter]:visible")).toHaveText("Fuel stations");
  await search.clear();
  await expect(drawer.locator("[data-filter]:visible")).toHaveCount(7);
  await search.fill("Wi-Fi");
  await search.press("Enter");
  await expect(drawer).toBeHidden();
  await expect(page.locator("#card h2")).toHaveText("Internet access");
  await expect(trigger).toHaveCSS("background-color","rgb(0, 43, 127)");
  await trigger.tap();
  const selected = drawer.locator("[aria-pressed=true]");
  await expect(selected).toHaveText("Internet access");
  await expect(selected).toBeInViewport();
  await expect(selected).toHaveCSS("background-color","rgb(0, 43, 127)");
  await expect(selected).toHaveCSS("color","rgb(255, 255, 255)");
  await expect(search).toHaveValue("");
  await page.locator('[data-filter="Swimming"]').tap();
  await expect(page.locator("#card")).toBeHidden();
  await page.goBack();
  await expect(page.locator("#card h2")).toHaveText("Internet access");
  await page.goBack();
  await expect(trigger).toHaveAttribute("data-active","false");
  await expect(page.locator("#card")).toBeHidden();
});

test("the drawer follows a horizontal pull, springs back or dismisses without a stray selection", async ({page}) => {
  await page.emulateMedia({reducedMotion:"no-preference"});
  const drawer = page.locator(".filter-drawer");
  await page.locator("#activity-filter").tap();
  const choice = page.locator('[data-filter="Swimming"]');
  await expect(choice).toBeInViewport();
  await drawer.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  const start = await choice.boundingBox();
  const left = (await drawer.boundingBox()).x;
  for (const distance of [34,125]) {
    await page.mouse.move(start.x + 20, start.y + 25);
    await page.mouse.down();
    await page.mouse.move(start.x + 20 + distance, start.y + 25, {steps:6});
    expect((await drawer.boundingBox()).x).toBeCloseTo(left + distance,0);
    await page.mouse.up();
    if (distance < 40) await expect.poll(async ()=>(await drawer.boundingBox()).x).toBeCloseTo(left,0);
  }
  await expect(drawer).toBeHidden();
  await expect(page.locator("#activity-filter")).toHaveAttribute("data-active","false");
});

test("header and nav work during filtering and Settings has its own history entry", async ({page}) => {
  await page.locator("#activity-filter").tap();
  await page.locator("#settings").tap();
  const settings = page.getByRole("region",{name:"Settings"});
  await expect(settings).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator("#place-filters")).toHaveAttribute("inert","");
  await expect(settings.getByRole("button",{name:"Back",exact:true})).toBeFocused();
  await page.goBack();
  await expect(page.locator("#atlas")).toBeVisible();
  await expect(page.locator("#place-filters")).not.toBeVisible();
  await page.goForward();
  await expect(settings).toBeVisible();
  await page.locator('#nav [data-tab="Handbook"]').tap();
  await expect(page.locator(".history-timeline")).toBeVisible();
  await page.locator("#settings").tap();
  await page.locator("[data-settings-back]").tap();
  await expect(page.locator(".history-timeline")).toBeVisible();
});
