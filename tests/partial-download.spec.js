import {test, expect} from "@playwright/test";
import {enterGuide, findPlace} from "./support/guide.js";

test("an interrupted artwork download leaves Saved and place stories usable offline", async ({page, context}) => {
  await context.addInitScript(() => localStorage.setItem("sou-radio-enabled", "off"));
  await context.route("**/assets/places/**", route => route.abort("internetdisconnected"));
  await page.goto("./");
  await enterGuide(page);
  await findPlace(page,"Saleaula Lava Field");
  const card = page.locator("#card");
  await card.getByRole("button",{name:"Save",exact:true}).click();
  await expect(card.getByRole("button",{name:"Saved",exact:true})).toBeVisible();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const health = await page.evaluate(() => new Promise(resolve => {
    const channel = new MessageChannel();
    channel.port1.onmessage = event => { channel.port1.close(); resolve(event.data); };
    navigator.serviceWorker.controller.postMessage({type:"offline-retry"},[channel.port2]);
  }));
  expect(health.coreReady).toBe(true);
  expect(health.state).toBe("partial");
  expect(health.packs.core.cachedBytes).toBe(health.packs.core.bytes);
  expect(health.packs.art.cachedBytes).toBeLessThan(health.packs.art.bytes);
  await context.setOffline(true);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await enterGuide(page);
  await page.getByRole("button",{name:"Saved",exact:true}).click();
  await page.locator("#page").getByText("Saleaula Lava Field",{exact:true}).click();
  await card.getByRole("button",{name:"Read story"}).click();
  await expect(page.getByRole("dialog")).toContainText("Matavanu");
});
