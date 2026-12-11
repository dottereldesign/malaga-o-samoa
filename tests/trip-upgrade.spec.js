import {expect, test} from "@playwright/test";
import {enterGuide} from "./support/guide.js";

test("an open trip releases its storage lock when another tab upgrades", async ({page, context}) => {
  await context.addInitScript(() => localStorage.setItem("sou-radio-enabled","off"));
  await page.goto("./");
  await enterGuide(page);
  const openPacking = async () => {
    await page.getByRole("button",{name:"Menu",exact:true}).click();
    await page.locator("#menu-sheet").getByRole("button",{name:"Packing List",exact:true}).click();
  };
  await openPacking();
  await expect(page.getByLabel("Packing item")).toBeVisible();
  await page.getByLabel("Packing item").fill("Test tote");
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(...args) {
      const request = put.apply(this,args);
      if (this.name === "Packing List") { IDBObjectStore.prototype.put = put; this.transaction.abort(); }
      return request;
    };
  });
  await page.getByRole("button",{name:"Add item"}).click();
  await expect(page.locator(".trip-tool [role=status]")).toContainText("save on this device");
  await expect(page.getByRole("checkbox",{name:"Test tote"})).toHaveCount(0);
  await page.getByRole("button",{name:"Add item"}).click();
  await expect(page.getByRole("checkbox",{name:"Test tote"})).toHaveCount(1);
  const other = await context.newPage();
  await other.goto("./");
  await other.evaluate(() => new Promise((resolve,reject) => {
    const req = indexedDB.open("malaga-trip-tools", 2);
    req.onblocked = () => reject(Error("Old guide tab blocked a database upgrade"));
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {req.result.close(); resolve();};
  }));
  await openPacking();
  await expect(page.locator(".trip-tool [role=status]")).toHaveText("This trip was updated in another guide tab. Reopen the guide to continue.");
});
