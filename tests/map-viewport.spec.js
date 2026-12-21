import {expect, test} from "@playwright/test";
import {enterGuide, findPlace} from "./support/guide.js";

const portrait = {width: 411, height: 727};
const landscape = {width: 727, height: 411};
test.use({viewport: portrait, hasTouch: true, isMobile: true, reducedMotion: "reduce"});
test.beforeEach(async ({page}) => {
  await page.addInitScript(() => localStorage.setItem("sou-radio-enabled", "off"));
  await page.goto("./");
  await enterGuide(page);
  await expect(page.locator("#activity-filter")).toBeVisible();
});

async function showServices(page, name, island) {
  await page.locator("#activity-filter").tap();
  const option = page.locator(`[data-filter="${name}"]`);
  if (!await option.isVisible()) await page.locator(".filter-list details").filter({has:option}).locator("summary").tap();
  await option.tap();
  await page.locator(`#islands [data-island="${island}"]`).tap();
  await expect(page.locator("#explore")).toHaveAttribute("data-card-open", "");
}

// A sign is only useful if the browser sends that tap to the sign itself.
// Also check the forecast, which can cover a sign without intercepting a tap.
async function blockedSigns(page) {
  return page.locator("#atlas").evaluate(frame => {
    const area = frame.getBoundingClientRect();
    const forecast = frame.querySelector(".map-forecast")?.getBoundingClientRect();
    const blocked = [];
    for (const el of frame.querySelectorAll(".placepin,.map-cluster")) {
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (x <= area.left || x >= area.right || y <= area.top || y >= area.bottom) continue;
      const hit = document.elementFromPoint(x, y);
      if (!el.contains(hit) || (forecast?.width && x < forecast.right && y < forecast.bottom))
        blocked.push(el.title);
    }
    return blocked;
  });
}

test("touch targets clear map controls with a service card and both preview modes", async ({page}) => {
  await showServices(page, "Accommodation", "Savaiʻi");
  const cluster = page.locator('.map-cluster[data-count="9"]');
  await expect(cluster).toBeVisible();
  await expect.poll(() => blockedSigns(page)).toEqual([]);
  await cluster.tap();
  await expect(page.locator("#atlas")).not.toHaveAttribute("data-preview", "");
  await expect(page.locator(".service-pin")).not.toHaveCount(0);
  await showServices(page, "Banks & ATMs", "Upolu");
  await expect.poll(() => blockedSigns(page)).toEqual([]);
  await page.locator("#toggle-map-tools").tap();
  await expect.poll(() => blockedSigns(page)).toEqual([]);
  await page.setViewportSize({width: 320, height: 568});
  await showServices(page, "Bus stops", "Savaiʻi");
  await expect.poll(() => blockedSigns(page)).toEqual([]);
  await page.locator("#toggle-map-tools").tap();
  await expect.poll(() => blockedSigns(page)).toEqual([]);
});

test("a dense Apia cluster opens in smaller groups without losing stays", async ({page}) => {
  const clusters = page.locator("#map .map-cluster");
  const total = () => page.locator("#map .placepin, #map .map-cluster").evaluateAll(signs =>
    signs.reduce((n, el) => n + Number(el.dataset.count || 1), 0));
  for (const size of [portrait, {width: 320, height: 568}]) {
    await page.setViewportSize(size);
    await showServices(page, "Accommodation", "Upolu");
    const places = await total();
    const largest = await clusters.evaluateAll(signs => Math.max(...signs.map(s => Number(s.dataset.count))));
    expect(largest).toBeGreaterThan(50);
    await page.locator(`.map-cluster[data-count="${largest}"]`).tap();
    await expect.poll(() => blockedSigns(page)).toEqual([]);
    expect(await total()).toBe(places);
    const group = await clusters.evaluateAll(signs => {
      const r = document.querySelector("#atlas").getBoundingClientRect();
      return signs.findIndex(el => {
        const p = el.getBoundingClientRect(), x = p.x + p.width / 2, y = p.y + p.height / 2;
        return +el.dataset.count <= 12 && +el.dataset.count >= 4 &&
          x > r.left && x < r.right && y > r.top && y < r.bottom && el.contains(document.elementFromPoint(x,y));
      });
    });
    expect(group).toBeGreaterThanOrEqual(0);
    await clusters.nth(group).tap();
    await expect.poll(() => blockedSigns(page)).toEqual([]);
    expect(await total()).toBe(places);
    expect(await page.locator("#map .service-pin").count()).toBeGreaterThanOrEqual(4);
  }
});

test("rotating with the map card open never pans back under it", async ({page}) => {
  await showServices(page, "Accommodation", "Savaiʻi");
  const terrain = page.locator("#map .leaflet-image-layer");
  const original = await terrain.boundingBox();
  for (const hidden of [false, true]) {
    for (const size of [landscape, portrait]) {
      if (hidden) await page.locator('#nav [data-tab="Handbook"]').tap();
      await page.setViewportSize(size);
      if (hidden) await page.locator('#nav [data-tab="Map"]').tap();
      await expect.poll(async () => (await terrain.boundingBox()).width < original.width).toBe(size === landscape);
      // Leaflet's old correction started after a successful first frame.
      await page.waitForTimeout(350);
      await expect.poll(() => blockedSigns(page)).toEqual([]);
    }
    const after = await terrain.boundingBox();
    expect(Math.abs(after.y - original.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(after.x - original.x)).toBeLessThanOrEqual(2);
  }
});

async function expectCentredPin(page) {
  await expect.poll(() => page.locator("#atlas").evaluate(frame => {
    const r = frame.getBoundingClientRect();
    const p = frame.querySelector(".placepin.chosen")?.getBoundingClientRect();
    if (!p) return Infinity;
    return Math.max(Math.abs(p.x + p.width / 2 - (r.x + r.width / 2)),
      Math.abs(p.y + p.height / 2 - (r.y + r.height / 2)));
  })).toBeLessThan(3);
}

test("a search pin stays centred in the visible part of a resized map", async ({page}) => {
  await findPlace(page, "Lalomanu");
  for (const size of [portrait, landscape, portrait]) {
    await page.setViewportSize(size);
    await expectCentredPin(page);
  }
});

test("Forward restores the Story card with its pin above the sheet", async ({page}) => {
  await page.setViewportSize({width: 320, height: 568});
  await findPlace(page, "Lalomanu");
  await page.locator("#tab-story").tap();
  await expectCentredPin(page);
  await page.goBack();
  await expect(page.locator("#card")).toBeHidden();
  await page.goForward();
  await expect(page.locator("#tab-story")).toHaveAttribute("aria-selected", "true");
  await expectCentredPin(page);
});

test("a short map opens the searched stay above the forecast and card", async ({page}) => {
  await page.setViewportSize({width: 320, height: 568});
  await page.getByRole("button", {name: "Find a place"}).tap();
  await page.getByRole("searchbox").fill("Aga Reef Resort");
  await page.locator("#results [data-stay]").first().tap();
  const popup = page.locator("#map .service-popup");
  await expect(popup.locator("h3")).toHaveText("Aga Reef Resort");
  await expect(page.locator('#map .placepin[title="Aga Reef Resort"]')).toBeVisible();
  for (const size of [{width: 320, height: 568}, {width: 390, height: 844}, landscape]) {
    await page.setViewportSize(size);
    // The listing may need a short Leaflet auto-pan on a compact screen.
    await expect.poll(async () => {
      const frame = await page.locator("#atlas").boundingBox();
      const box = await popup.boundingBox();
      return box.y >= frame.y && box.y + box.height <= frame.y + frame.height;
    }).toBe(true);
    await popup.locator("h3").tap({trial: true});
  }
  const link = popup.locator("a[target=_blank]").last();
  await link.scrollIntoViewIfNeeded();
  await link.tap({trial: true});
  await popup.locator(".leaflet-popup-close-button").tap();
  await expect(popup).toHaveCount(0);
  await expect.poll(() => blockedSigns(page)).toEqual([]);
});
