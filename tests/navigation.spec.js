import { test, expect } from "@playwright/test";
import { enterGuide, findPlace } from "./support/guide.js";

const pos = page => page.evaluate(() => history.state?.malaga?.i);
const at = (page, i) => expect.poll(() => pos(page)).toBe(i);
const nav = (page, name) => page.locator(`#nav [data-tab="${name}"]`).click();

test("reloading after tab changes leaves one guide root and preserves the previous document", async ({page}) => {
  await page.route("**/outside.html", route => route.fulfill({contentType:"text/html",body:"<h1>Previous site</h1>"}));
  await page.goto("./outside.html");
  await page.goto("./");
  await enterGuide(page);
  for (const [index, tab] of ["Handbook","Map","Handbook"].entries()) {
    await nav(page,tab);
    await at(page,index + 1);
  }
  await page.reload();
  await page.locator("#open-guide").click();
  await expect(page.locator("#map")).toBeVisible();
  await at(page,0);
  await page.locator("#settings").click();
  await at(page,1);
  await page.goBack();
  await expect(page.locator("#dialog")).toBeHidden();
  await at(page,0);
  await page.goBack();
  await expect(page.getByRole("heading",{name:"Previous site"})).toBeVisible();
});

test("Back and Forward resolve the top layer without leaving the guide", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  await at(page, 0);
  const menu = page.locator("#menu-button");
  await menu.click();
  await at(page, 1);
  await page.goBack();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await page.goForward();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await page.locator('#menu-sheet [data-tab="Getting Around"]').click();
  await expect(page.locator("#page h2").first()).toHaveText("Getting Around");
  await page.goBack();
  await expect(page.locator("#map")).toBeVisible();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await findPlace(page, "Lalomanu");
  await page.locator("#card [data-save]").click();
  await page.locator("#tab-story").click();
  await menu.click();
  await at(page, 2);
  await page.goBack();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#tab-story")).toHaveAttribute("aria-selected", "true");
  await page.goBack();
  await expect(page.locator("#card")).toBeHidden();
  await page.goForward();
  await expect(page.locator("#tab-story")).toHaveAttribute("aria-selected", "true");
  await nav(page, "Saved");
  await page.locator("#page [data-place=lalomanu]").click();
  await at(page, 3);
  await page.locator("#settings").click();
  await at(page, 4);
  await expect(page.getByRole("region", {name:"Settings"})).toBeVisible();
  await page.goBack();
  await expect(page.locator(".settings-panel")).toBeHidden();
  await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  await page.goBack();
  await expect(page.locator("#page [data-place=lalomanu]")).toBeVisible();
  await nav(page, "Handbook");
  await page.locator('[data-section="Currency"]').click();
  await page.locator("#settings").click();
  await at(page, 4);
  await page.locator("[data-settings-back]").click();
  await at(page, 3);
  await page.goBack();
  await expect(page.locator("#page [data-place=lalomanu]")).toBeVisible();
});

test("service totals track the actual island across the Apia shortcut", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  await findPlace(page, "Lalomanu");
  await expect(page.locator("#card")).toBeVisible();
  await page.locator("#locate").click();
  await expect(page.locator("#card")).toBeHidden();
  await expect(page.locator(".leaflet-popup-content")).toHaveText("Apia preview");
  await page.locator('[data-island="Savaiʻi"]').click();
  await page.locator("#activity-filter").click();
  await page.locator(".filter-list summary").filter({hasText:"Health & safety"}).click();
  await page.locator('[data-filter="Medical care"]').click();
  await expect(page.locator("#card p")).toContainText("5 mapped locations in the Savaiʻi area");
  await page.locator("#locate").click();
  await expect(page.locator('[data-island="Upolu"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#card p")).toContainText("24 mapped locations in the Upolu area");
  await expect(page.locator(".leaflet-popup")).toContainText("Apia preview");
});

test("Back dismisses the Apia preview at the root and Forward reopens it", async ({page}) => {
  await page.goto("./");
  await enterGuide(page);
  await page.locator("#locate").click();
  const popup = page.locator(".leaflet-popup-content");
  await expect(popup).toHaveText("Apia preview");
  await at(page, 1);
  await page.goBack();
  await at(page, 0);
  await expect(popup).toBeHidden();
  await expect(page.locator("#map")).toBeVisible();
  await page.goForward();
  await expect(popup).toHaveText("Apia preview");
  await page.locator(".leaflet-popup-close-button").click();
  await at(page, 0);
});

test("a stay search is one history step and Forward reopens the exact property", async ({page}) => {
  await page.goto("./");
  await enterGuide(page);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.locator("#search").click();
  await page.getByRole("searchbox").fill("Aga Reef Resort");
  await page.locator("#results [data-stay]").first().click();
  const heading = page.locator("#map .service-popup h3");
  await expect(heading).toHaveText("Aga Reef Resort");
  await at(page, 1);
  await page.goBack();
  await at(page, 0);
  await expect(heading).toBeHidden();
  await expect(page.locator("#card")).toBeHidden();
  await page.goForward();
  await expect(heading).toHaveText("Aga Reef Resort");
  await at(page, 1);
});

test("Back from a service pin keeps the filter and Forward restores the same map record", async ({page}) => {
  await page.goto("./");
  await enterGuide(page);
  await page.locator("#activity-filter").click();
  await page.locator(".filter-list summary").filter({hasText:"Essentials"}).click();
  await page.locator('[data-filter="Internet access"]').click();
  await at(page, 1);
  await page.locator("#map .service-pin").click();
  const popup = page.locator("#map .service-popup");
  await expect(popup).toContainText("LTS Internet Cafe");
  const record = popup.getByRole("link", {name:"Open map record"});
  const url = await record.getAttribute("href");
  await at(page, 2);
  await page.goBack();
  await expect(popup).toBeHidden();
  await expect(page.locator("#card h2")).toHaveText("Internet access");
  await page.goForward();
  await expect(popup).toContainText("LTS Internet Cafe");
  await expect(record).toHaveAttribute("href", url);
});

test("a completed tour offers direct entry with an optional replay", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("#open-guide")).toBeHidden();
  await enterGuide(page);
  await expect(page.locator("#map")).toBeVisible();
  await page.locator("#settings").click();
  await page.locator("#design-preview").uncheck();
  await page.locator("[data-settings-back]").click();
  await expect(page.locator("#toggle-map-tools")).toBeHidden();
  await page.reload();
  await expect(page.locator("#open-character-sheet")).toBeHidden();
  await page.locator("#open-guide").click();
  await expect(page.locator("#map")).toBeVisible();
  await expect(page.locator("#tour")).toBeHidden();
  await expect(page.locator(".weather-open")).toBeHidden();
  await expect(page.locator("#nav button > :is(svg,img)").first()).toBeVisible();
  await page.locator("#settings").click();
  await page.locator("#design-preview").check();
  await page.locator("[data-settings-back]").click();
  await expect(page.locator("#toggle-map-tools")).toBeVisible();
  await page.locator("#settings").click();
  await page.getByRole("button",{name:"Replay onboarding"}).click();
  await expect(page.locator(".logo-start")).toBeFocused();
  await expect(page.locator("#open-character-sheet")).toHaveAccessibleName("CS · Character sheet");
  await expect(page.locator("#open-guide")).toBeHidden();
  await enterGuide(page);
  await expect(page.locator("#map")).toBeVisible();
});

test("the portrait, wordmark and keyboard return to the active map without replaying onboarding",async({page})=>{
  await page.goto("./");
  await enterGuide(page);
  const home=page.getByRole("button",{name:"Go to map",exact:true});
  const origin=await page.evaluate(()=>performance.timeOrigin);
  await findPlace(page,"Lalomanu");
  await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  await page.locator("#tab-story").click();
  await nav(page,"Saved");
  await home.click();
  await expect(page.locator("#map")).toBeVisible();
  await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  await page.locator("#settings").click();
  const title=await page.locator(".header-wordmark").boundingBox();
  await page.mouse.click(title.x+title.width/2,title.y+title.height/2);
  await expect(page.locator("#map")).toBeVisible();
  await nav(page,"Handbook");
  await home.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#map")).toBeVisible();
  await expect(page.locator("#portrait-loader")).toHaveCount(0);
  await expect(page.locator("#app")).not.toHaveAttribute("data-intro",/.*/);
  expect(await page.evaluate(()=>performance.timeOrigin)).toBe(origin);
});

test("replay from Settings keeps saves and Enable Location uses Apia without accessing GPS",async ({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(()=>{
    localStorage.setItem("malaga-tour-complete","yes");
    localStorage.setItem("sou-radio-enabled","off");
    localStorage.setItem("malaga-saved",'["lalomanu"]');
    window.gpsCalls=0;
    for (const method of ["getCurrentPosition","watchPosition"]) {
      Object.defineProperty(navigator.geolocation,method,{value:()=>{window.gpsCalls++;}});
    }
  });
  await page.goto("./");
  await page.locator("#open-guide").click();
  await page.locator("#menu-button").click();
  await page.locator('[data-tab="LilLaumei"]').click();
  await page.locator("[data-game=hatch]").click();
  await expect(page.locator(".pet-care")).toBeVisible();
  const read=()=>page.evaluate(()=>["malaga-tour-complete","malaga-saved","malaga-lillaumei-v1"].map(k=>localStorage.getItem(k)));
  const before=await read();
  await page.locator("#settings").click();
  await page.locator("#replay-onboarding").click();
  await page.locator(".logo-start").click();
  const next=page.locator("#intro-next");
  for(let i=0;i<4;i++) await next.click();
  await expect(page.locator("#tour-position")).toHaveText("Tap Enable Location to continue.");
  await page.getByRole("button",{name:"Enable Location"}).click();
  await expect(page.locator("#tour-dot")).toBeVisible();
  await expect(page.locator("#tour-pin-label")).toHaveText("Apia");
  for(let i=0;i<3;i++) await next.click();
  await expect(page.locator("#map")).toBeVisible();
  await expect(page.locator("#map-home")).toBeEnabled();
  expect(await page.evaluate(()=>window.gpsCalls)).toBe(0);
  expect(await read()).toEqual(before);
  await page.locator("#menu-button").click();
  await page.locator('[data-tab="LilLaumei"]').click();
  await expect(page.locator(".pet-care")).toBeVisible();
});

test("history readers keep the topic bar in view and return from a menu tool at the same position", async ({page}) => {
  await page.goto("./");
  await enterGuide(page);
  await nav(page, "Handbook");
  const handbook = page.locator("#page");
  const strip = handbook.locator(".guide-sections");
  await expect(strip).toHaveCSS("position", "sticky");
  expect(await strip.locator("button").evaluateAll(buttons => new Set(buttons.map(b => b.offsetTop)).size)).toBe(1);
  await handbook.evaluate(el => el.scrollTo(0, 1400));
  await expect(strip).toBeInViewport({ratio:.99});
  const y = await handbook.evaluate(el => el.scrollTop);
  await page.locator("#menu-button").click();
  await page.locator('#menu-sheet [data-tab="Car Hire"]').click();
  await expect(handbook.locator("h2").first()).toHaveText("Car Hire");
  await page.goBack();
  await expect(strip).toBeInViewport({ratio:.99});
  await expect.poll(() => handbook.evaluate(el => el.scrollTop)).toBe(y);
  await handbook.locator('[data-section="History"]').click();
  await expect(handbook.locator('[data-section="History"]')).toBeFocused();
  await expect.poll(() => handbook.evaluate(el => el.scrollTop)).toBe(0);
  await handbook.locator('[data-section="Food"]').click();
  await expect(handbook.locator(".handbook-note")).toHaveCount(3);
});
