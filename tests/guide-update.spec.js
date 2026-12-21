import {test as base, expect} from "@playwright/test";
import {updateSite} from "./support/update-site.js";

const test = base.extend({
  site: async ({context}, use) => {
    const site = await updateSite();
    await context.addInitScript(() => {
      localStorage.setItem("malaga-local-diagnostics","off");
      localStorage.setItem("malaga-design-preview","off");
      localStorage.setItem("malaga-tour-complete","yes");
      localStorage.setItem("sou-radio-enabled","off");
    });
    try { await use(site); } finally { await site.close(); }
  },
});
test.setTimeout(60000);
test.use({reducedMotion:"reduce"});
const prompt = "#guide-update";
const update = "#guide-update [data-update-apply]";
const build = page => page.locator('meta[name="guide-build"]').getAttribute("content");

async function start(page, site) {
  await page.goto(site.url);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await expect(page.locator("#open-guide")).toBeVisible();
  await expect(page.locator(prompt)).toBeHidden();
  expect(await build(page)).not.toBe(site.build);
}
async function offer(page, site) {
  site.publish();
  await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
  await expect(page.locator(prompt)).toBeVisible();
  await expect(page.locator(prompt)).toContainText("Update available");
}
async function updated(page, site) {
  await expect.poll(() => build(page)).toBe(site.build);
  await expect(page.locator("#open-guide")).toBeVisible();
  await expect(page.locator(prompt)).toBeHidden();
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).waiting === null)).toBe(true);
}

test("a waiting guide can be deferred, then applied offline from Settings", async ({page,site}) => {
  await start(page,site);
  await page.evaluate(() => localStorage.setItem("malaga-saved",'["lalomanu"]'));
  await offer(page,site);
  // An update may already be waiting before the page registers listeners.
  await page.reload();
  await expect(page.locator(prompt)).toBeVisible();
  await page.locator("[data-update-later]").click();
  await expect(page.locator(prompt)).toBeHidden();
  await page.locator("#open-guide").click();
  await page.locator("#settings[data-update]").click();
  const row = page.locator(".settings-content .guide-update");
  await expect(row).toBeVisible();
  site.disconnect();
  await row.locator("[data-update-apply]").click();
  await updated(page,site);
  expect(await page.evaluate(() => localStorage.getItem("malaga-saved"))).toBe('["lalomanu"]');
  await page.locator("#open-guide").click();
  await expect(page.locator("#settings")).not.toHaveAttribute("data-update","");
});

test("only the consenting tab reloads, with lazy chunks still available in the old tab", async ({context,page,site}) => {
  await start(page,site);
  const other = await context.newPage();
  await start(other,site);
  await offer(page,site);
  await expect(other.locator(prompt)).toBeVisible();
  const old = await build(other);
  const stamp = await other.evaluate(() => performance.timeOrigin);
  await page.locator(update).click();
  await updated(page,site);
  await other.bringToFront();
  expect(await build(other)).toBe(old);
  expect(await other.evaluate(() => performance.timeOrigin)).toBe(stamp);
  site.disconnect();
  expect(await other.evaluate(async path => (await import(path)).default, "./" + site.chunk)).toBe("previous");
  await other.locator(update).click();
  await updated(other,site);
});

test("an unfinished trip survives navigation, a blocked update and another tab updating", async ({page,context,site}) => {
  await start(page,site);
  await page.locator("#open-guide").click();
  const budget = async () => {
    await page.locator("#menu-button").click();
    await page.locator('#menu-sheet [data-tab="Trip Budget"]').click();
  };
  await budget();
  const title = page.locator('.trip-editor input[name="title"]');
  await title.fill("Bus fare");
  await page.locator('#nav [data-tab="Saved"]').click();
  const other = await context.newPage();
  await start(other,site);
  await offer(other,site);
  await other.locator(update).click();
  await updated(other,site);
  await page.bringToFront();
  await page.locator(update).click();
  await expect(page.locator(prompt)).toContainText("Save your changes first.");
  await budget();
  await expect(title).toHaveValue("Bus fare");
  await page.locator(".trip-editor [type=submit]").click();
  await expect(page.locator(".trip-records")).toContainText("Bus fare");
  await page.locator(update).click();
  await updated(page,site);
  await page.locator("#open-guide").click();
  await budget();
  await expect(page.locator(".trip-records")).toContainText("Bus fare");
});

test("an evicted update keeps the offline guide working and repairs on retry", async ({page,site}) => {
  await start(page,site);
  await offer(page,site);
  const old = await build(page);
  const removed = await page.evaluate(async build => {
    const name = (await caches.keys()).find(k => k.endsWith(":" + build));
    const cache = await caches.open(name);
    return cache.delete("index.html", {ignoreSearch:true});
  },site.build);
  expect(removed).toBe(true);
  site.disconnect();
  await page.locator(update).click();
  await expect(page.locator(prompt)).toContainText("Couldn’t update. Try again.");
  expect(await build(page)).toBe(old);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).waiting?.state)).toBe("installed");
  await page.locator("#open-guide").click();
  await expect(page.locator("#app:not([data-intro])")).toBeVisible();
  site.reconnect();
  await page.locator(update).click();
  await updated(page,site);
});

test("returning to the guide discovers an update and keeps narrow translated buttons intact", async ({page,site}) => {
  await page.setViewportSize({width:320,height:568});
  const now = Date.now();
  await page.clock.setFixedTime(now);
  await start(page,site);
  site.publish();
  await page.clock.setFixedTime(now + 61000);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.locator(prompt)).toBeVisible();
  for (const language of ["de","fr","sm","fj","nl","hif","ja","ko","zh-Hans","en"]) {
    await page.locator("#preferred-language").evaluate((select, code) => {
      select.value = code;
      select.dispatchEvent(new Event("change",{bubbles:true}));
    },language);
    await expect(page.locator("html")).toHaveAttribute("lang",language);
    expect(await page.locator(prompt).evaluate(el => {
      const range = document.createRange();
      return el.scrollWidth <= el.clientWidth && [...el.querySelectorAll("button")].every(button => {
        range.selectNodeContents(button);
        return range.getBoundingClientRect().height < 24 && button.clientHeight >= 44;
      });
    }),language).toBe(true);
  }
  await page.locator(".logo-start").click();
  await expect(page.locator(prompt)).toBeHidden();
  await page.locator("#intro-next").click();
  await expect(page.locator(".language-trigger")).toBeVisible();
  await expect(page.locator(prompt)).toBeHidden();
});
