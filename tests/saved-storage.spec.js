import { test, expect } from "@playwright/test";
import { enterGuide, findPlace } from "./support/guide.js";

for (const fallback of [false, true]) {
test(`two open tabs preserve concurrent saves, removals and a reordered legacy list (${fallback ? "IndexedDB" : "Web Locks"})`, async ({ context }) => {
  await context.addInitScript(fallback => {
    if (fallback) Object.defineProperty(navigator, "locks", {value:undefined});
    localStorage.setItem("sou-radio-enabled", "off");
    if (!localStorage.getItem("malaga-saved")) localStorage.setItem("malaga-saved", '["apia","saleaula"]');
  }, fallback);
  const [a, b] = await Promise.all([context.newPage(), context.newPage()]);
  await Promise.all([a, b].map(async page => { await page.goto("./"); await enterGuide(page); }));
  await Promise.all([findPlace(a, "Lalomanu"), findPlace(b, "Piula")]);
  const save = page => page.locator("#card [data-save]");
  await Promise.all([save(a).click(), save(b).click()]);
  const read = () => a.evaluate(() => JSON.parse(localStorage.getItem("malaga-saved")));
  await expect.poll(async () => (await read()).sort()).toEqual(["apia", "lalomanu", "piula", "saleaula"]);
  await a.locator('#nav [data-tab="Saved"]').click();
  await a.getByRole("button", { name:"Reorder Saleaula Lava Field" }).click();
  await Promise.all([a.getByRole("button", { name:"Move up" }).click(), save(b).click()]);
  await expect.poll(read).toEqual(["saleaula", "apia", "lalomanu"]);
  await expect(a.locator(".saved-list li")).toHaveCount(3);
});
}

test("failed saves and unsaves retain the durable card state", async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem("sou-radio-enabled", "off");
    if (!localStorage.getItem("malaga-saved")) localStorage.setItem("malaga-saved", '["apia","saleaula"]');
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === "malaga-saved") throw new DOMException("test quota", "QuotaExceededError");
      return write.call(this, key, value);
    };
  });
  await page.goto("./");
  await enterGuide(page);
  for (const [place, pressed] of [["Lalomanu","false"], ["Apia","true"]]) {
    await findPlace(page, place);
    const button = page.locator("#card [data-save]");
    await button.click();
    await expect(page.locator("#saved-feedback")).toContainText("try again");
    await expect(button).toHaveAttribute("aria-pressed", pressed);
  }
  await page.locator('#nav [data-tab="Saved"]').click();
  await page.getByRole("button", {name:"Reorder Saleaula Lava Field"}).click();
  await page.getByRole("button", {name:"Move up"}).click();
  await expect(page.locator(".saved-list li").first()).toHaveAttribute("data-id", "apia");
  await page.reload();
  await enterGuide(page);
  await page.locator('#nav [data-tab="Saved"]').click();
  await expect(page.locator(".saved-list li").first()).toHaveAttribute("data-id", "apia");
  expect(await page.evaluate(() => localStorage.getItem("malaga-saved"))).toBe('["apia","saleaula"]');
});

test("denied storage leaves the guide and appearance preferences usable", async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() { throw new DOMException("test denial", "SecurityError"); },
    });
  });
  await page.route("https://w.soundcloud.com/player/api.js", route => route.abort());
  await page.emulateMedia({reducedMotion: "reduce"});
  await page.goto("./");
  await page.locator(".logo-start").click();
  await page.getByRole("button", {name:"Continue without music"}).click();
  await enterGuide(page);
  await page.locator("#settings").click();
  await page.getByRole("radio", {name:"Kingdom Hexes"}).check();
  await expect(page.locator("#app")).toHaveAttribute("data-map-style", "kingdom");
});
