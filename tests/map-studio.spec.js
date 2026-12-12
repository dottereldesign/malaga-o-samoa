import {expect, test} from "@playwright/test";
import {enterGuide} from "./support/guide.js";

test.beforeEach(async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(() => localStorage.setItem("sou-radio-enabled","off"));
});

const selection = page => page.locator(".studio-current").evaluateAll(buttons => buttons.map(button => button.title));
const controls = (page,key) => page.locator('.studio-pager[data-layer="'+key+'"] button');

async function waitForMap(page) {
  await page.waitForFunction(() => {
    const surfaces = document.querySelectorAll(".studio-surface");
    const images = [...document.querySelectorAll("#map .leaflet-image-layer, .studio-surface img")];
    const image = document.querySelector(".tour-map-camera img");
    return surfaces.length === 1 && images.length > 1 &&
      images.every(img => img.complete && img.naturalWidth > 0) &&
      (!image || image.src === document.querySelector("#map .leaflet-image-layer").src);
  });
}

test("Map studio cycles three independent layers, preserving a selected place and camera", async ({page}) => {
  test.setTimeout(60000);
  await page.goto("./");
  await enterGuide(page);
  await waitForMap(page);
  const defaults = ["Sunwake","Sunlit canopy","Ivory drop"];
  expect(await selection(page)).toEqual(defaults);
  await expect(page.locator(".studio-glints i").first()).toHaveCSS("animation-name","none");
  await expect(page.locator(".studio-sky")).toBeHidden();
  await page.emulateMedia({reducedMotion:"no-preference"});
  await expect(page.locator(".studio-sky")).toBeVisible();
  await expect(page.locator(".studio-glints i").first()).toHaveCSS("animation-name","studio-light");
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.locator('.placepin[title="Piula Cave Pool"]').click();
  const pin = page.locator("#map .placepin.chosen");
  const position = await pin.boundingBox();
  const cluster = page.locator("#map .map-cluster").first();
  const pins = new Set(), actions = new Set(), clusters = new Set();
  for (const [i,key] of ["ocean","land","pins"].entries()) {
    const items = new Set();
    const arrows = controls(page,key);
    for (let step = 0; step < 10; step++) {
      await arrows.last().click();
      const selected = await selection(page);
      items.add(selected[i]);
      selected[i] = defaults[i];
      expect(selected).toEqual(defaults);
      if (key === "pins") {
        pins.add(await pin.innerHTML());
        actions.add(await page.locator("#activity-filter").innerHTML());
        clusters.add(await cluster.evaluate(el => getComputedStyle(el.querySelector(".cluster-face")).getPropertyValue("--disc")));
      }
    }
    expect(items.size).toBe(10);
    expect(await selection(page)).toEqual(defaults);
    await arrows.first().click();
    await expect(arrows.nth(1)).toContainText("10 / 10");
    await arrows.last().click();
  }
  expect([pins.size,actions.size,clusters.size]).toEqual([10,10,10]);
  await waitForMap(page);
  expect(await pin.boundingBox()).toEqual(position);
  await expect(page.locator("#card h2")).toHaveText("Piula Cave Pool");
  await expect(page.locator(".map-label")).toBeVisible();
  await expect(page.locator("#map .leaflet-image-layer")).toHaveCount(1);
});

test.describe("incomplete map pack", () => {
  test.use({serviceWorkers:"block"});
  test("Map studio keeps core artwork when optional styles cannot download", async ({page}) => {
    await page.route("**/map-studio/land/paper.webp", route => route.abort());
    await page.route("**/map-studio/ocean/pearl.webp", route => route.abort());
    await page.goto("./");
    await enterGuide(page);
    await controls(page,"land").last().click();
    await expect(page.locator(".studio-feedback")).toHaveText("Style unavailable");
    await controls(page,"ocean").last().click();
    await expect(page.locator(".studio-feedback")).toHaveText("Style unavailable");
    await waitForMap(page);
    await expect(page.locator("#map .leaflet-image-layer")).toHaveAttribute("src",/canopy.webp$/);
    await expect(page.locator(".studio-surface img").first()).toHaveAttribute("src",/sunwake.webp$/);
    await controls(page,"land").last().click();
    await controls(page,"ocean").last().click();
    await waitForMap(page);
    await expect(page.locator("#map .leaflet-image-layer")).toHaveAttribute("src",/prism.webp$/);
    await expect(page.locator(".studio-surface img").first()).toHaveAttribute("src",/bloom.webp$/);
  });
});

test("Map studio previews and combines all ten looks offline and restores the original menu", async ({page,context}) => {
  test.setTimeout(60000);
  await page.goto("./");
  await enterGuide(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const health = await page.evaluate(() => new Promise(resolve => {
    const channel = new MessageChannel();
    channel.port1.onmessage = e => { channel.port1.close(); resolve(e.data); };
    navigator.serviceWorker.controller.postMessage({type:"offline-prepare"},[channel.port2]);
  }));
  expect(health.packs.studio.total).toBeGreaterThan(30);
  expect(health.packs.studio.cached).toBe(health.packs.studio.total);
  await context.setOffline(true);
  const gallery = page.locator("#studio-gallery");
  const cards = gallery.locator(".studio-grid button");
  const layers = [new Set(),new Set(),new Set()];
  for (let i=0; i<10; i++) {
    await page.locator(".studio-looks").click();
    await expect(cards).toHaveCount(10);
    await cards.nth(i).click();
    await waitForMap(page);
    (await selection(page)).forEach((name,index) => layers[index].add(name));
  }
  expect(layers.map(set => set.size)).toEqual([10,10,10]);
  for (const layer of ["land","pins","ocean"]) {
    await controls(page,layer).nth(1).click();
    await expect(gallery.locator(".studio-grid")).toHaveAttribute("data-layer",layer);
    await expect(cards).toHaveCount(10);
    await cards.nth(1).click();
  }
  const mix = ["Pearl pools","Cut paper","Flag day"];
  expect(await selection(page)).toEqual(mix);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await enterGuide(page);
  expect(await selection(page)).toEqual(mix);
  await page.locator("#settings").click();
  await page.getByRole("button",{name:"Original maps"}).click();
  await page.getByRole("radio",{name:"Golden Hour"}).check();
  await page.locator("#ocean-choice").selectOption("jade");
  await page.locator(".settings-heading button").click();
  await expect(page.locator(".studio-toolbar")).toBeHidden();
  await expect(page.locator(".ocean-name")).toHaveText("Jade currents");
  await page.locator("#map-icon-picker [data-cycle='1']").click();
  await page.locator("#settings").click();
  const settings = page.locator(".settings-panel");
  await settings.locator('[data-collection="studio"]').click();
  expect(await selection(page)).toEqual(mix);
  await settings.locator('[data-collection="original"]').click();
  await expect(page.locator("#ocean-choice")).toHaveValue("jade");
  await expect(page.locator("#map-icon-picker output")).toHaveText("2 / 10");
});

test("Map studio keeps preview captions and navigation reachable on a small phone", async ({page}) => {
  await page.setViewportSize({width:320, height:568});
  await page.goto("./");
  await enterGuide(page);
  await page.locator(".studio-looks").click();
  const gallery = page.locator("#studio-gallery");
  const captions = gallery.locator(".studio-caption");
  await expect(captions).toHaveCount(10);
  expect(await captions.evaluateAll(entries => entries.every(entry =>
    entry.getBoundingClientRect().bottom <= entry.closest("button").getBoundingClientRect().bottom
  ))).toBe(true);
  await captions.last().scrollIntoViewIfNeeded();
  await expect(captions.last()).toBeInViewport({ratio:.95});
  await expect(gallery.locator(".round")).toBeInViewport({ratio:.95});
  await captions.last().click();
  expect(await selection(page)).toEqual(["Star atlas","Molten basalt","Wayfinding"]);
  await expect(page.locator(".studio-looks")).toBeFocused();
});
