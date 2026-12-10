import { test, expect } from "@playwright/test";
async function enterGuide(page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", {name: "Hold screen"}).click();
  await page.getByRole("button", {name: "Enter guide"}).click();
  await page.locator("#intro-next").click();
}

test("islands, place notes, search, saved stops and offline reopening", async ({
  page,
  context,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await enterGuide(page);
  await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  await page.getByRole("button", { name: "Savaiʻi", exact: true }).click();
  await expect(page.locator("#card h2")).toHaveText("Saleaula Lava Field");
  await page.getByRole("button", { name: "Add to saved places" }).click();
  await page.getByRole("button", { name: "Read story" }).click();
  await expect(page.locator("dialog")).toContainText("Matavanu");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Find a place" }).click();
  await page.getByRole("searchbox").fill("Lufilufi");
  await page.getByRole("button", { name: /Piula Cave Pool Upolu/ }).click();
  await expect(page.locator("#card h2")).toHaveText("Piula Cave Pool");
  await page.getByRole("button", { name: "Handbook", exact: true }).click();
  const mau = page.getByRole("button", { name: /The Mau in Apia/ });
  for (let i = 0; i < 8 && !(await mau.count()); i++)
    await page.getByRole("button", { name: "Next page" }).click();
  await mau.click();
  await expect(page.locator("dialog")).toContainText("1929");
  await page.keyboard.press("Escape");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBeTruthy();
  await context.setOffline(true);
  await page.reload();
  await enterGuide(page);
  await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  await page.getByRole("button", { name: "Saved", exact: true }).click();
  await expect(page.locator("#page")).toContainText("Saleaula Lava Field");
  expect(errors).toEqual([]);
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
test("portrait loader cycles ten effects, remembers the selection and exits", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("./");
  const next = page.getByRole("button", { name: "Next glasses effect" });
  const previous = page.getByRole("button", { name: "Previous glasses effect" });
  await page.getByRole("button", { name: "Hold screen" }).click();
  await page.clock.fastForward(10000);
  await expect(page.getByRole("button", { name: "Enter guide" })).toBeVisible();
  await expect(page.locator("#effect-name")).toContainText("02 / 10 · Double Gleam");
  const headerArt = page.locator(".mast [clip-path] > g");
  expect(await headerArt.innerHTML()).toBe(await page.locator("#lens-art").innerHTML());
  await previous.click();
  await previous.click();
  await expect(page.locator("#effect-name")).toContainText("10 / 10");
  const drawings = new Set();
  for (let i = 1; i <= 10; i++) {
    await next.click();
    await expect(page.locator("#effect-name")).toContainText(String(i).padStart(2, "0") + " / 10");
    drawings.add(await page.locator("#lens-art").innerHTML());
  }
  expect(drawings.size).toBe(10);
  expect(await headerArt.innerHTML()).toBe(await page.locator("#lens-art").innerHTML());
  await page.getByRole("button", { name: "Enter guide" }).click();
  await expect(page.locator("#portrait-loader")).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(headerArt.locator(".lens-drift").first()).toHaveCSS("animation-name", "lens-travel");
  await expect(page.locator("#header-lenses")).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("#intro-next").click();
  const replay = page.getByRole("button", { name: "Replay welcome animation" });
  for (let play = 0; play < 2; play++) {
    await replay.click();
    await expect(page.locator(".loader-flag")).toBeHidden();
    await expect(page.locator("#effect-name")).toContainText("Island voyage");
    await page.clock.fastForward(3100);
    await expect(page.locator(".loader-flag")).toBeVisible();
    await page.clock.fastForward(4000);
    await page.locator("#intro-next").click();
    await expect(page.locator("#nav [aria-current]")).toBeFocused();
  }
  await page.reload();
  await expect(page.locator("#effect-name")).toContainText("Island voyage");
  expect(await headerArt.innerHTML()).toBe(await page.locator("#lens-art").innerHTML());
  await page.clock.fastForward(7000);
  await expect(page.locator("#portrait-loader")).toHaveCount(0);
});


test("flag appears after three seconds and its ten presets browse independently", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:00:01Z"));
  await page.goto("./");
  const flag = page.locator(".loader-flag");
  const lens = await page.locator("#lens-art").innerHTML();
  await page.clock.fastForward(2999);
  await expect(flag).toBeHidden();
  await page.clock.fastForward(1);
  await expect(flag).toBeVisible();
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
  await page.getByRole("button", { name: "Flag Animation" }).click();
  const textures = new Set();
  for (let i = 0; i < 10; i++) {
    await page.clock.fastForward(1300);
    textures.add(await flag.locator("canvas").evaluate(canvas => canvas.toDataURL()));
    await page.getByRole("button", { name: "Next flag effect" }).click();
  }
  expect(textures.size).toBe(10);
  await expect(page.locator("#effect-name")).toHaveText("01 / 10 · Ink bloom");
  expect(await page.locator("#lens-art").innerHTML()).toBe(lens);
  for (const [width, height] of [[320,568], [844,390], [1440,900]]) {
    await page.setViewportSize({ width, height });
    const box = await flag.boundingBox();
    expect(box.width / box.height).toBeCloseTo(2);
    expect(box.width).toBeLessThanOrEqual(width + 1);
    expect(box.height).toBeLessThanOrEqual(height + 1);
  }
  await page.getByRole("button", { name: "Glasses Animation" }).click();
  await expect(page.locator("#effect-name")).toContainText("Double Gleam");
});

test("activity filters change pins and the place card; guide topics retain their notes", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  await page.getByRole("button", { name: "Map", exact: true }).waitFor();
  const filter = page.getByRole("button", { name: "Filter map places" });
  await filter.click();
  await page.getByRole("button", { name: "Food & markets", exact: true }).click();
  await expect(page.locator(".placepin")).toHaveCount(3);
  await page.getByRole("button", { name: "Savaiʻi", exact: true }).click();
  await expect(page.locator("#card h2")).toHaveText("Salelologa Market");
  await page.getByRole("button", { name: "Show demo location in Apia" }).click();
  await expect(page.locator(".leaflet-popup")).toContainText("Sample waypoint");
  await filter.click();
  await page.getByRole("button", { name: "All guide places" }).click();
  await expect(page.locator(".placepin")).toHaveCount(14);
  await page.getByRole("button", { name: "Handbook", exact: true }).click();
  await expect(page.locator("#page .row").first()).toContainText("800 BCE");
  await page.getByRole("button", { name: "Customs", exact: true }).click();
  await page.getByRole("button", { name: /The evening sā/ }).click();
  await expect(page.locator("dialog")).toContainText("evening prayer");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Essentials", exact: true }).click();
  await expect(page.locator("#page")).toContainText("Emergency contacts");
  await page.getByRole("button", { name: "Food", exact: true }).click();
  await page.getByRole("button", { name: /What goes into an umu/ }).click();
  await expect(page.locator("dialog")).toContainText("palusami");
});

test("map style arrows wrap and remember the map without moving its pins", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  const filter = page.getByRole("button", { name: "Filter map places" });
  await filter.click();
  await page.getByRole("button", { name: "Food & markets", exact: true }).click();
  const mapImage = page.locator(".leaflet-image-layer");
  const initialWidth = await mapImage.evaluate(image => image.offsetWidth);
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect.poll(() => mapImage.evaluate(image => image.offsetWidth)).toBeGreaterThan(initialWidth);
  await expect(page.locator(".leaflet-zoom-anim")).toHaveCount(0);
  const size = await mapImage.boundingBox();
  const previous = page.getByRole("button", { name: "Previous map style" });
  const next = page.getByRole("button", { name: "Next map style" });
  await previous.click();
  await expect(page.locator("#map-style-name")).toHaveText("10/10 · Night atlas");
  const images = new Set();
  for (let i = 0; i < 10; i++) {
    await next.click();
    await mapImage.evaluate(image => image.decode());
    images.add(await mapImage.getAttribute("src"));
  }
  expect(images.size).toBe(10);
  expect(await mapImage.boundingBox()).toEqual(size);
  await expect(filter).toContainText("Food & markets");
  await expect(page.locator("#card h2")).toHaveText("Apia Cultural Village");
  await page.reload();
  await enterGuide(page);
  await expect(page.locator("#map-style-name")).toContainText("Night atlas");
  for (const selector of ["body", "header", "#card", "#nav", "#page", "dialog"]) {
    await expect(page.locator(selector)).toHaveCSS("background-color", "rgb(255, 255, 255)");
  }
});

test("rightmost menu opens travel agents and links back to the guide", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  await expect(page.locator("#nav button").last()).toHaveText("Menu", { timeout: 10000 });
  await menu.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".menu-pages button")).toHaveCount(12);
  await expect(dialog.locator(".menu-pages button:disabled")).toHaveCount(5);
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
  await dialog.getByRole("button", { name: "Learn the Language" }).click();
  await expect(page.locator("[data-section=Language]")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#page h2")).toHaveText("Handbook");
});

test("visitor services have distinct icons and selectable map results", async ({ page }) => {
  await page.goto("./");
  await enterGuide(page);
  const filter = page.getByRole("button", { name: "Filter map places" });
  await filter.click();
  const services = page.locator(".filter-options").last().locator("button");
  const names = await services.allTextContents();
  expect(names).toHaveLength(13);
  expect(new Set(await services.locator("svg").evaluateAll(nodes => nodes.map(n => n.innerHTML))).size).toBe(13);
  for (const name of names) {
    await page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
    await expect(page.locator(".placepin").first()).toBeAttached();
    if (name !== "Tours & activities") {
      await expect(page.locator("#card h2")).toHaveText(name);
      await expect(page.locator(".service-pin").first()).toBeAttached();
    }
    await filter.click();
  }
  await page.getByRole("button", { name: "All guide places" }).click();
  await expect(page.locator(".service-pin")).toHaveCount(0);
});
test.describe("Handbook tools", () => {
  test.use({ serviceWorkers: "block" });

  test("currency is fetched on demand once, works offline, and phrases search in both languages", async ({ page, context }) => {
    let calls = 0;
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

test("onboarding waits for Next and remembers the chosen wordmark", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Hold screen" }).click();
  await page.getByRole("button", { name: "Enter guide" }).click();
  const next = page.locator("#intro-next");
  await next.waitFor();
  await expect(page.locator("#map .leaflet-pane")).toHaveCount(0);
  await expect(page.locator("#card")).toBeHidden();
  const row = await page.locator("#nav").boundingBox();
  expect(row.y + row.height / 2).toBeCloseTo(page.viewportSize().height / 2, 0);
  await page.locator("#word-prev").click();
  await expect(page.locator("#word-style")).toHaveText("10/10 · Typesetter");
  await next.click();
  await expect(page.locator("#nav")).not.toHaveAttribute("inert", "");
  await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  const docked = await page.locator("#nav").boundingBox();
  expect(docked.y + docked.height).toBeCloseTo(page.viewportSize().height, 0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await page.getByRole("button", { name: "Hold screen" }).click();
  await page.getByRole("button", { name: "Enter guide" }).click();
  await expect(page.locator("#word-style")).toHaveText("10/10 · Typesetter");
});
