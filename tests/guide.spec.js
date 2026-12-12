import { chooseLanguage, enterGuide, findPlace, startWelcome } from "./support/guide.js";
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const servicePoints = JSON.parse(readFileSync(new URL("../src/service-points.json", import.meta.url), "utf8"));
const stays = JSON.parse(readFileSync(new URL("../src/stays.json", import.meta.url), "utf8"));

test.beforeEach(async ({page}, info) => {
  if (info.title.startsWith("Sou Radio")) return;
  await page.addInitScript(() => localStorage.setItem("sou-radio-enabled", "off"));
});

function mappedPlaces(page) {
  return page.locator("#map .placepin, #map .map-cluster").evaluateAll(markers =>
    markers.reduce((total, marker) => total + Number(marker.dataset.count || 1), 0));
}

async function wheelZoom(page, delta) {
  const frame = await page.locator("#atlas").boundingBox();
  await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2);
  await page.mouse.wheel(0, delta);
}

async function mockRadioPlayback(page) {
  await page.route("https://w.soundcloud.com/player/api.js", route => route.fulfill({
    contentType: "application/javascript",
    body: `const Events = {READY:"ready", PLAY:"play", PLAY_PROGRESS:"progress", ERROR:"error", FINISH:"finish"};
      window.SC = {Widget: Object.assign(() => {
        const handlers = {};
        window.sendPosition = ms => handlers.progress?.({currentPosition:ms});
        return {bind(key, fn) { handlers[key] = fn; if (key === "ready") queueMicrotask(fn); },
          unbind(key) { delete handlers[key]; }, getVolume(fn) { fn(80); },
          setVolume(value) { window.radioVolume = value; },
          play() { window.volumeAtStart = window.radioVolume; handlers.play?.(); }, pause() {}};
      }, {Events})};`,
  }));
  await page.route("https://w.soundcloud.com/player/?**", route => route.fulfill({body:""}));
}

test("Sou Radio waits for the simultaneous warm pulse and gleam, then frames the flag with the music", async ({page}) => {
  await mockRadioPlayback(page);
  await page.goto("./");
  const logo = page.getByRole("button",{name:"Tap to start"});
  const portrait = logo.locator(".loader-portrait");
  const gleam = logo.locator(".lens-drift");
  const pulse = logo.locator(".welcome-pulse");
  const initial = await portrait.boundingBox();
  await expect(gleam).toBeHidden();
  await expect(pulse).toHaveCount(0);
  await logo.click();
  await expect(pulse).toHaveCount(3);
  const timing = await pulse.evaluateAll(layers => layers.map(layer => {
    const [animation] = layer.getAnimations();
    const [gleam] = document.querySelector(".logo-start .lens-drift").getAnimations();
    const drift = Math.abs(animation.startTime - gleam.startTime);
    animation.pause();
    animation.currentTime = 880;
    const {duration,iterations} = animation.effect.getTiming();
    return {duration,iterations,drift};
  }));
  for (const layer of timing) {
    expect(layer.duration).toBe(1600);
    expect(layer.iterations).toBe(1);
    expect(layer.drift).toBeLessThan(1);
  }
  await page.waitForFunction(() => !!window.sendPosition);
  expect(await page.evaluate(() => window.volumeAtStart)).toBeUndefined();
  await expect(page.locator("#portrait-loader")).not.toHaveClass(/framing-flag/);
  await expect(gleam).toBeVisible();
  await expect(gleam).toHaveCSS("animation-name","lens-travel");
  expect(await portrait.boundingBox()).toEqual(initial);
  const peak = await pulse.evaluateAll(layers => layers.map(layer => {
    const ctx = layer.getContext("2d");
    return {opacity:Number(getComputedStyle(layer).opacity),
      left:ctx.getImageData(272,212,1,1).data[3], right:ctx.getImageData(358,194,1,1).data[3]};
  }));
  expect(peak).toHaveLength(3);
  for (const layer of peak) {
    expect(layer.opacity).toBeGreaterThan(.25);
    expect(layer.left).toBe(0);
    expect(layer.right).toBe(0);
  }
  await pulse.evaluateAll(layers => layers.forEach(layer => layer.getAnimations()[0].play()));
  await expect(pulse).toHaveCount(0);
  await page.waitForFunction(() => window.volumeAtStart === 0);
  await expect(gleam).toBeVisible();
  await expect(gleam).toHaveCSS("animation-name","lens-travel");
  expect(await portrait.boundingBox()).toEqual(initial);
  await expect(page.locator(".loader-flag")).toBeHidden();
  await page.evaluate(() => window.sendPosition(50));
  await expect(page.locator("#portrait-loader")).toHaveClass(/framing-flag/);
  const bars = page.locator(".loader-letterbox");
  const count = await bars.evaluate(el => {
    const motions=el.getAnimations({subtree:true});
    motions.forEach(animation => animation.pause());
    return motions.length;
  });
  expect(count).toBe(2);
  await expect(page.locator(".loader-flag")).toBeHidden();
  await bars.evaluate(el => el.getAnimations({subtree:true})[0].finish());
  await expect(page.locator(".loader-flag")).toBeHidden();
  await bars.evaluate(el => el.getAnimations({subtree:true}).forEach(animation => animation.finish()));
  await expect(page.locator(".loader-flag")).toBeVisible();
});

test("Sou Radio waits for audible playback to advance before revealing the flag", async ({page}) => {
  await page.emulateMedia({reducedMotion: "reduce"});
  await page.clock.install();
  await mockRadioPlayback(page);
  await page.goto("./");
  const gleam = page.locator(".logo-start .lens-drift");
  const hint = page.getByText("Tap to start", {exact:true});
  await expect(hint).toHaveCSS("opacity", "0");
  await expect(gleam).toBeHidden();
  await page.clock.fastForward(4000);
  await expect(page.locator(".radio-stream")).toHaveCount(0);
  await expect(page.locator(".loader-flag")).toBeHidden();
  await expect(hint).toHaveCSS("opacity", "1");
  await hint.click();
  await expect(page.locator(".welcome-pulse")).toHaveCount(0);
  await expect(hint).toHaveCSS("opacity", "0");
  await expect(gleam).toBeVisible();
  await page.waitForFunction(() => !!window.sendPosition);
  await page.clock.fastForward(4000);
  await page.evaluate(() => window.sendPosition(0));
  await expect(page.locator("#portrait-loader")).not.toHaveClass(/framing-flag/);
  expect(await page.evaluate(() => window.volumeAtStart)).toBe(0);
  await expect(page.locator(".loader-flag")).toBeHidden();
  await page.evaluate(() => window.sendPosition(100));
  await expect(page.locator("#portrait-loader")).toHaveClass(/framing-flag/);
  await expect(page.locator(".loader-flag")).toBeVisible();
  await page.evaluate(() => window.sendPosition(1200));
  expect(await page.evaluate(() => window.radioVolume)).toBe(40);
  await page.evaluate(() => window.sendPosition(2400));
  expect(await page.evaluate(() => window.radioVolume)).toBe(80);
  expect(await page.locator(".loader-letterbox").evaluate(el =>
    getComputedStyle(el,"::before").transitionProperty)).toBe("none");
});

for (const viewport of [{width:390,height:844}, {width:568,height:320}]) {
  test(`Sou Radio frames the flag on playback at ${viewport.width}×${viewport.height}`, async ({page}) => {
    await page.setViewportSize(viewport);
    await mockRadioPlayback(page);
    await page.goto("./");
    await page.getByRole("button",{name:"Tap to start"}).click();
    await page.waitForFunction(() => window.volumeAtStart === 0);
    const frame = page.locator(".loader-letterbox");
    const offsets = () => frame.evaluate(el => ["::before","::after"].map(side =>
      new DOMMatrixReadOnly(getComputedStyle(el,side).transform).m42));
    const open = await offsets();
    expect(open[0]).toBeLessThan(0);
    expect(open[1]).toBeGreaterThan(0);
    await page.evaluate(() => window.sendPosition(2200));
    await expect.poll(offsets, {intervals:[50]}).toEqual([0,0]);
    const aperture = await frame.boundingBox();
    const flag = page.locator(".loader-flag");
    await expect(flag).toBeVisible();
    expect(await flag.boundingBox()).toEqual(aperture);
    const start = page.getByRole("button",{name:"Get Started"});
    await expect(start).toBeVisible({timeout:10000});
    expect(await offsets()).toEqual([0,0]);
    await expect(start).toHaveCSS("background-color","rgb(255, 255, 255)");
    await start.click();
    await expect(frame).toHaveCount(0);
  });
}

test("Sou Radio fits the welcome screen and remembers the Settings preference", async ({ page }) => {
  await page.route("https://w.soundcloud.com/player/api.js", route => route.abort());
  await page.goto("./");
  await page.locator(".logo-start").click();
  await expect(page.getByRole("button", {name:"Retry"})).toBeVisible();
  await expect(page.locator(".loader-flag")).toBeHidden();
  await page.getByRole("button", {name:"Continue without music"}).click();
  const radio = page.locator(".sou-radio");
  await expect(radio).toBeVisible({timeout: 8000});
  for (const [width, height] of [[320,568], [568,320], [390,844]]) {
    await page.setViewportSize({width, height});
    const box = await radio.boundingBox();
    const start = page.locator("#intro-next");
    await expect(start).toBeVisible();
    expect(box.y + box.height).toBeLessThanOrEqual((await start.boundingBox()).y);
  }
  await expect(radio.getByRole("button")).toHaveCount(2);
  await expect(radio.locator(".radio-wordmark")).toHaveCSS("font-variant-caps", "normal");
  await expect(radio.locator(".radio-face")).toHaveCSS("border-top-width", "2px");
  await enterGuide(page);
  await page.getByRole("button", {name:"Settings"}).click();
  const preference = page.getByRole("checkbox", {name:"Sou Radio"});
  await preference.check();
  await preference.uncheck();
  await page.reload();
  await expect(radio.getByRole("status").first()).toHaveText("Radio off");
});

test("islands, place notes, search, saved stops and offline reopening", async ({
  page,
  context,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await enterGuide(page);
  await expect(page.locator("#card")).toBeHidden();
  await findPlace(page, "Lalomanu");
  const cardHeight = await page.locator("#card").evaluate(el => el.offsetHeight);
  await page.getByRole("button", { name: "Savaiʻi", exact: true }).click();
  await page.locator('.placepin[title="Saleaula Lava Field"]').click();
  await expect(page.locator("#card h2")).toHaveText("Saleaula Lava Field");
  expect(await page.locator("#card").evaluate(el => el.offsetHeight)).toBe(cardHeight);
  await expect(page.locator(".card-copy p")).toHaveCSS("font-style", "normal");
  await page.locator("#card").getByRole("button", {name: "Save", exact:true}).click();
  await expect(page.locator("#card").getByRole("button", {name:"Saved", exact:true})).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button", { name: "Read story" }).click();
  await expect(page.locator("dialog")).toContainText("Matavanu");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Find a place" }).click();
  await page.getByRole("searchbox").fill("Lufilufi");
  await page.getByRole("button", { name: /Piula Cave Pool Upolu/ }).click();
  await expect(page.locator("#card h2")).toHaveText("Piula Cave Pool");
  await page.getByRole("button", { name: "Handbook", exact: true }).click();
  const mau = page.locator(".history-entry").filter({ has: page.getByRole("heading", { name: "The Mau in Apia" }) });
  await mau.scrollIntoViewIfNeeded();
  await expect(mau).toContainText("1929");
  await expect(mau.getByRole("link")).toHaveAttribute("href", /^https:/);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBeTruthy();
  await context.setOffline(true);
  await page.reload();
  await enterGuide(page);
  await expect(page.locator("#card")).toBeHidden();
  await page.getByRole("button", { name: "Saved", exact: true }).click();
  await expect(page.locator("#page")).toContainText("Saleaula Lava Field");
  expect(errors).toEqual([]);
});
test("map appearance preserves the current place and loads detailed relief offline", async ({page, context}) => {
  await page.goto("./");
  await enterGuide(page);
  await findPlace(page, "Lalomanu");
  const base = page.locator(".leaflet-image-layer");
  const landmark = page.locator(".island-name").filter({hasText:"Upolu"});
  await expect(base).toHaveAttribute("src", /watercolour\/shore\/overview.webp$/);
  await expect(page.locator("#ocean-picker")).toContainText("Lagoon wash");
  const position = await landmark.boundingBox();
  const width = await base.evaluate(el => el.offsetWidth);
  await page.getByRole("button", {name: "Settings"}).click();
  await expect(page.getByRole("radio", {name:"Watercolour Relief"})).toBeChecked();
  await page.getByRole("radio", {name:"Golden Hour"}).check();
  await expect(page.getByRole("combobox", {name:"Ocean water"})).toHaveValue("gold");
  await page.getByRole("button", {name:"Close", exact:true}).click();
  await expect(page.locator("#map .map-atmosphere")).toBeVisible();
  await expect(page.locator("#map .map-atmosphere")).toHaveCSS("pointer-events", "none");
  await expect(page.locator("#map .ocean-facets i").first()).toHaveCSS("animation-name", "none");
  expect(await page.locator("#map .map-atmosphere").evaluate(el => getComputedStyle(el, "::after").animationName)).toBe("none");
  await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  expect(await landmark.boundingBox()).toEqual(position);
  expect(await base.evaluate(el => el.offsetWidth)).toBe(width);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".tour-map-camera img")).toHaveAttribute("src", /watercolour\/shore\/overview.webp$/);
  await expect(page.locator("#app")).toHaveAttribute("data-map-style", "golden-hour");
  await enterGuide(page);
  const startingName = await page.locator(".ocean-name").innerText();
  const names = new Set();
  for (let style = 0; style < 10; style++) {
    await page.getByRole("button", {name:"Next water style"}).click();
    names.add(await page.locator(".ocean-name").innerText());
    // Exercise the same offline surface URL as the map and tour for every choice.
    expect(await page.evaluate(async () => {
      const url = getComputedStyle(document.getElementById("app")).getPropertyValue("--ocean-texture");
      const img = new Image();
      img.src = url.match(/url\(["']?(.*?)["']?\)/)[1];
      await img.decode();
      return img.naturalWidth;
    })).toBeGreaterThan(0);
  }
  expect(names.size).toBe(10);
  await expect(page.locator(".ocean-name")).toHaveText(startingName);
  await page.getByRole("button", {name:"Previous water style"}).click();
  await expect(page.locator(".ocean-name")).toHaveText("Jade currents");
  await findPlace(page, "Lalomanu");
  await wheelZoom(page, -1200);
  const tiles = page.locator(".leaflet-overlay-pane img.leaflet-tile");
  await expect.poll(() => tiles.evaluateAll(items => items.length > 0 && items.every(el => el.complete && el.naturalWidth === 512))).toBe(true);
  await page.getByRole("button", {name:"Settings"}).click();
  await page.getByRole("radio", {name:"Kingdom Hexes"}).check();
  await expect(base).toHaveAttribute("src", /map-kingdom-hexes-dry.svg$/);
  await expect(tiles).toHaveCount(0);
  await expect(page.locator("#ocean-choice")).toBeHidden();
  await expect(page.locator("#map .map-atmosphere")).toBeHidden();
  await page.getByRole("radio", {name:"Watercolour Relief"}).check();
  await expect(page.locator("#ocean-choice")).toHaveValue("lagoon");
  await page.getByRole("radio", {name:"Golden Hour"}).check();
  await expect(page.locator("#ocean-choice")).toHaveValue("jade");
  await page.reload();
  await expect(page.locator(".ocean-name")).toHaveText("Jade currents");
});

test("overview crossings keep the island artwork on both relief maps", async ({page}) => {
  await page.goto("./");
  await enterGuide(page);
  const terrain = page.locator("#map .leaflet-image-layer");
  const detailTiles = page.locator("#map .leaflet-overlay-pane .leaflet-tile");
  const requestedTiles = [];
  page.on("request", request => {
    if (/\/shore\/\d+-\d+\.webp$/.test(new URL(request.url()).pathname)) requestedTiles.push(request.url());
  });
  for (const style of ["Watercolour Relief", "Golden Hour"]) {
    await page.getByRole("button", {name:"Settings"}).click();
    await page.getByRole("radio", {name:style}).check();
    await page.getByRole("button", {name:"Close", exact:true}).click();
    await page.emulateMedia({reducedMotion:"no-preference"});
    for (const island of ["Savaiʻi", "Upolu"]) {
      await page.getByRole("button", {name:island, exact:true}).click();
      await page.waitForTimeout(850); // Allow the pan and the tile fade to finish.
      await expect(terrain).toHaveCSS("opacity","1");
      expect(await terrain.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
      await expect(detailTiles).toHaveCount(0);
      expect(requestedTiles).toEqual([]);
    }
  }
});

test.describe("relief artwork fallback", () => {
  test.use({serviceWorkers:"block"});
  test("an unavailable close-up keeps the overview visible", async ({page}) => {
    let blocked = 0;
    await page.route(/\/watercolour\/shore\/\d+-\d+\.webp$/, route => {
      blocked++;
      return route.abort("failed");
    });
    await page.goto("./");
    await enterGuide(page);
    await wheelZoom(page, -1200);
    await expect.poll(() => blocked).toBeGreaterThan(0);
    await page.waitForTimeout(350);
    await expect(page.locator("#map .leaflet-image-layer")).toHaveCSS("opacity","1");
  });
});

test("the map card saves during the animation and can reverse a pending save", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  await findPlace(page, "Lalomanu");
  const button = page.locator("#card [data-save]");
  const savedPlaces = () => page.evaluate(() => JSON.parse(localStorage.getItem("malaga-saved") || "[]"));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await button.click();
  await expect(button.getByText("Saving", { exact: true })).toBeVisible();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  expect(await savedPlaces()).toEqual(["lalomanu"]);
  await expect(button.getByText("Saved", { exact: true })).toBeVisible();
  await expect(button).toHaveAccessibleName("Saved");
  await button.press("Enter");
  await expect(button).toHaveAttribute("aria-pressed", "false");

  await button.click();
  await expect(button.getByText("Saving", { exact: true })).toBeVisible();
  await button.press("Space");
  await expect(button).toHaveAccessibleName("Save");
  expect(await savedPlaces()).toEqual([]);
  await page.getByRole("button", { name: "Savaiʻi", exact: true }).click();
  await page.locator('.placepin[title="Saleaula Lava Field"]').click();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect(button).toHaveAccessibleName("Save");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await button.click();
  await expect(button.getByText("Saved", { exact: true })).toBeVisible();
  await expect(button).toBeFocused();
  expect(await savedPlaces()).toEqual(["saleaula"]);
  // A double tap may arrive before the browser grants the first storage lock.
  await button.evaluate(node => new Promise(resolve => {
    let completed = 0;
    function settled() {
      if (++completed === 2) {
        window.removeEventListener("malaga:saved-result", settled);
        resolve();
      }
    }
    window.addEventListener("malaga:saved-result", settled);
    node.click();
    node.click();
  }));
  await expect(button).toHaveAttribute("aria-pressed", "true");
  expect(await savedPlaces()).toEqual(["saleaula"]);
});

test("locating the demo waypoint pulls back before arriving in Apia", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  await page.getByRole("button", { name: "Savaiʻi", exact: true }).click();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const terrain = page.locator(".leaflet-image-layer");
  const startWidth = await terrain.evaluate(el => {
    const observer = new ResizeObserver(() => {
      const minimum = Math.min(Number(el.dataset.minWidth), el.offsetWidth);
      el.dataset.minWidth = minimum;
      if (el.offsetWidth > minimum * 1.05 && !el.dataset.approachStart)
        el.dataset.approachStart = performance.now();
    });
    el.dataset.minWidth = el.offsetWidth;
    observer.observe(el);
    return el.offsetWidth;
  });
  await page.getByRole("button", { name: "Show location · demo in Apia" }).click();
  await expect(page.locator(".leaflet-popup-content")).toHaveText("You are here", { timeout: 8000 });
  expect(await terrain.evaluate(el => performance.now() - Number(el.dataset.approachStart))).toBeGreaterThan(1200);
  expect(await terrain.evaluate(el => Number(el.dataset.minWidth))).toBeLessThan(startWidth);
  expect(await terrain.evaluate(el => el.offsetWidth)).toBeGreaterThan(startWidth);
  await expect(page.getByRole("button", { name: "Upolu", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("opening a saved stop animates to its pin above the card", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("malaga-saved", JSON.stringify(["apia", "saleaula"])));
  await page.goto("./");
  await enterGuide(page);
  const terrain = page.locator(".leaflet-image-layer");
  const overview = await terrain.evaluate(el => el.offsetWidth);
  for (const [id, title, motion] of [["apia", "Apia", "no-preference"], ["saleaula", "Saleaula Lava Field", "reduce"]]) {
    await page.locator('#nav [data-tab="Saved"]').click();
    await page.emulateMedia({ reducedMotion: motion });
    if (motion === "no-preference") {
      await page.locator("#map").evaluate(el => el.addEventListener("transitionstart", () => el.dataset.animated = "true", {once:true}));
    }
    await page.locator(`#page [data-place="${id}"]`).click();
    if (motion === "no-preference") await expect(page.locator("#map")).toHaveAttribute("data-animated", "true");
    await expect.poll(() => terrain.evaluate(el => el.offsetWidth)).toBeGreaterThan(overview);
    const marker = page.locator("#map .placepin.chosen");
    await expect(marker).toBeVisible();
    await expect(page.locator("#card h2")).toContainText(title);
    const frame = await page.locator("#atlas").boundingBox();
    await expect.poll(async () => {
      const pin = await marker.boundingBox();
      return Math.hypot(pin.x + pin.width/2 - frame.x - frame.width/2, pin.y + pin.height/2 - frame.y - frame.height/2);
    }).toBeLessThan(3);
  }
});

test.describe("touch map controls", () => {
  test.use({ hasTouch: true });
  test("Saved supports a held touch, persists its order and keeps quick taps for the map", async ({page, context}) => {
    const ids = ["piula", "apia", "lalomanu", "saleaula", "tosua", "afu", "mulifanua", "salelologa"];
    await page.addInitScript(ids => {
      if (!localStorage.getItem("malaga-saved")) localStorage.setItem("malaga-saved", JSON.stringify(ids));
    }, ids);
    await page.setViewportSize({width: 390, height: 360});
    await page.goto("./");
    await enterGuide(page);
    const savedTab = page.getByRole("button", {name: "Saved", exact: true});
    await savedTab.tap();
    const list = page.getByRole("list", {name: "Saved places"});
    const rows = list.locator("li");
    await expect(rows).toHaveCount(ids.length);
    await expect(page.locator("#page h2, #page .kicker")).toHaveCount(0);
    const touch = await context.newCDPSession(page);
    const send = (type, x, y) => touch.send("Input.dispatchTouchEvent", {
      type, touchPoints: type === "touchEnd" ? [] : [{x, y, id: 1}],
    });
    const first = await rows.first().boundingBox();
    const x = first.x + first.width / 2, y = first.y + first.height / 2;
    await send("touchStart", x, y + first.height * 2);
    for (let i = 1; i <= 6; i++) await send("touchMove", x, y + first.height * (2 - i / 3));
    await send("touchEnd");
    await expect.poll(() => page.locator("#page").evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    await page.locator("#page").evaluate(el => el.scrollTop = 0);
    await send("touchStart", x, y);
    await expect(rows.first()).toHaveClass(/sortable-chosen/);
    for (let step = 1; step <= 10; step++) {
      await send("touchMove", x, y + first.height * step / 5);
      await page.waitForTimeout(45);
    }
    await send("touchEnd");
    const order = () => rows.evaluateAll(items => items.map(el => el.dataset.id));
    await expect.poll(order).toEqual(["apia", "lalomanu", "piula", ...ids.slice(3)]);
    await list.getByRole("button", {name: "Reorder Lalomanu"}).tap();
    await list.getByRole("button", {name: "Move up"}).tap();
    const reordered = ["lalomanu", "apia", "piula", ...ids.slice(3)];
    await expect.poll(order).toEqual(reordered);
    await page.reload();
    await enterGuide(page);
    await savedTab.tap();
    expect(await order()).toEqual(reordered);
    await list.locator('[data-place="lalomanu"]').tap();
    await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  });

  test("pinch zoom works with stacked icon controls", async ({ page, context }) => {
    await page.goto("./");
    await enterGuide(page);
    await expect(page.locator(".map-actions svg")).toHaveCount(2);
    const filter = page.locator("#activity-filter"), locate = page.locator("#locate");
    await expect(filter).toHaveAccessibleName("Filter places");
    await expect(locate).toHaveAccessibleName(/Show location/);
    expect((await locate.boundingBox()).width).toBe(44);
    const top = await filter.boundingBox(), bottom = await locate.boundingBox();
    expect(top.x).toBe(bottom.x);
    expect(bottom.y - top.y - top.height).toBe(4);
    await expect(page.locator("#atlas .leaflet-control-scale, #plus, #minus")).toHaveCount(0);
    const terrain = page.locator(".leaflet-image-layer");
    const initial = await terrain.evaluate(el => el.offsetWidth);
    const frame = await page.locator("#atlas").boundingBox();
    const x = frame.x + frame.width / 2, y = frame.y + frame.height / 2;
    const touch = await context.newCDPSession(page);
    for (const distance of [30, 45, 65, 85]) {
      await touch.send("Input.dispatchTouchEvent", {
        type: distance === 30 ? "touchStart" : "touchMove",
        touchPoints: [{x: x - distance, y, id: 0}, {x: x + distance, y, id: 1}],
      });
    }
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(() => terrain.evaluate(el => el.offsetWidth)).toBeGreaterThan(initial);
  });
});

test("island pans keep their scale and can reverse mid-crossing", async ({ page }) => {
  await page.clock.install();
  await page.goto("./");
  await enterGuide(page);
  const upolu = page.getByRole("button", { name: "Upolu", exact: true });
  const savaii = page.getByRole("button", { name: "Savaiʻi", exact: true });
  await expect(upolu).toHaveAttribute("aria-pressed", "true");
  const terrain = page.locator(".leaflet-image-layer");
  const start = await terrain.boundingBox();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.pauseAt(new Date(Date.now() + 2000));
  await savaii.focus();
  await page.keyboard.press("Enter");
  await expect(savaii).toBeFocused();
  await page.clock.runFor(144);
  const crossing = await terrain.boundingBox();
  expect(crossing.x).toBeGreaterThan(start.x + 5);
  expect(crossing.width).toBeCloseTo(start.width, 2);
  await upolu.focus();
  await page.keyboard.press("Enter");
  await page.clock.runFor(700);
  const returned = await terrain.boundingBox();
  expect(Math.abs(returned.x - start.x)).toBeLessThanOrEqual(1);
  expect(returned.width).toBeCloseTo(start.width, 2);
  await expect(page.locator("#card")).toBeHidden();

  const map = await page.locator("#map").boundingBox();
  const x = map.x + map.width / 2;
  const y = map.y + map.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 50, y + 10, { steps: 6 });
  await page.clock.runFor(200);
  await page.mouse.up();
  await page.clock.runFor(700);
  const dragged = await terrain.boundingBox();
  expect(dragged.x).toBeGreaterThan(returned.x + 5);
  await upolu.focus();
  await page.keyboard.press("Enter");
  await page.clock.runFor(700);
  expect(await terrain.boundingBox()).toEqual(dragged);
});

test("dragging between islands and choosing a pin preserves the manual camera", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  const terrain = page.locator(".leaflet-image-layer");
  const overview = await terrain.boundingBox();
  await wheelZoom(page, -90);
  await expect.poll(() => terrain.evaluate(el => el.offsetWidth)).toBeGreaterThan(overview.width);
  await expect(page.locator(".leaflet-zoom-anim")).toHaveCount(0);
  const zoomed = await terrain.boundingBox();
  const frame = await page.locator("#atlas").boundingBox();
  const pin = page.locator('.placepin[title="Saleaula Lava Field"]');
  const targetX = frame.x + frame.width * .45;
  const targetY = frame.y + frame.height * .4;
  const startX = frame.x + 35;
  const startY = frame.y + 60;
  for (let swipe = 0; swipe < 6; swipe++) {
    const box = await pin.boundingBox();
    const dx = targetX - box.x - box.width / 2;
    const dy = targetY - box.y - box.height / 2;
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) break;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + Math.min(dx, frame.width - 70),
      startY + Math.min(dy, frame.height / 2), {steps: 10});
    // Release after the drag has settled so inertia does not change the sampled camera.
    await page.waitForTimeout(200);
    await page.mouse.up();
  }
  const dragged = await terrain.boundingBox();
  expect(dragged.width).toBe(zoomed.width);
  expect(dragged.x).toBeGreaterThan(zoomed.x + 100);
  const savaii = page.getByRole("button", {name: "Savaiʻi", exact: true});
  await expect(savaii).toHaveAttribute("aria-pressed", "true");
  await pin.click();
  await expect(page.locator("#card h2")).toHaveText("Saleaula Lava Field");
  await page.waitForTimeout(800);
  expect(await terrain.boundingBox()).toEqual(dragged);

  const openFrame = await page.locator("#atlas").boundingBox();
  const viewport = page.viewportSize();
  await page.setViewportSize({...viewport, height: viewport.height - 40});
  const resizedFrame = await page.locator("#atlas").boundingBox();
  const yShift = resizedFrame.y - openFrame.y + (resizedFrame.height - openFrame.height) / 2;
  await expect.poll(async () => Math.abs((await terrain.boundingBox()).y - dragged.y - yShift)).toBeLessThan(2);
  const resized = await terrain.boundingBox();
  expect(resized.width).toBe(dragged.width);
  expect(Math.abs(resized.x - dragged.x)).toBeLessThan(2);

  await page.getByRole("button", {name: "Handbook", exact: true}).click();
  await expect(terrain).toBeHidden();
  await page.getByRole("button", {name: "Map", exact: true}).click();
  await expect(terrain).toBeVisible();
  expect(await terrain.boundingBox()).toEqual(resized);
  await expect(savaii).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#card h2")).toHaveText("Saleaula Lava Field");
});

test("the header logo restarts onboarding even during a step transition", async ({page}) => {
  await page.goto("./");
  await startWelcome(page, false);
  await page.locator("#intro-next").click();
  const wordmark = await page.locator(".header-wordmark").boundingBox();
  await page.mouse.click(wordmark.x + wordmark.width / 2, wordmark.y + wordmark.height / 2);
  await expect(page.locator("#portrait-loader")).toBeVisible();
  await startWelcome(page, false);
  await expect(page.locator(".language-trigger")).toBeVisible();
  await page.locator("#replay-welcome").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#portrait-loader")).toBeVisible();
  await expect(page.locator("#app")).toHaveAttribute("data-intro","waiting");
});

test("fixed mobile shell fits short and wide viewports", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  const wordmark = page.locator(".mast img[src$='malaga-wordmark.svg']");
  await wordmark.evaluate(image => image.decode());
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const lettering = await wordmark.boundingBox();
    const portrait = await page.locator("#replay-welcome").boundingBox();
    const search = await page.locator("#search").boundingBox();
    expect(lettering.width).toBeGreaterThan(0);
    expect(lettering.x).toBeGreaterThanOrEqual(portrait.x + portrait.width - 1);
    expect(lettering.x + lettering.width).toBeLessThanOrEqual(search.x + 1);
    const metrics = await page.evaluate(() => ({
      scroll: document.documentElement.scrollHeight,
      nav: document.querySelector("#nav").getBoundingClientRect().bottom,
      width: document.querySelector("#app").clientWidth,
      atlas: document.querySelector("#atlas").clientHeight,
    }));
    expect(metrics.scroll).toBeLessThanOrEqual(height);
    expect(metrics.nav).toBeLessThanOrEqual(height + 1);
    expect(metrics.width).toBeLessThanOrEqual(480);
    expect(metrics.atlas).toBeGreaterThan(80);
  }
});
test("Double Gleam carries into the header and the flag waits for Get Started on launch and replay", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.addInitScript(() => {
    localStorage.setItem("malaga-lens", "9");
    localStorage.setItem("malaga-flag", "2");
  });
  await page.goto("./");
  const headerArt = page.locator(".mast [clip-path] > g");
  for (let play = 0; play < 2; play++) {
    if (play) await page.getByRole("button", { name: "Replay welcome animation" }).click();
    await expect(page.getByRole("button", {name: "Get Started"})).toBeHidden();
    await expect(page.locator("#lens-art .lens-drift path").first()).toHaveAttribute("d", "M45 -12h12L15 126H3ZM62 -12h3L23 126h-3Z");
    expect(await headerArt.innerHTML()).toBe(await page.locator("#lens-art").innerHTML());
    await page.clock.fastForward(3100);
    await expect(page.locator(".loader-flag")).toBeVisible();
    await expect(page.locator(".sou-radio")).toBeVisible();
    await expect(page.locator(".sou-radio")).toHaveCSS("animation-name", "none");
    await page.clock.fastForward(4000);
    await expect(page.getByRole("button", {name: "Get Started"})).toBeVisible();
    await expect(page.locator(".tour-body")).toHaveJSProperty("inert", true);
    await enterGuide(page);
    await expect(page.locator("#nav [aria-current]")).toBeFocused();
  }
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(headerArt.locator(".lens-drift")).toHaveCSS("animation-name", "lens-travel");
});

test("Tidal Ribbons reveals the flag after three seconds and fits the viewport", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:00:01Z"));
  await page.goto("./");
  const flag = page.locator(".loader-flag");
  const version = page.getByText("App Prototype v0.1", {exact: true});
  const lens = await page.locator("#lens-art").innerHTML();
  await page.clock.fastForward(2999);
  await expect(flag).toBeHidden();
  await expect(version).toBeHidden();
  await page.clock.fastForward(1);
  await expect(flag).toBeVisible();
  await expect(version).toBeVisible();
  const paintCoverage = () => flag.locator("canvas").evaluate(canvas => {
    const { width, height } = canvas;
    const { data } = canvas.getContext("2d").getImageData(0, 0, width, height);
    const portrait = document.querySelector(".loader-portrait").getBoundingClientRect();
    const box = canvas.getBoundingClientRect();
    let inside = 0, outside = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const screenX = box.left + (x + .5) * box.width / width;
        const screenY = box.top + (y + .5) * box.height / height;
        if (data[(y*width+x)*4+3] !== 0) continue;
        if (screenX < portrait.left || screenX > portrait.right || screenY < portrait.top || screenY > portrait.bottom) outside++;
        else inside++;
      }
    }
    return { inside, outside };
  });
  const firstDab = await paintCoverage();
  expect(firstDab.inside).toBeGreaterThan(0);
  expect(firstDab.outside).toBe(0);
  await page.clock.fastForward(550);
  expect((await paintCoverage()).outside).toBeGreaterThan(100);
  const radio = page.locator(".sou-radio");
  await expect(radio).toBeHidden();
  await page.clock.fastForward(2200);
  await expect(radio).toBeVisible();
  await expect(radio).toHaveCSS("animation-name", "radio-fade-in");
  const startButton = page.locator("#intro-next");
  expect(await startButton.isHidden()).toBe(true);
  await radio.evaluate(el => el.getAnimations()[0].finish());
  await expect(startButton).toBeVisible();
  await expect(startButton).toHaveCSS("animation-name", "radio-fade-in");
  expect(await page.locator("#lens-art").innerHTML()).toBe(lens);
  for (const [width, height] of [[320,568], [844,390], [1440,900], [1600,1200]]) {
    await page.setViewportSize({ width, height });
    const frame = await page.locator("#app").boundingBox();
    expect(await page.locator("#portrait-loader").boundingBox()).toEqual(frame);
    const portrait = await page.locator(".loader-portrait").boundingBox();
    expect(portrait.width).toBeCloseTo(Math.min(frame.width * .34, frame.height * .43), 1);
    const box = await flag.boundingBox();
    const caption = await version.boundingBox();
    expect(caption.y).toBeGreaterThan(box.y + box.height);
    expect(caption.x + caption.width / 2).toBeCloseTo(box.x + box.width / 2, 0);
    expect(box.width / box.height).toBeCloseTo(2);
    expect(box.width).toBeLessThanOrEqual(frame.width + 1);
    expect(box.height).toBeLessThanOrEqual(frame.height + 1);
  }

});

test("activity filters change pins and the place card; guide topics retain their notes", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  await page.getByRole("button", { name: "Map", exact: true }).waitFor();
  const filter = page.getByRole("button", { name: "Filter places" });
  await filter.click();
  await page.getByRole("button", { name: "Food & markets", exact: true }).click();
  await expect.poll(() => mappedPlaces(page)).toBe(3);
  await page.getByRole("button", { name: "Savaiʻi", exact: true }).click();
  await page.locator('.placepin[title="Salelologa Market"]').click();
  await expect(page.locator("#card h2")).toHaveText("Salelologa Market");
  await page.getByRole("button", { name: "Show location · demo in Apia" }).click();
  await expect(page.locator(".leaflet-popup-content")).toHaveText("You are here");
  await filter.click();
  await page.getByRole("button", { name: "All guide places" }).click();
  await expect.poll(() => mappedPlaces(page)).toBe(14);
  await page.getByRole("button", { name: "Handbook", exact: true }).click();
  await expect(page.locator(".history-event").first()).toContainText("800 BCE");
  await page.getByRole("button", { name: "Customs", exact: true }).click();
  await page.locator(".handbook-note summary").filter({hasText: "The evening sā"}).click();
  const expanded = page.locator("#page .handbook-note[open] p");
  await expect(expanded).toContainText("evening prayer");
  await page.keyboard.press("Space");
  await expect(expanded).toHaveCount(0);
  await page.getByRole("button", { name: "Essentials", exact: true }).click();
  const emergency = page.locator("summary").filter({hasText: "Emergency contacts"});
  await emergency.focus();
  await emergency.press("Enter");
  await expect(expanded).toContainText("911");
  await page.getByRole("button", { name: "Food", exact: true }).click();
  await page.locator(".handbook-note summary").filter({hasText: "What goes into an umu"}).click();
  await expect(expanded).toContainText("palusami");
  await expect(page.locator("dialog")).toBeHidden();
});

test("red tabs follow the selected island even with an older saved style", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("malaga-island-toggle-style", "Classic"));
  await page.addInitScript(() => localStorage.setItem("malaga-map-appearance", "kingdom"));
  await page.goto("./");
  await enterGuide(page);
  await expect(page.locator(".leaflet-image-layer")).toHaveAttribute("src", /map-kingdom-hexes-dry\.svg$/);
  await expect(page.locator("#ocean-picker")).toBeHidden();
  await expect(page.getByRole("group", {name: "Island toggle style"})).toHaveCount(0);
  const toggle = page.getByRole("group", {name: "Choose island"});
  const upolu = toggle.getByRole("button", {name: "Upolu"});
  const savaii = toggle.getByRole("button", {name: "Savaiʻi"});
  const red = "rgb(186, 16, 37)";
  await expect(upolu).toHaveCSS("background-color", red);
  await savaii.click();
  await expect(savaii).toHaveAttribute("aria-pressed", "true");
  await expect(savaii).toHaveCSS("background-color", red);
  await expect(upolu).not.toHaveCSS("background-color", red);
  await upolu.click();
  await expect(upolu).toHaveCSS("background-color", red);
});

test("a numbered group opens into centered, separately selectable place pins", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  await page.getByRole("button", {name: "Filter places"}).click();
  await page.getByRole("button", {name: "Food & markets", exact: true}).click();
  const pair = page.locator('.map-cluster[data-count="2"]');
  await expect(pair).toHaveText("2");
  const terrain = page.locator(".leaflet-image-layer");
  const overviewWidth = await terrain.evaluate(image => image.offsetWidth);
  await page.emulateMedia({reducedMotion: "no-preference"});
  await pair.click();
  await expect.poll(() => terrain.evaluate(image => image.offsetWidth)).toBeGreaterThan(overviewWidth);
  const market = page.locator('.placepin[title="Fugalei Produce Market"]');
  const village = page.locator('.placepin[title="Apia Cultural Village"]');
  await expect(market).toBeVisible();
  await expect(village).toBeVisible();
  await market.click();
  await expect(page.locator("#card h2")).toHaveText("Fugalei Produce Market");
  const face = await market.locator(".pin-face").boundingBox();
  const art = await market.locator("svg").boundingBox();
  expect(art.x + art.width / 2).toBeCloseTo(face.x + face.width / 2, 0);
  expect(art.y + art.height / 2).toBeCloseTo(face.y + face.height / 2, 0);
  await expect.poll(() => page.locator("#card").evaluate(el => el.getAnimations().length)).toBe(0);
  await village.click();
  expect(await page.locator("#card").evaluate(el => el.getAnimations().length)).toBe(0);
  await expect(page.locator("#card h2")).toHaveText("Apia Cultural Village");
  await wheelZoom(page, 90);
  await expect(pair).toBeVisible();
  await expect.poll(() => mappedPlaces(page)).toBe(3);
  await expect(page.locator("#card")).toBeVisible();
  await page.getByRole("button", {name:"Next water style"}).click();
  await expect(page.locator("#card")).toBeVisible();
  await page.locator("#map").click({position: {x: 20, y: 78}});
  await expect(page.locator("#card")).toBeHidden();
  await expect(page.locator("#map .chosen")).toHaveCount(0);
});

test("rightmost menu lists trip tools and opens travel agents", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  const navButtons = page.locator("#nav button");
  const labels = ["Map", "Handbook", "Saved", "Menu"];
  for (const [index, name] of labels.entries())
    await expect(navButtons.nth(index)).toHaveAccessibleName(name);
  await expect(page.locator("#nav button > span")).toHaveCount(0);
  expect((await navButtons.last().boundingBox()).height).toBe(44);
  await menu.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".menu-pages button")).toHaveCount(12);
  const icons = dialog.locator(".menu-pages button .guide-icon");
  expect(new Set(await icons.evaluateAll(items => items.map(svg => svg.innerHTML))).size).toBe(12);
  await expect(dialog.locator(".menu-pages [data-membership]")).toHaveCount(6);
  await expect(dialog.locator(".menu-pages button:nth-child(n+7) small")).toHaveText(Array(6).fill("Membership Required"));
  await expect(dialog.locator(".menu-pages small").first()).toHaveCSS("color", "rgb(206, 17, 38)");
  await dialog.getByRole("button", { name: "Travel & Accommodation" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator(".travel-agents a")).toHaveCount(2);
  await page.getByLabel("Travel agent").selectOption("Our Pacific");
  await expect(page.locator(".travel-agents a")).toHaveCount(1);
  await expect(page.locator(".travel-agents a")).toHaveAttribute("href", /ourpacific\.co\.nz\/hot-deals\/samoa/);
  await menu.click();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.click();
  await expect(dialog.locator('[data-tab="Handbook"]')).toHaveCount(0);
  for (const name of ["Flight Status", "Ferry Times", "Tide Times", "Island Weather", "Events Calendar", "Travel Journal"]) {
    await dialog.getByRole("button", { name: name + " Membership Required" }).click();
    await expect(page.locator("#membership-preview")).toBeVisible();
    await page.getByRole("button", {name:"Close", exact:true}).click();
    if (name !== "Travel Journal") await menu.click();
  }
});

test("free trip tools work offline and keep personal entries after a reload", async ({ page, context }) => {
  await page.goto("./");
  await enterGuide(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  const open = async name => {
    await page.getByRole("button", {name:"Menu", exact:true}).click();
    await page.locator("#menu-sheet").getByRole("button", {name, exact:true}).click();
  };
  const content = page.locator("#page");
  await findPlace(page, "Lalomanu");
  await page.locator("[data-save]").click();
  await open("Trip Planner");
  await content.getByRole("button", {name:"Add stop"}).click();
  await expect(content.locator(".trip-records article")).toHaveCount(1);
  await open("Trip Budget");
  await content.getByLabel("Expense", {exact:true}).fill("Taxi");
  await content.getByLabel("Planned (SAT)").fill("68.50");
  await content.getByLabel("Spent (SAT)").fill("65");
  await content.getByRole("button", {name:"Add expense"}).click();
  await expect(content.locator(".budget-totals")).toContainText("SAT 68.50");
  await open("Packing List");
  await content.getByLabel("Packing item").fill("Snorkel");
  await content.getByRole("button", {name:"Add item"}).click();
  await content.getByRole("checkbox", {name:"Snorkel"}).check();
  await expect(content).toContainText("1 of 7 packed");
  await page.reload();
  await enterGuide(page);
  await open("Packing List");
  await expect(content.getByRole("checkbox", {name:"Snorkel"})).toBeChecked();
  await open("Car Hire");
  await expect(content.getByRole("link", {name:"Email reservations"})).toBeVisible();
  await open("Getting Around");
  await expect(content.getByRole("heading", {name:"Village buses"})).toBeVisible();
  await open("Travel & Accommodation");
  await expect(content.getByRole("link", {name:"Booking enquiries"})).toHaveCount(2);
  for (const island of ["Upolu", "Savaiʻi"]) {
    await content.getByRole("button", {name:`Browse ${island} stays`}).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator(".stay-detail")).toHaveCount(stays.filter(stay => stay.island === island).length);
    await dialog.getByRole("button", {name:"Close", exact:true}).click();
  }
});

test("visitor services have distinct icons and selectable map results", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  const filter = page.getByRole("button", { name: "Filter places" });
  await filter.click();
  const services = page.locator(".filter-options").last().locator("button");
  const names = await services.allTextContents();
  expect(names).toHaveLength(14);
  expect(new Set(await services.locator("svg").evaluateAll(nodes => nodes.map(n => n.innerHTML))).size).toBe(14);
  for (const name of names) {
    await page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
    if (name !== "Tours & activities") {
      await expect(page.locator("#card h2")).toHaveText(name);
      await expect.poll(() => mappedPlaces(page)).toBe(name === "Accommodation" ? stays.filter(stay => stay.xy).length : servicePoints.filter(point => point[1] === name).length);
      if (name === "Accommodation") {
        await page.getByRole("button", { name: /Browse .* stays/ }).click();
        const property = page.locator(".stay-detail").filter({ hasText: "Taufua Beach Fales" });
        await expect(property).toContainText("Avg. WST 261 / night · per couple");
        await expect(property.getByText("View published rates")).toHaveAttribute("href", "https://taufuabeachfales.com/accommodation");
        await page.getByRole("button", { name: "Close", exact: true }).click();
        await page.locator('#islands [data-island="Savaiʻi"]').click();
        await page.getByRole("button", { name: /Browse .* stays/ }).click();
        await page.getByRole("searchbox", { name: "Search stays by name" }).fill("lauiula");
        await expect(page.locator(".stay-list article")).toHaveCount(1);
        await expect(page.locator(".stay-list article")).toContainText("Avg. WST 78 / night · per adult");
        await page.getByRole("button", { name: "Close", exact: true }).click();
        await page.locator('#islands [data-island="Upolu"]').click();
      }
      if (name === "Internet access") {
        await page.locator(".service-pin").click();
        await expect(page.locator(".leaflet-popup")).toContainText("LTS Internet Cafe");
      }
    } else await expect.poll(() => mappedPlaces(page)).toBe(6);
    await filter.click();
  }
  await page.getByRole("button", { name: "All guide places" }).click();
  await expect(page.locator(".service-pin")).toHaveCount(0);
});
test.describe("Handbook tools", () => {
  test("History uses edge-to-edge cotton rag and AAA text contrast", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("malaga-history-style", "constellation"));
    await page.goto("./");
    await enterGuide(page);
    await page.getByRole("button", { name: "Handbook", exact: true }).click();
    const surface = page.locator("#page");
    await expect(page.locator(".history-picker, .history-node")).toHaveCount(0);
    await expect(surface.locator(".history-event").first()).toContainText("Around 800 BCE");
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 740 });
      const frame = await page.locator("#app").boundingBox();
      const paper = await surface.boundingBox();
      expect([paper.x, paper.width]).toEqual([frame.x, frame.width]);
      expect(await surface.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    }
    const minContrast = await surface.evaluate(async el => {
      const linear = Array.from({length: 256}, (_, channel) => {
        const c = channel / 255;
        return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
      });
      const luminance = (r, g, b) => .2126 * linear[r] + .7152 * linear[g] + .0722 * linear[b];
      const cssLuminance = rgb => luminance(...rgb.match(/[\d.]+/g).map(Number));
      const image = new Image();
      image.src = getComputedStyle(el).backgroundImage.match(/url\("([^"]+)"\)/)[1];
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let darkest = 1;
      for (let i = 0; i < pixels.length; i += 4)
        darkest = Math.min(darkest, luminance(pixels[i], pixels[i+1], pixels[i+2]));
      const colors = [...el.querySelectorAll("button, .history-date, h2, p, figcaption, a")];
      return Math.min(...colors.map(node => {
        const style = getComputedStyle(node);
        const ink = cssLuminance(style.color);
        const bg = style.backgroundColor === "rgba(0, 0, 0, 0)" ? darkest : cssLuminance(style.backgroundColor);
        return (Math.max(ink, bg) + .05) / (Math.min(ink, bg) + .05);
      }));
    });
    expect(minContrast).toBeGreaterThanOrEqual(7);
    // Sample the clear margin above the tabs from the painted page.
    const paper = await surface.boundingBox();
    const firstTab = await surface.locator(".guide-sections button").first().boundingBox();
    const sample = await page.screenshot({ clip: {
      x: Math.round(paper.x + paper.width / 4),
      y: Math.round((paper.y + firstTab.y) / 2 - 3),
      width: Math.floor(paper.width / 2), height: 6,
    } });
    const grainRange = await page.evaluate(async png => {
      const image = new Image();
      image.src = "data:image/png;base64," + png;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, image.width, image.height).data;
      const tones = [];
      for (let i = 0; i < pixels.length; i += 4) tones.push(pixels[i + 1]);
      tones.sort((a, b) => a - b);
      return tones[Math.floor(tones.length * .9)] - tones[Math.floor(tones.length * .1)];
    }, sample.toString("base64"));
    expect(grainRange, "visible cotton grain across the page margin").toBeGreaterThan(5);
    const weaving = surface.locator(".history-event").filter({hasText: "The fine mat and the families it joins"});
    await weaving.scrollIntoViewIfNeeded();
    await expect.poll(() => weaving.locator("img").evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    await page.getByRole("button", {name: "Customs", exact: true}).click();
    await expect(surface).toHaveCSS("background-image", "none");
  });
  test.use({ serviceWorkers: "block" });

  test("currency is fetched on demand once, works offline, and phrases search in both languages", async ({ page, context }) => {
    let calls = 0;
    await context.route("https://api.frankfurter.dev/v2/rates?**", route => route.fulfill({json: [
      {date: "2026-12-01", base: "NZD", quote: "WST", rate: 1.48},
      {date: "2026-12-02", base: "NZD", quote: "WST", rate: 1.50},
    ]}));
    await context.route("https://open.er-api.com/v6/latest/NZD", route => {
      calls++;
      return route.fulfill({ json: { result:"success", base_code:"NZD", time_last_update_unix:Math.floor(Date.now()/1000),
        rates:{NZD:1,WST:1.5,AUD:0.9,USD:0.6,GBP:0.5,EUR:0.55} } });
    });
    await page.goto("./");
  await enterGuide(page);
    await page.getByRole("button", { name:"Handbook", exact:true }).click();
    expect(calls).toBe(0);
    await page.getByRole("button", { name:"Currency", exact:true }).click();
    await expect(page.getByLabel("From", {exact:true})).toHaveValue("NZD");
    await expect(page.getByLabel("To", {exact:true})).toHaveValue("WST");
    await page.getByLabel("Amount").fill("10");
    await expect(page.locator("#fx-value")).toHaveText(/WST\s*15\.00/);
    await expect(page.locator(".fx-chart svg")).toHaveAccessibleName(/NZD to WST/);
    await page.getByRole("button", {name: "Swap currencies"}).click();
    await expect(page.locator("#fx-value")).toHaveText(/NZD\s*6\.67/);
    await expect(page.locator(".fx-chart svg")).toHaveAccessibleName(/WST to NZD/);
    await page.getByRole("button", {name: "Swap currencies"}).click();
    await page.getByLabel("To",{exact:true}).selectOption("USD");
    await expect(page.locator("#fx-value")).toHaveText(/USD\s*6\.00/);
    await page.getByRole("button", { name:"Language", exact:true }).click();
    await page.getByLabel("Find a phrase").fill("water");
    await expect(page.getByText("A cup of water, please.",{exact:true})).toBeVisible();
    await page.getByLabel("Find a phrase").fill("faafetai");
    await expect(page.getByText("Thank you",{exact:true})).toBeVisible();
    await context.setOffline(true);
    await page.getByRole("button", { name:"Currency", exact:true }).click();
    await expect(page.locator("#fx-status")).toContainText("Cached rate");
    await expect(page.locator(".fx-chart svg")).toHaveAccessibleName(/NZD to WST/);
    await expect(page.locator("#fx-value")).toHaveText(/WST\s*1\.50/);
    expect(calls).toBe(1);
  });

  test("a rate limit leaves the guide usable and suppresses retries", async ({page,context}) => {
    let calls=0;
    await context.route("https://open.er-api.com/v6/latest/NZD", route => {
      calls++; return route.fulfill({status:429,body:""});
    });
    await page.goto("./");
  await enterGuide(page);
    await page.getByRole("button",{name:"Handbook",exact:true}).click();
    for (let i=0;i<2;i++) {
      await page.getByRole("button",{name:"Currency",exact:true}).click();
      await expect(page.locator("#fx-status")).toContainText("No exchange rate available");
      await page.getByRole("button",{name:"Food",exact:true}).click();
    }
    expect(calls).toBe(1);
  });
});

test("language selection follows the flag and persists across reloads", async ({page}) => {
  await page.emulateMedia({reducedMotion: "reduce"});
  await page.goto("./");
  await startWelcome(page, false);
  const language = page.locator("#preferred-language");
  await expect(language).toHaveValue("en");
  await expect(language.locator("option")).toHaveCount(10);
  await expect(page.locator(".language-flag")).toHaveAttribute("src", /nz\.svg$/);
  await chooseLanguage(page,"sm");
  await page.getByRole("button", {name: "Sosoo"}).click();
  await expect(page.locator("#tour-navigation")).toBeVisible();
  await page.getByRole("button", {name: "Toe foʻi"}).click();
  await expect(language).toHaveValue("sm");
  await page.reload();
  await startWelcome(page, false);
  await expect(language).toHaveValue("sm");
  await expect(page.locator(".language-flag")).toHaveAttribute("src", /ws\.svg$/);
});

test("language flag sizes cycle independently of the selected language", async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("./");
  await startWelcome(page, false);
  const section = page.locator("#tour-language");
  const select = section.locator(".language-trigger");
  const nextStyle = section.getByRole("button",{name:"Next flag size"});
  const seen = new Set();
  for (let i = 0; i < 5; i++) {
    seen.add(await section.locator("output").innerText());
    const pill = await select.boundingBox();
    const flag = await section.locator(".language-flag").boundingBox();
    const arrow = await section.locator(".language-chevron").boundingBox();
    expect(flag.width).toBe(flag.height);
    expect(flag.width).toBe([36,40,44,28,32][i]);
    expect(flag.x - pill.x).toBeCloseTo(pill.x + pill.width - arrow.x - arrow.width);
    await expect(select).toBeInViewport();
    await nextStyle.click();
  }
  expect(seen.size).toBe(5);
  await expect(section.locator("output")).toHaveText("3/5 · 36px");
  await section.getByRole("button",{name:"Previous flag size"}).press("Enter");
  await expect(section.locator("output")).toHaveText("2/5 · 32px");
  await expect(select).toHaveText("English");
  await select.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(select).toHaveText("Gagana Samoa");
  await page.reload();
  await startWelcome(page,false);
  await expect(section.locator("output")).toHaveText("2/5 · 32px");
  await expect(select).toHaveText("Gagana Samoa");
});

test("the open language pill fits all ten choices on portrait phones", async ({page}) => {
  await page.addInitScript(() => localStorage.setItem("malaga-language-flag-size","44px"));
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("./");
  await startWelcome(page,false);
  const trigger = page.locator(".language-trigger");
  await expect(trigger).toHaveCSS("background-color","rgb(255, 255, 255)");
  await trigger.click();
  const popup = page.locator(".language-popup");
  await expect(page.locator(".language-flag")).toHaveCSS("height","44px");
  await expect(popup.locator("img").first()).toHaveCSS("height","44px");
  for (const [width,height] of [[320,568],[375,667],[360,740],[390,844],[430,932]]) {
    await page.setViewportSize({width,height});
    await expect.poll(() => popup.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.bottom <= innerHeight && rect.right <= innerWidth &&
        el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1 &&
        [...el.querySelectorAll("button")].every(row => row.scrollWidth <= row.clientWidth + 1);
    })).toBe(true);
    await expect(popup.getByRole("button").last()).toBeInViewport();
  }
});

test("language rows preview fifty mouse hovers independently of selection", async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("./");
  await startWelcome(page,false);
  const styles = page.getByLabel("Language row hover style");
  const values = await styles.locator("option").evaluateAll(options => options.map(o => o.value));
  expect(new Set(values).size).toBe(50);
  const popup = page.locator(".language-popup");
  for (const value of values) {
    await styles.selectOption(value);
    await page.locator(".language-trigger").click();
    const row = popup.getByRole("button",{name:"Gagana Samoa"});
    await row.hover();
    await expect(row).toHaveClass(/mouse-over/);
    await expect(row).toHaveAttribute("aria-pressed","false");
    expect(await row.evaluate(el => getComputedStyle(el).color)).not.toBe("rgb(41, 40, 38)");
    await page.keyboard.press("Escape");
  }
  await page.reload();
  await startWelcome(page,false);
  await expect(styles).toHaveValue(values.at(-1));
  await expect(page.locator("#preferred-language")).toHaveValue("en");
});

test("circle flags load offline and the language list opens immediately", async ({page,context}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("./");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await startWelcome(page,false);
  await context.setOffline(true);
  await page.emulateMedia({reducedMotion:"no-preference"});
  const section = page.locator("#tour-language");
  await section.locator(".language-trigger").click();
  const popup = section.locator(".language-popup");
  await expect(popup).toHaveCSS("animation-name","none");
  const urls = await popup.locator("img").evaluateAll(async images => {
    await Promise.all(images.map(img => img.decode()));
    return images.map(img => img.src);
  });
  expect(new Set(urls).size).toBe(9);
  expect(await section.locator(".language-flag").evaluate(img => img.src)).toBe(urls[0]);
  expect(urls.every(url => url.includes("/circle-flags/"))).toBe(true);
});

test("six-step onboarding docks the icons and opens the demo location in the guide", async ({ page }) => {
  test.setTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("malaga-wordmark-style", "1"));
  await page.goto("./");
  await startWelcome(page, false);
  await expect(page.locator(".word-fragment")).toHaveCount(12);
  await page.locator("#intro-next").click();
  const rows = page.locator(".tour-rows li");
  for (let i = 0; i < 4; i++) {
    const phase = () => expect.poll(() => rows.nth(i).getAttribute("data-reveal"), {intervals:[40]});
    await phase().toBe("icon");
    if (i === 2) {
      const bloom = rows.nth(i).locator(".saved-bloom");
      expect(await bloom.evaluate(el => el.getAnimations({subtree:true}).map(a => a.effect.getTiming().delay).sort((a,b) => a-b)))
        .toEqual([0, 80, 160, 240, 320, 400]);
    }
    await expect(rows.nth(i).locator("div")).toHaveCSS("opacity", "0");
    if (i < 3) await expect(rows.nth(i + 1)).toHaveAttribute("data-reveal", "pending");
    await phase().toBe("heading");
    await phase().toBe("description");
    if (i < 3) await phase().toBe("divider");
    await phase().toBe("ready");
  }
  const next = page.locator("#intro-next");
  await next.waitFor();
  await expect(rows.last().locator(".tour-divider")).toHaveCount(0);
  await expect(page.getByRole("combobox", {name: "Text animation"})).toHaveCount(0);
  await expect(page.locator("#map .leaflet-pane")).toHaveCount(0);
  await expect(page.locator("#card")).toBeHidden();
  await expect(rows).toHaveCount(4);
  const first = await rows.first().boundingBox();
  const second = await rows.nth(1).boundingBox();
  expect(second.y).toBeGreaterThanOrEqual(first.y + first.height - 1);
  await expect(page.getByRole("progressbar")).toHaveJSProperty("value", 3);
  await expect(next).toHaveAccessibleName("Next");
  await expect(next).toHaveCSS("font-family", await page.locator("#nav button").first().evaluate(button => getComputedStyle(button).fontFamily));
  await next.click();
  await expect(page.getByRole("heading", {name:"You are here"})).toHaveCount(0);
  await expect(page.locator('#nav [data-tab="Saved"] img')).toHaveAttribute("src", /frangipani\.svg$/);
  await expect(page.locator("#tour-dot")).toBeHidden();
  await next.click();
  await expect(page.getByRole("progressbar")).toHaveJSProperty("value", 4);
  const locate = page.getByRole("button", {name:"Use my location"});
  await expect(locate).toBeFocused();
  await expect(locate).toHaveCSS("border-top-color", "rgb(206, 17, 38)");
  await expect(page.getByLabel("Reminder style")).toHaveCount(0);
  expect(await locate.evaluate(el => el.getAnimations().some(a =>
    a.effect.getKeyframes().some(frame => frame.backgroundColor === "rgb(249, 220, 224)")))).toBe(true);
  await expect(page.getByLabel("Progress bar style")).toHaveCount(0);
  await expect(next).toHaveAccessibleName("Next");
  await expect(page.locator(".tour-dots i[data-current='true']")).toBeVisible();
  await locate.click();
  await expect(page.locator("#tour-pin-label")).toHaveText("Apia");
  const camera = page.locator(".tour-map-camera");
  await expect.poll(() => camera.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a)).toBe(2);
  await next.click();
  await expect(page.locator("#tour-places")).toBeVisible();
  await expect(page.locator("#tour-location")).toBeHidden();
  await expect(page.locator("#map")).toBeHidden();
  await next.click();
  await expect(page.getByRole("progressbar")).toHaveJSProperty("value", 6);
  await expect(page.locator(".offer-price")).toContainText("$4.95");
  await expect(next).toHaveAccessibleName("Finished");
  await next.click();
  await expect(page.locator("#nav")).not.toHaveAttribute("inert", "");
  await expect(page.locator("#card")).toBeHidden();
  await page.getByRole("button", {name:"Show location · demo in Apia"}).click();
  await expect(page.locator(".leaflet-popup-content")).toHaveText("You are here");
  const docked = await page.locator("#nav").boundingBox();
  expect(docked.y + docked.height).toBeCloseTo(page.viewportSize().height, 0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await startWelcome(page);
  await expect(next).toBeVisible();
  await expect(page.locator(".header-wordmark")).toBeVisible();
});

test("onboarding pages slide in opposite directions on Next and Back", async ({page}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await startWelcome(page);
  const next = page.locator("#intro-next");
  await next.click();
  await page.locator("#tour-locate").click();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const [control, target, start] of [
    [next, "#tour-places", "translateX(100%)"],
    [page.locator("#tour-back"), "#tour-location", "translateX(-100%)"],
  ]) {
    const frames = await control.evaluate((button, selector) => {
      button.click();
      return document.querySelector(selector).parentElement.getAnimations()[0]
        .effect.getKeyframes().map(frame => frame.transform);
    }, target);
    expect(frames).toEqual([start, "translateX(0%)"]);
    await expect(next).toBeEnabled();
    await expect(page.locator(".tour-step:visible")).toHaveCount(1);
    await expect(page.locator(target)).toBeVisible();
  }
});

for (const [width, height] of [[390, 844], [568, 320]]) {
  test(`Get Started splits horizontally on the same baseline at ${width}×${height}`, async ({page}) => {
    await page.setViewportSize({width, height});
    await page.goto("./");
    const start = page.getByRole("button", {name: "Get Started"});
    await start.waitFor();
    await start.evaluate(button => {
      const controls = [button, document.querySelector("#tour-back"), document.querySelector(".tour-dots")];
      const sample = () => controls.map(el => {
        const box = el.getBoundingClientRect();
        return {x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width};
      });
      window.railFrames = [sample()];
      function record() {
        window.railFrames.push(sample());
        if (button.disabled)
          requestAnimationFrame(record);
      }
      button.addEventListener("click", () => requestAnimationFrame(record), {once: true});
    });
    await start.click();
    await expect(page.locator(".loader-version")).toBeHidden();
    await expect(page.getByRole("button", {name: "Next", exact: true})).toBeEnabled();
    const frames = await page.evaluate(() => window.railFrames);
    const initial = frames[0][0], last = frames.at(-1);
    expect(frames.some(([next]) => next.width < initial.width - 2 && next.width > last[0].width + 2)).toBe(true);
    expect(last[0].x).toBeGreaterThan(initial.x + 30);
    expect(last[1].x).toBeLessThan(initial.x - 30);
    for (const frame of frames) {
      for (const control of frame) expect(Math.abs(control.y - initial.y)).toBeLessThan(1);
    }
  });
}

test("onboarding footer stays anchored as the controls and step dots change", async ({page}) => {
  await page.emulateMedia({reducedMotion: "reduce"});
  await page.goto("./");
  await startWelcome(page, false);
  const next = page.locator("#intro-next");
  const back = page.locator("#tour-back");
  const controls = page.locator(".tour-controls");
  const dots = page.locator(".tour-dots i");
  const active = page.locator(".tour-dots i[data-current='true']");
  const progress = page.getByRole("progressbar");
  async function checkStep(step, initial) {
    await expect(page.locator("#tour-count")).toHaveText(`Step ${step + 1} of 6`);
    await expect(progress).toHaveJSProperty("value", step + 1);
    await expect(next).toHaveAccessibleName(step === 5 ? "Finished" : "Next");
    expect(await controls.boundingBox()).toEqual(initial);
    await expect(back).toBeVisible();
    await expect(active).toHaveCount(1);
    await expect(active).toBeVisible();
    const [left, right] = await Promise.all([back.boundingBox(), next.boundingBox()]);
    expect(left.x + left.width).toBeLessThanOrEqual(right.x);
    expect(Math.abs(left.y + left.height / 2 - right.y - right.height / 2)).toBeLessThan(1);
    return dots.evaluateAll(items => items.findIndex(item => item.dataset.current === "true"));
  }
  for (const [width, height] of [[480, 990], [320, 568], [844, 390], [568, 320]]) {
    await page.setViewportSize({width, height});
    await expect(next).toBeVisible();
    const initial = await controls.boundingBox();
    const activeIndices = [];
    expect(await checkStep(1, initial)).toBe(1);
    for (let step = 2; step <= 5; step++) {
      await next.click();
      activeIndices.push(await checkStep(step, initial));
      if (step === 3) await page.locator("#tour-locate").click();
    }
    expect(activeIndices).toEqual([2, 3, 4, 5]);
    for (let step = 4; step >= 1; step--) {
      await back.click();
      const index = await checkStep(step, initial);
      if (step > 1) expect(index).toBe(activeIndices[step - 2]);
    }
  }
  await back.click();
  await expect(page.locator(".loader-flag")).toBeVisible();
  await startWelcome(page, false);
  await expect(next).toHaveAccessibleName("Next");
});

test("the guide overview fits mobile screens and uses the app emerald", async ({page}) => {
  await page.addInitScript(() => localStorage.setItem("malaga-tour-green", "Lime"));
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("./");
  await startWelcome(page);
  const next = page.locator("#intro-next");
  await expect(next).toBeEnabled({timeout:20000});
  await expect(next).toBeVisible();
  await expect(page.locator("#tour-navigation > h2, #tour-colours")).toHaveCount(0);
  await expect(page.locator("#tour-navigation")).toBeFocused();
  await expect(page.locator("#tour-navigation")).toHaveCSS("outline-style", "none");
  const emerald = "rgb(0, 131, 77)";
  await expect(next).toHaveCSS("background-color", emerald);
  for (const [width,height] of [[320,568],[375,667],[390,844],[844,390],[568,320]]) {
    await page.setViewportSize({width,height});
    const body = page.locator(".tour-pane:visible");
    expect(await body.evaluate(el => el.scrollHeight - el.clientHeight), width + "px").toBeLessThanOrEqual(1);
    await expect(page.locator(".tour-rows li").last()).toBeInViewport();
    await expect(next).toBeInViewport();
  }
  await expect(page.getByRole("button", {name: "Skip tour"})).toHaveCount(0);
  await enterGuide(page);
  await findPlace(page, "Lalomanu");
  await expect(page.locator("[data-detail=story]")).toHaveCSS("background-color", emerald);
});

test("the membership comparison fits short screens and finishes the tour", async ({ page, context }) => {
  await page.setViewportSize({width: 844, height: 390});
  await page.emulateMedia({reducedMotion: "reduce"});
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({latitude: -36.85, longitude: 174.76});
  await page.goto("./");
  await startWelcome(page);
  const next = page.locator("#intro-next");
  await next.click();
  const locate = page.getByRole("button", {name:"Use my location"});
  await locate.scrollIntoViewIfNeeded();
  const beforeLocation = await locate.boundingBox();
  await locate.click();
  await expect(page.locator("#tour-position")).toContainText("Demo location shown in Apia");
  expect(await locate.boundingBox()).toEqual(beforeLocation);
  await expect(page.locator("#tour-pin-label")).toHaveText("Apia");
  await next.click();
  await next.click();
  const back = page.getByRole("button", {name:"Back", exact:true});
  await expect(next).toHaveAccessibleName("Finished");
  for (const [width, height] of [[568, 320], [844, 390], [320, 568], [390, 844]]) {
    await page.setViewportSize({width, height});
    const body = page.locator(".tour-pane:visible");
    const spacing = await next.evaluate(button => {
      const bounds = button.getBoundingClientRect();
      const label = button.querySelector(".tour-next-label span").getBoundingClientRect();
      const arrow = button.querySelector(".tour-next-label svg").getBoundingClientRect();
      return [label.left - bounds.left, bounds.right - arrow.right, bounds.left - document.querySelector(".tour-dots").getBoundingClientRect().right];
    });
    expect(Math.min(...spacing.slice(0, 2))).toBeGreaterThanOrEqual(15);
    expect(spacing[2]).toBeGreaterThan(0);
    const select = page.getByRole("combobox", {name:"Choose membership design"});
    await expect(select.locator("option")).toHaveCount(10);
    for (let i = 0; i < 10; i++) {
      await select.selectOption({index:i});
      expect(await body.evaluate(el => el.scrollHeight - el.clientHeight), `design ${i + 1} at ${width}×${height}`).toBeLessThanOrEqual(1);
      await expect(body.getByText("Travel journal", {exact:true})).toBeInViewport();
      await expect(body.getByRole("button", {name:"Upgrade", exact:true})).toBeInViewport();
    }
    await expect(page.getByRole("heading", {name:"Membership", exact:true})).toBeInViewport();
  }
  await page.getByRole("button", {name:"Next membership design"}).click();
  await expect(page.locator("#tour-membership")).toHaveAttribute("data-plan", "club");
  await page.getByRole("button", {name:"Upgrade", exact:true}).click();
  await expect(page.getByRole("dialog")).toContainText("Subscriptions aren’t open yet");
  await page.getByRole("button", {name:"Back to plans"}).click();
  await expect(page.getByRole("button", {name:"Upgrade", exact:true})).toBeFocused();
  for (const value of [5, 4, 3]) {
    await back.click();
    await expect(page.getByRole("progressbar")).toHaveJSProperty("value", value);
  }
  await expect(back).toBeVisible();
  await expect(page.locator(".tour-art > *")).toHaveCount(4);
  await next.click();
  await expect(page.locator("#tour-position")).toContainText("Demo location shown in Apia");
  await next.click();
  await next.click();
  await page.getByRole("button", {name: "Finished"}).click();
  await expect(page.locator("#tour")).toBeHidden();
  await expect(page.locator("#card")).toBeHidden();
  await expect(page.getByRole("button", {name:"Show location · demo in Apia"})).toBeVisible();
});

test("onboarding tones match their previews and choosing a language plays one tick", async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(() => {
    window.pitches = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.pitches.push(this.frequency.value);
      return start.apply(this,args);
    };
    const startSample = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (args.length === 3) {
        window.pitches.push([this.playbackRate.value, this.buffer.duration, args[1], args[2]]);
      }
      return startSample.apply(this,args);
    };
  });
  await page.goto("./");
  async function pitches(button) {
    await page.evaluate(() => { window.pitches = []; });
    await button.click();
    await expect.poll(() => page.evaluate(() => window.pitches.length)).toBeGreaterThan(0);
    return page.evaluate(() => window.pitches.slice());
  }
  const next = page.locator("#intro-next");
  const welcome = await pitches(next);
  const panel = page.locator("#tour-language [data-tone-picker]");
  await panel.locator("summary").click();
  await expect(panel.locator('optgroup:not([label="Original sounds"]) option')).toHaveCount(50);
  await expect(panel.getByLabel("Sound set")).toHaveValue("Glass 002");
  expect(await pitches(panel.locator("[data-audition=welcome]"))).toEqual(welcome);
  await panel.getByLabel("Sound set").selectOption("Porcelain");
  await panel.getByRole("button",{name:"Previous console sound"}).click();
  await expect(panel.getByLabel("Sound set")).toHaveValue("Mouth 54");
  await panel.getByRole("button",{name:"Next console sound"}).click();
  await expect(panel.getByLabel("Sound set")).toHaveValue("Glass 002");
  await page.evaluate(() => { window.pitches = []; });
  await panel.getByLabel("Sound set").selectOption("Select 003");
  // Selecting a new bank auditions Next after the WAV has decoded.
  await expect.poll(() => page.evaluate(() => window.pitches.some(
    cue => Array.isArray(cue) && cue[0] === 1 && cue[2] > 0
  ))).toBe(true);
  const forward = await pitches(panel.locator("[data-audition=next]"));
  const backward = await pitches(panel.locator("[data-audition=tour-back]"));
  const finish = await pitches(panel.locator("[data-audition=finish]"));
  expect(backward).not.toEqual(forward);
  expect(forward[0][0]).toBe(1);
  expect(finish).not.toEqual(forward);
  await page.locator(".language-trigger").click();
  expect(await pitches(page.locator(".language-popup button[lang=en]"))).toHaveLength(1);
  expect(await pitches(next)).toEqual(forward);
  expect(await pitches(page.locator("#tour-back"))).toEqual(backward);
  await next.click();
  await next.click();
  await page.locator("#tour-locate").click();
  await next.click();
  await next.click();
  expect(await pitches(next)).toEqual(finish);
  await page.getByRole("button",{name:"Settings"}).click();
  await page.locator("#dialog [data-tone-picker] summary").click();
  await expect(page.locator("#dialog").getByLabel("Sound set")).toHaveValue("Select 003");
});

test("button sounds respond once per activation and respect the saved mute preference", async ({ page }) => {
  await page.addInitScript(() => {
    window.clickCount = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.clickCount++;
      return start.apply(this, args);
    };
  });
  await page.goto("./");
  await enterGuide(page);
  await findPlace(page, "Lalomanu");
  await page.locator("#card [data-save]").waitFor();
  await page.evaluate(() => { window.clickCount = 0; });
  await page.locator("#card [data-save]").click();
  await expect.poll(() => page.evaluate(() => window.clickCount)).toBe(1);
  await page.getByRole("button", { name: "Settings" }).click();
  await expect.poll(() => page.evaluate(() => window.clickCount)).toBe(2);
  const sound = page.getByRole("checkbox", { name: "Button sounds" });
  await sound.uncheck();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  expect(await page.evaluate(() => window.clickCount)).toBe(2);
  await page.reload();
  await enterGuide(page);
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(sound).not.toBeChecked();
  expect(await page.evaluate(() => window.clickCount)).toBe(0);
  await sound.focus();
  await sound.press("Space");
  await expect.poll(() => page.evaluate(() => window.clickCount)).toBe(1);
});

test("location and filter icons appear in order with speech bubbles", async ({ page }) => {
  await page.emulateMedia({reducedMotion: "reduce"});
  await page.goto("./");
  await startWelcome(page);
  const next = page.locator("#intro-next");
  await next.click();
  const picker = page.getByLabel("Map tip style");
  await expect(picker).toHaveCount(0);
  await page.emulateMedia({reducedMotion: "no-preference"});
  await page.locator("#tour-locate").click();
  const location = page.locator('[data-tip="location"]'), filter = page.locator('[data-tip="filter"]');
  await expect(location.locator(".tip-control")).toBeVisible();
  await expect(location.locator(".tip-caption")).toBeHidden();
  await expect(location.locator(".tip-caption")).toBeVisible();
  await expect(filter).toBeHidden();
  await expect(filter.locator(".tip-caption")).toBeVisible();
  for (const [tip, live] of [[location, "#locate"], [filter, "#activity-filter"]]) {
    await expect(tip.locator(".tip-caption")).toHaveCSS("border-radius", "18px");
    expect(await tip.locator(".tip-control").innerHTML()).toBe(await page.locator(live).innerHTML());
  }
  await next.click();
  await page.locator("#tour-back").click();
  await expect(location.locator(".tip-control")).toBeVisible();
});

test("the location preview flies from the island overview to Apia", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await startWelcome(page);
  const next = page.locator("#intro-next");
  await next.waitFor();
  await expect(next).toBeEnabled();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await next.click();
  const camera = page.locator(".tour-map-camera");
  const scale = () => camera.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a);
  await expect(camera).toBeVisible();
  expect(await scale()).toBeLessThan(1.1);
  await page.getByRole("button", {name:"Use my location"}).click();
  await expect.poll(scale, { intervals: [50] }).toBeGreaterThan(1.1);
  expect(await scale()).toBeLessThan(2);
  await expect.poll(scale).toBe(2);
  const frame = await page.locator(".tour-atlas").boundingBox();
  const tour = await page.locator("#tour").boundingBox();
  const footer = await page.locator(".tour-bottom").boundingBox();
  expect(frame.x).toBe(tour.x);
  expect(frame.y).toBe(tour.y);
  expect(frame.width).toBe(tour.width);
  expect(footer.y - (frame.y + frame.height)).toBeLessThanOrEqual(12);
  const locate = page.locator("#tour-locate");
  await expect(locate).toHaveCSS("background-color", "rgb(255, 255, 255)");
  const button = await locate.boundingBox();
  expect(button.y).toBeGreaterThan(frame.y);
  expect(button.y + button.height).toBeLessThan(frame.y + frame.height);
  const dot = await page.locator("#tour-dot").boundingBox();
  expect(Math.abs(dot.x + dot.width / 2 - frame.x - frame.width / 2)).toBeLessThan(2);
  expect(Math.abs(dot.y + dot.height / 2 - frame.y - frame.height / 2)).toBeLessThan(2);
});

test("a desktop mouse wheel zooms the map around the pointer in both directions", async ({ page }) => {
  await page.setViewportSize({ width: 1080, height: 800 });
  await page.goto("./");
  await enterGuide(page);
  const map = await page.locator("#map").boundingBox();
  const terrain = page.locator(".leaflet-image-layer");
  const start = await terrain.boundingBox();
  const x = map.x + map.width * .55;
  const y = map.y + map.height * .45;
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -80);
  await expect.poll(() => terrain.evaluate(image => image.offsetWidth)).toBeGreaterThan(start.width);
  await expect(page.locator(".leaflet-zoom-anim")).toHaveCount(0);
  const closer = await terrain.boundingBox();
  const anchor = (value, origin, size) => (value - origin) / size;
  expect(anchor(x, closer.x, closer.width)).toBeCloseTo(anchor(x, start.x, start.width), 2);
  expect(anchor(y, closer.y, closer.height)).toBeCloseTo(anchor(y, start.y, start.height), 2);
  await page.mouse.wheel(0, 80);
  await expect.poll(() => terrain.evaluate(image => image.offsetWidth)).toBeLessThan(closer.width);
});

test("island names always use Gazette lettering", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("malaga-island-label", "Compass"));
  await page.goto("./");
  await enterGuide(page);
  const names = page.locator("#map .island-name span");
  await expect(names).toHaveText(["Upolu", "Savaiʻi"]);
  for (const name of await names.all()) {
    await expect(name).toHaveCSS("font-variant-caps", "small-caps");
    await expect(name).toHaveCSS("font-weight", "700");
    await expect(name).toHaveCSS("color", "rgb(6, 47, 54)");
  }
  await expect(page.getByRole("group", { name: "Island name style" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Choose island" })).toBeVisible();
});

test("both island toggles centre the land in the visible frame above the card", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  const bounds = JSON.parse(readFileSync(new URL("../src/bounds.json", import.meta.url), "utf8"));
  const northing = latitude => Math.asinh(Math.tan(latitude * Math.PI / 180));
  for (const [width, height] of [[390, 844], [1440, 900], [844, 390], [320, 568]]) {
    await page.setViewportSize({width, height});
    for (const [name, latitude] of [["Savaiʻi", -13.6225], ["Upolu", -13.93]]) {
      await page.getByRole("button", {name, exact: true}).click();
      await expect.poll(async () => {
        const image = await page.locator(".leaflet-image-layer").boundingBox();
        const frame = await page.locator("#atlas").boundingBox();
        const fraction = (northing(bounds[1][0]) - northing(latitude)) /
          (northing(bounds[1][0]) - northing(bounds[0][0]));
        return Math.abs(image.y + image.height * fraction - frame.y - frame.height / 2);
      }).toBeLessThan(3);
      const map = await page.locator("#map").boundingBox();
      expect(map.height).toBeCloseTo((await page.locator("#atlas").boundingBox()).height, 0);
    }
  }
});

test("a zoomed-out crossing pans first and arrives at the destination overview", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  const terrain = page.locator(".leaflet-image-layer");
  const other = page.getByRole("button", {name:"Savaiʻi", exact:true});
  await other.click();
  const destination = await terrain.boundingBox();
  await page.getByRole("button", {name:"Upolu", exact:true}).click();
  await wheelZoom(page, 90);
  await expect.poll(() => terrain.evaluate(el => el.offsetWidth)).toBeLessThan(destination.width);
  await expect(page.locator(".leaflet-zoom-anim")).toHaveCount(0);
  const wide = await terrain.boundingBox();
  await page.emulateMedia({reducedMotion:"no-preference"});
  await other.click();
  await expect.poll(async () => {
    const frame = await terrain.boundingBox();
    return frame.x > wide.x + 4 && Math.abs(frame.width - wide.width) < 1;
  }, {intervals:[16]}).toBe(true);
  await expect.poll(async () => {
    const frame = await terrain.boundingBox();
    return Math.max(...["x","y","width","height"].map(key => Math.abs(frame[key] - destination[key])));
  }).toBeLessThan(2);
});

test("zoomed island toggles return to the departure overview before crossing", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  const terrain = page.locator(".leaflet-image-layer");
  const start = await terrain.boundingBox();
  const other = page.getByRole("button", {name:"Savaiʻi", exact:true});
  const home = page.getByRole("button", {name:"Upolu", exact:true});
  const idle = () => expect(page.locator(".leaflet-zoom-anim")).toHaveCount(0);
  await wheelZoom(page, -90);
  await expect.poll(() => terrain.evaluate(el => el.offsetWidth)).toBeGreaterThan(start.width);
  await idle();
  await page.emulateMedia({reducedMotion:"no-preference"});
  await terrain.evaluate(el => {
    // Capture the width update before the next animation frame advances the crossing.
    const observer = new MutationObserver(() => {
      if (el.offsetWidth >= el.dataset.closeWidth) return;
      el.dataset.overviewX = el.getBoundingClientRect().x;
      observer.disconnect();
    });
    el.dataset.closeWidth = el.offsetWidth;
    observer.observe(el, {attributes:true, attributeFilter:["style"]});
  });
  await other.click();
  await expect.poll(() => terrain.evaluate(el => el.offsetWidth)).toBe(start.width);
  await expect.poll(() => terrain.evaluate((el, origin) =>
    Math.abs(Number(el.dataset.overviewX) - origin), start.x)).toBeLessThan(25);
  await expect.poll(async () => (await terrain.boundingBox()).x).toBeGreaterThan(start.x + 100);

  await wheelZoom(page, -90);
  await expect.poll(() => terrain.evaluate(el => el.offsetWidth)).toBeGreaterThan(start.width);
  await idle();
  await home.click();
  await other.click();
  await page.waitForTimeout(850);
  expect((await terrain.boundingBox()).width).toBe(start.width);
  expect((await terrain.boundingBox()).x).toBeGreaterThan(start.x + 100);
  await expect(other).toHaveAttribute("aria-pressed","true");
});

test("Saved replays its five petals and centre on each navbar activation", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  const saved = page.locator('#nav [data-tab="Saved"]');
  const flower = saved.locator(".saved-bloom");
  await page.emulateMedia({reducedMotion:"no-preference"});
  await saved.click();
  await expect(saved).toHaveAttribute("aria-current", "page");
  const delays = () => flower.evaluate(el => el.getAnimations({subtree:true})
    .map(animation => animation.effect.getTiming().delay).sort((a,b) => a-b));
  expect(await delays()).toEqual([0, 80, 160, 240, 320, 400]);
  await saved.press("Enter");
  expect(await delays()).toEqual([0, 80, 160, 240, 320, 400]);
  await expect.poll(delays).toEqual([]);
  await expect(flower).toBeVisible();
  await page.emulateMedia({reducedMotion:"reduce"});
  await saved.click();
  expect(await delays()).toEqual([]);
});

test("Settings groups credits and keeps its close button in reach on short screens", async ({ page }) => {
  await page.setViewportSize({width:320, height:568});
  await page.goto("./");
  await enterGuide(page);
  await expect(page.getByRole("button",{name:"Map credits"})).toHaveCount(0);
  await page.getByRole("button",{name:"Settings"}).click();
  const settings = page.getByRole("dialog",{name:"Settings"});
  await settings.getByRole("button", {name:"Upgrade to membership"}).click();
  await expect(settings.locator("#membership-preview")).toContainText("$4.95 / month");
  await settings.getByText("Map & visitor services",{exact:true}).click();
  await expect(settings.getByRole("link",{name:"© OpenStreetMap contributors"})).toBeVisible();
  await settings.getByText("Handbook",{exact:true}).click();
  await settings.locator("details[open]").last().getByRole("link").last().scrollIntoViewIfNeeded();
  await expect(settings.getByRole("button",{name:"Close"})).toBeInViewport();
  expect(await settings.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button",{name:"Settings"})).toBeFocused();
});

test("guide translations cover stories, handbook content and localized search offline", async ({ page, context }) => {
  const readCatalog = code => JSON.parse(readFileSync(new URL("../src/locales/" + code + ".json", import.meta.url), "utf8"));
  const french = readCatalog("fr");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await startWelcome(page, false);
  const picker = page.locator("#preferred-language");
  for (const code of await picker.locator("option").evaluateAll(options => options.map(option => option.value))) {
    await chooseLanguage(page,code);
    await expect(page.locator("html")).toHaveAttribute("lang", code);
    await expect(page.locator("#tour-navigation h2").first()).toHaveText(code === "en" ? "Map" : readCatalog(code).Map);
  }
  await chooseLanguage(page,"fr");
  await page.locator("#intro-next").click();
  await page.locator("#intro-next").click();
  await page.locator("#tour-locate").click();
  for (let i = 0; i < 3; i++) await page.locator("#intro-next").click();
  await expect(page.locator("#tour")).toBeHidden();
  await page.locator("#search").click();
  await page.locator("#query").fill(french.Beach);
  await page.locator('#results [data-place="lalomanu"]').click();
  await page.locator('#card [data-detail="story"]').click();
  const story = Object.keys(french).find(text => text.startsWith("The open sides of a beach fale"));
  await expect(page.locator("dialog")).toContainText(french[story]);
  await page.locator("dialog [data-close]").click();
  await page.locator('#nav [data-tab="Handbook"]').click();
  await expect(page.locator(".history-entry").first()).toContainText(french["Pottery beneath the lagoon"]);
  await page.locator('[data-section="Language"]').click();
  const phrase = "Where is the beach?";
  await page.locator(".guide-tool input").fill(french[phrase]);
  await expect(page.locator(".phrase-groups dt")).toHaveText(french[phrase]);
  await expect(page.locator(".phrase-groups dd")).toHaveText("O fea le matafaga?");
  await page.locator("#menu-button").click();
  await page.locator('#menu-sheet [data-tab="Packing List"]').click();
  await expect(page.locator(".trip-records")).toContainText(french["Water bottle"]);
  await page.locator('.trip-editor [name="title"]').fill("Water bottle");
  await page.locator('.trip-editor [type="submit"]').click();
  await expect(page.locator(".trip-records [translate=no]")).toHaveText("Water bottle");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator(".tour-start-label")).toHaveText(french["Get Started"]);
});

test("map icon pairs cycle together and persist on reopening", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  const picker = page.locator("#map-icon-picker");
  const filters = new Set(), locations = new Set();
  for (let i = 1; i <= 10; i++) {
    await expect(picker.locator("output")).toHaveText(i + " / 10");
    filters.add(await page.locator("#activity-filter").innerHTML());
    locations.add(await page.locator("#locate").innerHTML());
    await picker.locator('[data-cycle="1"]').click();
  }
  expect(filters.size).toBe(10);
  expect(locations.size).toBe(10);
  await expect(picker.locator("output")).toHaveText("1 / 10");
  await picker.locator('[data-cycle="-1"]').click();
  await page.reload();
  await expect(picker.locator("output")).toHaveText("10 / 10");
  expect(await page.locator('[data-tip="filter"] .tip-control').innerHTML()).toBe(await page.locator("#activity-filter").innerHTML());
});
