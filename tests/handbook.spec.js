import { test, expect } from "@playwright/test";

const topic = (page, name) => page.locator(`#page [data-section="${name}"]`).click();
const quote = "https://open.er-api.com/v6/latest/NZD";

async function openBook(page, language = "en") {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(language => {
    localStorage.setItem("malaga-preferred-language", language);
    localStorage.setItem("malaga-tour-complete", "yes");
    localStorage.setItem("sou-radio-enabled", "off");
    localStorage.setItem("malaga-local-diagnostics", "off");
  }, language);
  await page.goto("./");
  await page.locator("#open-guide").click();
  await page.locator("#nav [data-tab=Handbook]").click();
}

async function swipe(element, dx, dy = 0) {
  for (const [type, move] of [["pointerdown",0],["pointerup",1]]) {
    await element.dispatchEvent(type, {
      pointerId:1, pointerType:"touch", isPrimary:true, clientX:180 + dx * move, clientY:300 + dy * move,
    });
  }
}

test("Customs advances on tap and keeps both arrow controls", async ({page}) => {
  await openBook(page);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await topic(page,"Customs");
  const chapter = page.locator(".chapter");
  const slide = chapter.locator("article");
  await chapter.locator("h2").click();
  await expect(slide).toHaveAttribute("data-art","mat");
  await expect(page.locator(".chapter-away")).toHaveCount(0);
  await expect(chapter.locator("details")).toHaveCount(0);
  await expect(chapter.locator("p")).toBeVisible();
  await page.locator('[data-turn="-1"]').click();
  await expect(slide).toHaveAttribute("data-art","evening");
  await expect(page.locator(".chapter-away")).toHaveCount(0);
  await swipe(chapter, -18);
  await expect(slide).toHaveAttribute("data-art","evening");
  await swipe(chapter, 0);
  await expect(slide).toHaveAttribute("data-art","mat");
});

test("a drag tracks the finger, snaps back or completes with fixed navigation", async ({page}) => {
  await openBook(page);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.getByRole("button",{name:/^47/}).click();
  await topic(page,"Food");
  const book = page.locator("#page");
  const list = page.locator("#page > .handbook-view");
  const preview = page.locator(".topic-preview");
  const tabs = page.locator(".guide-sections");
  const bar = await tabs.boundingBox();
  await book.evaluate(el => el.scrollTop = 500);
  const scroll = await book.evaluate(el => el.scrollTop);
  await page.mouse.move(290,350);
  await page.mouse.down();
  await page.mouse.move(150,350,{steps:5});
  expect((await list.boundingBox()).x).toBeCloseTo(-140);
  expect((await preview.boundingBox()).x).toBeCloseTo(250);
  expect((await preview.boundingBox()).y).toBeCloseTo((await book.boundingBox()).y);
  await expect(preview.locator('[data-topic="Language"]')).toBeVisible();
  expect(await tabs.boundingBox()).toEqual(bar);
  await page.mouse.move(270,350);
  await page.mouse.up();
  await expect(preview).toHaveCount(0);
  await expect(list).toHaveAttribute("data-topic","Food");
  await expect(list).not.toHaveAttribute("data-dish");
  expect(await book.evaluate(el => el.scrollTop)).toBe(scroll);
  await page.mouse.down();
  await page.mouse.move(105,350,{steps:5});
  await page.mouse.up();
  await expect(list).toHaveAttribute("data-topic","Language");
  await expect(preview).toHaveCount(0);
  await page.mouse.down();
  await page.mouse.move(245,350,{steps:5});
  await expect(preview.locator(".food-list")).toBeVisible();
  await page.mouse.up();
  await expect(list).toHaveAttribute("data-topic","Food");
  expect(await tabs.boundingBox()).toEqual(bar);
  expect(await page.locator("#nav [aria-current]").evaluate(el => getComputedStyle(el,"::before").content)).toBe("none");
});

test("horizontal swipes change topics across the Handbook, including food details", async ({page}) => {
  await openBook(page);
  const active = page.locator('.guide-sections [aria-pressed="true"]');
  const surface = page.locator(".history-timeline,.handbook-view");
  await swipe(surface,100);
  await expect(active).toHaveText("History");
  for (const name of ["Customs","Food","Language","Essentials","Currency"]) {
    const target = name === "Language" ? page.locator("[data-food=oka]") :
      name === "Essentials" ? page.locator(".phrase-set select") : surface;
    await swipe(target,-100);
    await expect(active).toHaveText(name);
  }
  await swipe(surface,-100);
  await expect(active).toHaveText("Currency");
  for (const name of ["Essentials","Language","Food","Customs","History"]) {
    if (name === "Customs") await page.locator("[data-food=oka]").click();
    await swipe(name === "Customs" ? page.locator(".dish-story") : surface,100);
    await expect(active).toHaveText(name);
  }
});

test("illustrated chapters, ingredient labels and practice cards work offline", async ({page,context,browserName}) => {
  await openBook(page);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const files = ["evening","mat","village","coast","sunday","photos","beach","tipping","oka","palusami","puaa","niu","basket","wave"].map(id => "handbook/" + id);
  files.push("places/fugalei", "places/lalomanu");
  await expect.poll(() => page.evaluate(async names => {
    const images = await Promise.all(names.map(name => caches.match(`./assets/${name}.webp`, {ignoreSearch:true})));
    return images.every(Boolean);
  }, files), {timeout:15000}).toBe(true);
  if (browserName === "webkit") await context.route("**/*", route => route.abort("internetdisconnected"));
  else await context.setOffline(true);

  const chapter = page.locator(".chapter");
  async function checkArt(name) {
    const image = page.locator(`.handbook-view img[src$="/${name}.webp"]`).first();
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate(el => el.naturalWidth)).toBeGreaterThan(0);
  }
  await topic(page, "Customs");
  await checkArt("evening");
  await swipe(chapter, -55, 110);
  await checkArt("evening");
  await chapter.locator("h2").click();
  await checkArt("mat");
  await expect(chapter.locator("p")).toContainText("UNESCO");
  await page.getByRole("button",{name:"Next page"}).click();
  await checkArt("village");
  await chapter.locator("h2").click();
  await checkArt("coast");
  for (const [name,tip] of [["sunday","church"],["photos","portrait"],["beach","swimwear"],["tipping","tālā"]]) {
    await chapter.locator("h2").click();
    await expect(chapter.locator("article")).toHaveAttribute("data-art", name);
    await checkArt(name);
    await expect(chapter.locator("p")).toContainText(tip);
  }
  await chapter.locator("h2").click();
  await checkArt("evening");
  for (const name of ["tipping","beach","photos","sunday","coast"]) {
    await page.locator('[data-turn="-1"]').click();
    await expect(chapter.locator("article")).toHaveAttribute("data-art",name);
  }
  await page.locator('[data-turn="-1"]').click();
  await checkArt("village");
  await topic(page,"Food");
  const dish = page.locator(".dish-story");
  const list = page.locator(".food-list");
  const rows = list.locator("button");
  await expect(rows).toHaveCount(28);
  await expect(list.locator(".food-cover h2")).toHaveText("Food");
  await expect(list.locator("button .food-wave")).toHaveCount(28);
  await expect(list.locator("img")).toHaveCount(28);
  await list.locator("[data-food=oka]").scrollIntoViewIfNeeded();
  await swipe(list.locator("[data-food=oka]"), -65, 120);
  await expect(dish).toBeHidden();
  await list.locator("[data-food=oka]").click();
  await expect(dish).toBeVisible();
  await expect(page.locator(".food-label")).toHaveText(["Tuna","Lime","Coconut cream"]);
  await dish.locator(".dish-back").click();
  await expect(list).toBeVisible();
  for (const name of ["oka","palusami","puaa","niu"]) {
    const row = list.locator("[data-food="+name+"]");
    // Simulate the first tap after a flick when the browser omits click.
    if (name === "oka") await swipe(row, 0);
    else await row.click();
    await expect(dish).toBeVisible();
    await expect(dish).toHaveAttribute("data-art", name);
    await expect.poll(() => dish.locator("img").evaluate(el => el.naturalWidth)).toBeGreaterThan(0);
    if (name === "niu") {
      await expect(dish.locator(".dish-order [lang=sm]")).toHaveText("Se niu, faʻamolemole.");
    }
    if (name === "puaa") await page.goBack();
    else await dish.locator(".dish-back").click();
    await expect(list).toBeVisible();
  }
  await rows.last().scrollIntoViewIfNeeded();
  const scroll = () => page.locator("#page").evaluate(el => el.scrollTop);
  const offset = await scroll();
  expect(offset).toBeGreaterThan(0);
  await rows.last().click();
  await expect(dish.locator("h2")).toHaveText("Vaisalo");
  await expect(dish.locator("img")).toBeVisible();
  await expect(dish.locator("p")).toContainText("porridge");
  await dish.locator(".dish-back").click();
  await expect.poll(scroll).toBe(offset);
  await topic(page,"Language");
  await checkArt("wave");
  const card = page.locator(".phrase-practice");
  await expect(card.locator("h2")).toHaveText("Tālofa lava");
  await card.getByRole("button",{name:"Hide meaning"}).click();
  await card.getByRole("button",{name:"Next phrase"}).click();
  await expect(card.locator("p")).toBeHidden();
  await card.getByRole("button",{name:"Show meaning"}).click();
  await expect(card.locator("h2")).toHaveText("Tālofa");
  await expect(card.locator("p")).toHaveText("Hello");
  await card.locator("select").selectOption("2");
  await expect(card.locator("h2")).toHaveText("Se ipu vai, faʻamolemole");
  await page.getByLabel("Find a phrase").fill("young coconut");
  await expect(card).toBeHidden();
  await page.locator(".phrase-groups dt button").click();
  await expect(card.locator("h2")).toHaveText("Se niu, faʻamolemole");
  await expect(card.locator("p")).toHaveText("A young coconut, please.");
  await expect(page.locator(".handbook-view :is(audio,video)")).toHaveCount(0);
  await topic(page,"Currency");
  await page.locator(".fx-wallet").click();
  await checkArt("basket");
});

test("Handbook topics stay directly above the main navigation while scrolling", async ({page}) => {
  await page.setViewportSize({width:320,height:640});
  await openBook(page);
  const tabs = page.locator(".guide-sections");
  let positions;
  for (const name of ["History","Customs","Food","Language","Essentials","Currency"]) {
    await topic(page,name);
    await page.evaluate(() => document.fonts.ready);
    await page.locator("#page").evaluate(el => el.scrollTop = el.scrollHeight / 2);
    const strip = await tabs.boundingBox();
    const bounds = await tabs.locator("button").evaluateAll(buttons => buttons.map(button => {
      const {x, width} = button.getBoundingClientRect();
      return [x, width];
    }));
    positions ??= bounds;
    expect(bounds).toEqual(positions);
    expect(strip.width).toBe(320);
    await expect(tabs).toHaveCSS("background-color", "rgb(32, 34, 38)");
    await expect(tabs).toHaveCSS("color", "rgb(255, 246, 225)");
    await expect(tabs.locator('[aria-pressed="true"]')).toHaveCSS("box-shadow", /rgb\(255, 246, 225\).*inset/);
    const nav = await page.locator("#nav").boundingBox();
    expect(Math.abs(strip.y + strip.height - nav.y)).toBeLessThan(1);
    expect(await tabs.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  }
});

test("Food keeps the topic strip and the complete dish on short screens", async ({page}) => {
  await openBook(page);
  await topic(page,"Food");
  const tabs = page.locator(".guide-sections");
  const initial = await tabs.boundingBox();
  const rows = page.locator(".food-list button");
  await page.evaluate(() => document.fonts.ready);
  expect(await rows.evaluateAll(buttons => new Set(buttons.map(b => b.style.getPropertyValue("--paper-food"))).size)).toBe(28);
  for (const id of ["oka","niu","palusami"]) {
    await page.locator("[data-food="+id+"]").click();
    await expect(page.locator(".dish-back")).toHaveText("Food");
    expect(await tabs.boundingBox()).toEqual(initial);
    for (const [width,height] of [[320,568],[568,320],[390,844]]) {
      await page.setViewportSize({width,height});
      await expect(page.locator(".dish-copy")).toBeInViewport({ratio:.99});
      await expect(page.locator(".food-plate img")).toBeInViewport({ratio:.99});
      expect(await page.locator("#page").evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
    }
    await page.locator(".dish-back").click();
  }
});

test("Food entries fit on screen with full text and return to the selected row",async ({page}) => {
  await page.setViewportSize({width:320,height:640});
  await openBook(page);
  await topic(page,"Food");
  const rows = page.locator(".food-list button");
  const story = page.locator(".dish-story");
  await expect(rows).toHaveCount(28);
  for (const row of await rows.all()) {
    const title = await row.locator("strong").textContent();
    await row.click();
    await expect(story.locator("h2")).toHaveText(title);
    await expect(story.locator("p").first()).not.toBeEmpty();
    await expect(story.locator("details")).toHaveCount(0);
    await expect.poll(() => story.locator("img").evaluate(el => el.naturalWidth)).toBeGreaterThan(0);
    await expect(story.locator(".dish-copy")).toBeInViewport({ratio:.99});
    expect(await page.locator("#page").evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
    await story.locator(".dish-back").click();
    await expect(row).toBeInViewport();
  }
});

test("Quick help offers emergency instructions and opens the selected service map or travel guide", async ({page}) => {
  await openBook(page);
  await topic(page,"Essentials");
  const help = page.locator(".help-guide");
  await help.getByText("Emergency contacts").click();
  await expect(help.locator("a")).toHaveAttribute("href","tel:+685911");
  for (const service of ["Medical care","Police stations","Visitor information"]) {
    await help.getByRole("button",{name:service,exact:true}).click();
    await expect(page.locator("#card h2")).toHaveText(service);
    await expect(page.locator("#activity-filter")).toBeFocused();
    await page.goBack();
    await expect(help).toBeVisible();
  }
  await help.locator(".help-map").click();
  await expect(page.locator("#activity-filter")).toHaveAttribute("aria-expanded","true");
  await page.keyboard.press("Escape");
  await page.locator("#nav [data-tab=Handbook]").click();
  await help.getByRole("button",{name:"Getting Around"}).click();
  await expect(page.locator("#page h2").first()).toHaveText("Getting Around");
});

// WebKit may send cross-origin fetches through the worker before Playwright
// can intercept them. These two tests need deterministic provider responses.
test.describe("exchange rate fixtures", () => {
  test.use({serviceWorkers:"block"});

  test("converter keypad, direct entry, currency swap and shared trip totals stay in sync", async ({page}) => {
    await page.route(quote, route => route.fulfill({json:{
      result:"success", base_code:"NZD", time_last_update_unix:Math.floor(Date.now()/1000),
      rates:{NZD:1, WST:1.6, AUD:.9, USD:.6, GBP:.5, EUR:.55},
    }}));
    await page.route("https://api.frankfurter.dev/**", r => r.fulfill({json:[]}));
    await openBook(page);
    await topic(page,"Currency");
    const key = digit => page.locator(`[data-fx-key="${digit}"]`).click();
    const amount = page.locator("#fx-amount"), output = page.locator("#fx-value");
    for (const k of ["2","5",".",".","0","7","delete"]) await key(k);
    await expect(amount).toHaveValue("25.0");
    await expect(output).toHaveText(/WST\s*40\.00/);
    await key("clear");
    await key(".");
    await key(5);
    await expect(output).toHaveText(/WST\s*0\.80/);
    await amount.fill("1,5");
    await expect(output).toHaveText(/WST\s*2\.40/);
    await amount.fill("1,000.50");
    await expect(output).toHaveText(/WST\s*1,600\.80/);
    await amount.fill("40");
    await page.locator(".fx-swap").click();
    await expect(output).toHaveText(/NZD\s*25\.00/);
    const basket = page.locator(".fx-wallet");
    await basket.click();
    await expect(page.locator(".fx-budget .budget-balance")).toContainText("WST 0.00");
    await page.locator(".fx-back").click();
    await expect(amount).toHaveValue("40");
    await expect(output).toHaveText(/NZD\s*25\.00/);
    await basket.click();
    await page.locator(".fx-budget [data-tab]").click();
    const tool = page.locator(".trip-tool");
    await tool.getByLabel("Expense", {exact:true}).fill("Market");
    await tool.getByLabel("Planned (WST)").fill("40");
    await tool.getByLabel("Spent (WST)").fill("16");
    await tool.getByRole("button", {name:"Add expense"}).click();
    await expect(tool.locator(".budget-totals")).toContainText("WST 16.00");
    await page.locator("#nav [data-tab=Handbook]").click();
    await basket.click();
    await expect(page.locator(".fx-budget .budget-balance")).toContainText("WST 24.00");
    await expect(page.locator(".fx-budget .trip-meter i")).toHaveAttribute("style", "width:40%");
  });

  test("a narrow translated Handbook keeps the active topic and controls on screen", async ({page}) => {
    await page.setViewportSize({width:330, height:687});
    await page.route(quote, r => r.abort());
    await page.route("https://api.frankfurter.dev/**", r => r.abort());
    await openBook(page, "de");
    await expect(page.locator("html")).toHaveAttribute("lang","de");
    for (const name of ["Customs","Food","Language","Essentials","Currency"]) {
      await topic(page,name);
      await expect(page.locator(`[data-section="${name}"]`)).toBeInViewport({ratio:.98});
      const content = page.locator(".handbook-view");
      await expect.poll(() => content.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    }
    await expect(page.locator("#fx-retry")).toBeVisible();
    await expect(page.locator('[data-fx-key="."]')).toHaveText(",");
  });
});

test("Handbook editions follow the reader across History, Customs and Food", async ({page}) => {
  await openBook(page);
  const picker = page.getByRole("group",{name:"Handbook design"});
  const select = id => picker.getByRole("button",{name:new RegExp("^"+id)}).click();
  for (const id of [31,37,47,56,57]) {
    await select(id);
    await expect(page.locator(".history-event").first()).toHaveCSS("background-image", new RegExp(id+"-history|"+id+"-food"));
    await topic(page,"Customs");
    await expect(page.locator(".handbook-view")).toHaveAttribute("data-edition", String(id));
    await page.locator('[data-turn="1"]').click();
    await expect(page.locator(".custom-story")).toHaveAttribute("data-art","mat");
    await topic(page,"Food");
    await expect(page.locator(id === 47 ? ".food-list" : ".food-cover")).toHaveCSS("background-image", new RegExp(id+"-food"));
    await page.locator('[data-food="oka"]').click();
    await expect(page.locator(".dish-story")).toBeVisible();
    await page.locator(".dish-back").click();
    await expect(page.locator('[data-food="oka"]')).toBeInViewport();
    await topic(page,"History");
  }
  await select("Original");
  await expect(page.locator(".history-timeline")).not.toHaveAttribute("data-edition");
  await topic(page,"Language");
  await expect(picker).toHaveCount(0);
});

test("Fog & Fern uses Inter across all six topics and keeps progress compact", async ({page}) => {
  await page.route(quote, route => route.abort());
  await openBook(page);
  await page.getByRole("button",{name:/^47/}).click();
  for (const name of ["History","Customs","Food","Language","Essentials","Currency"]) {
    await topic(page,name);
    const view = page.locator('[data-edition="47"]');
    await expect(view.locator("h2").first()).toHaveCSS("font-family", /^Inter/);
    if (name === "Customs") {
      await expect(view.locator(".book-kicker")).toContainText("01 / 08");
      expect(await view.locator(".custom-art").evaluate(el => getComputedStyle(el,"::before").content)).toBe("none");
    }
    if (name === "Language") await expect(view.locator(".phrase-practice small")).toBeVisible();
  }
  await topic(page,"History");
  await page.getByRole("button",{name:"Original",exact:true}).click();
  await topic(page,"Essentials");
  await expect(page.locator(".handbook-view")).not.toHaveAttribute("data-edition");
});
