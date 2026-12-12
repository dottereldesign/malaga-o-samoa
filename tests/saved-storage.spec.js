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
  await page.route("**/assets/radio/o-au-na-ou-taoto.m4a", route => route.abort());
  await page.emulateMedia({reducedMotion: "reduce"});
  await page.goto("./");
  await page.locator(".logo-start").click();
  await page.getByRole("button", {name:"Continue without music"}).click();
  await enterGuide(page);
  await page.locator("#settings").click();
  await page.getByRole("button", {name:"Original maps"}).click();
  await page.getByRole("radio", {name:"Kingdom Hexes"}).check();
  await expect(page.locator("#app")).toHaveAttribute("data-map-style", "kingdom");
});

test("closing a tab during a queued save preserves earlier stops and permits a retry", async ({context}) => {
  await context.addInitScript(() => localStorage.setItem("sou-radio-enabled", "off"));
  const keeper = await context.newPage();
  await keeper.goto("./");
  await keeper.evaluate(() => {
    localStorage.setItem("malaga-saved", JSON.stringify(["apia"]));
    // A second tab holds the same lock the guide takes for a real save.
    return new Promise(acquired => {
      void navigator.locks.request("malaga-saved", () => new Promise(release => {
        window.releaseSaveLock = release;
        acquired();
      }));
    });
  });
  const tab = await context.newPage();
  await tab.goto("./");
  await enterGuide(tab);
  await findPlace(tab, "Lalomanu");
  await tab.locator("#card [data-save]").click();
  await expect.poll(() => keeper.evaluate(async () =>
    (await navigator.locks.query()).pending.some(lock => lock.name === "malaga-saved"))).toBe(true);
  await tab.close();
  await keeper.evaluate(() => window.releaseSaveLock());
  const stops = () => keeper.evaluate(() => JSON.parse(localStorage.getItem("malaga-saved")));
  expect(await stops()).toEqual(["apia"]);
  await enterGuide(keeper);
  await findPlace(keeper, "Lalomanu");
  await keeper.locator("#card [data-save]").click();
  await expect.poll(stops).toEqual(["apia", "lalomanu"]);
});

test("aborting a budget transaction keeps the draft and one retry commits it exactly once", async ({page}) => {
  await page.addInitScript(() => localStorage.setItem("sou-radio-enabled","off"));
  await page.goto("./");
  await enterGuide(page);
  const openBudget = async () => {
    await page.getByRole("button",{name:"Menu",exact:true}).click();
    await page.locator("#menu-sheet").getByRole("button",{name:"Trip Budget",exact:true}).click();
  };
  await openBudget();
  const expense = page.getByLabel("Expense",{exact:true});
  await expense.fill("Bus to ferry");
  await page.getByLabel("Planned (SAT)").fill("12.50");
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(...args) {
      const request = put.apply(this, args);
      if (this.name === "Trip Budget") {
        IDBObjectStore.prototype.put = put;
        this.transaction.abort();
      }
      return request;
    };
  });
  const submit = page.getByRole("button",{name:"Add expense"});
  await submit.click();
  await expect(page.locator(".trip-tool [role=status]")).toContainText("try again");
  await expect(expense).toHaveValue("Bus to ferry");
  await expect(page.locator(".trip-records article")).toHaveCount(0);
  await submit.click();
  await expect(page.locator(".trip-records article")).toHaveCount(1);
  await page.reload();
  await enterGuide(page);
  await openBudget();
  await expect(page.locator(".trip-records article")).toHaveCount(1);
  await expect(page.locator(".budget-totals")).toContainText("SAT 12.50");
});
