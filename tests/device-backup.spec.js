import {expect,test} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {enterGuide} from "./support/guide.js";

async function openBackup(page) {
  await page.addInitScript(() => {
    localStorage.setItem("sou-radio-enabled","off");
    if (!localStorage.getItem("malaga-saved")) localStorage.setItem("malaga-saved",'["apia"]');
  });
  await page.goto("./");
  await enterGuide(page);
  await page.getByRole("button",{name:"Settings",exact:true}).click();
  const panel = page.locator("[data-device-backup]");
  const download = async () => {
    const result = page.waitForEvent("download");
    await panel.getByRole("button",{name:"Download backup"}).click();
    return JSON.parse(await readFile(await (await result).path(),"utf8"));
  };
  const upload = backup => panel.locator("input").setInputFiles({name:"guide.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))});
  const merge = () => panel.locator("[data-confirm]").click();
  return {panel,download,upload,merge};
}

test("device backup validates before merging and repeats v1 imports without duplicating records", async ({page}) => {
  const {panel,download,upload,merge} = await openBackup(page);
  const data = await download();
  expect(data.version).toBe(2);
  data.version = 1;
  data.tools["Packing List"] = data.tools["Packing List"].map(({title,checked}) => ({title,checked}));
  const base = data.tools["Packing List"].length;
  data.saved = ["lalomanu"];
  data.tools["Packing List"].push({title:"Custom item", checked:true});
  data.tools["Trip Budget"].push({title:"Lunch",planned:2500,actual:2300});
  await upload({...data,tools:{...data.tools,"Travel Journal":[{title:"Invalid",date:"2026-12-12",photo:"https://example.org/external"}]}});
  await expect(panel.getByRole("status")).toContainText("Choose a valid");
  await expect(panel.getByRole("button",{name:"Merge backup"})).toBeHidden();
  for (const count of [2,0]) {
    await upload(data);
    await merge();
    await expect(panel.getByRole("status")).toContainText("Added " + count + " trip entries.");
  }
  const result = await download();
  expect(result.saved).toEqual(["apia","lalomanu"]);
  expect(result.tools["Packing List"]).toHaveLength(base+1);
  expect(result.tools["Trip Budget"]).toEqual([{...data.tools["Trip Budget"][0],uid:expect.any(String)}]);
  data.tools["Packing List"][0].checked = true;
  data.tools["Trip Budget"][0].actual = 4800;
  await upload(data);
  await expect(panel.locator("select")).toHaveCount(2);
  await merge();
  expect((await download()).tools).toEqual(result.tools);
  await upload(data);
  await expect(panel.locator("select")).toHaveCount(2);
  for (const choice of await panel.locator("select").all()) await choice.selectOption("backup");
  await merge();
  const restored = await download();
  expect(restored.tools["Trip Budget"]).toEqual([{...data.tools["Trip Budget"][0],uid:result.tools["Trip Budget"][0].uid}]);
  expect(restored.tools["Packing List"][0].checked).toBe(true);
  expect(restored.tools["Packing List"]).toHaveLength(base+1);
});

test("v2 matches renamed records by identity, respects independent purchases and rejects stale approvals", async ({page}) => {
  const {panel,download,upload,merge} = await openBackup(page);
  const data = await download();
  const expenses = data.tools["Trip Budget"];
  const lunch = {title:"Lunch",planned:2500,actual:2300};
  expenses.push({...lunch,uid:"a".repeat(32)},{...lunch,uid:"a".repeat(32)});
  await upload(data);
  await expect(panel.getByRole("status")).toContainText("Choose a valid");
  expenses[1].uid = "b".repeat(32);
  await upload(data);
  await merge();
  expect((await download()).tools["Trip Budget"]).toEqual(expenses);
  expenses[1].title = "Dinner";
  expenses[1].actual = 2600;
  await upload(data);
  const choice = panel.locator("select");
  await expect(choice).toHaveValue("current");
  await choice.selectOption("backup");
  // A second tab commits between preview and confirmation.
  await page.evaluate(() => new Promise((resolve,reject) => {
    const request = indexedDB.open("malaga-trip-tools");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("Trip Budget","readwrite");
      const store = tx.objectStore("Trip Budget");
      const entries = store.getAll();
      entries.onsuccess = () => store.put({...entries.result[1],actual:3499});
      db.close();
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    };
  }));
  await merge();
  await expect(panel.getByRole("status")).toContainText("Your trip changed");
  await expect(choice).toHaveValue("current");
  await expect(panel.locator(".restore-preview")).toContainText("34.99");
  await choice.selectOption("backup");
  await merge();
  await expect(panel.getByRole("status")).toContainText("Updated 1");
  expect((await download()).tools["Trip Budget"]).toEqual(expenses);
  await upload(data);
  await expect(panel.locator(".restore-preview")).toContainText("0 to review");
  await merge();
  expect((await download()).tools["Trip Budget"]).toEqual(expenses);
});

test("a renamed starter matches its original pre-update packing slot before the first export", async ({page}) => {
  const {panel,download,upload,merge} = await openBackup(page);
  const data = await download();
  const originals = data.tools["Packing List"];
  await page.evaluate(items => new Promise((resolve,reject) => {
    const request = indexedDB.open("malaga-trip-tools");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("Packing List","readwrite");
      const store = tx.objectStore("Packing List");
      items.forEach(({title,checked}, i) => store.put({id:i+1, title, checked}));
      db.close();
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    };
  }), originals);
  // The titles no longer identify the defaults. One even has the title of
  // the next slot, which must not steal that slot by matching its text.
  originals[0].title = originals[1].title;
  originals[1].title = "Refillable flask";
  await upload(data);
  await expect(panel.locator(".restore-preview")).toContainText("0 new · 4 unchanged · 2 to review");
  const choices = panel.locator("select");
  await choices.first().selectOption("both");
  await choices.last().selectOption("backup");
  await merge();
  await expect(panel.getByRole("status")).toContainText("Updated 1");
  const packed = (await download()).tools["Packing List"];
  expect(packed).toHaveLength(7);
  expect(new Set(packed.map(row => row.uid)).size).toBe(7);
  expect(packed).toEqual(expect.arrayContaining(originals));
  expect(packed[0].title).toBe("Lavalava or village cover-up");
  await upload(data);
  await expect(panel.locator(".restore-preview")).toContainText("0 new · 6 unchanged · 0 to review");
});

test("a v2 merge recognises a pre-update database and a Saved retry commits the trip only once", async ({page}) => {
  const {panel,download,upload,merge} = await openBackup(page);
  const data = await download();
  const matching = {title:"Taxi",planned:2500,actual:3000};
  data.tools["Trip Budget"].push({...matching,uid:"c".repeat(32)},{...matching,uid:"d".repeat(32)});
  data.tools["Packing List"][0].checked = true;
  data.saved.push("piula");
  await page.evaluate(row => new Promise((resolve,reject) => {
    const request = indexedDB.open("malaga-trip-tools");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(["Trip Budget","Packing List"],"readwrite");
      tx.objectStore("Trip Budget").add(row);
      tx.objectStore("Packing List").put({id:1,title:"Lavalava or village cover-up",checked:false});
      db.close();
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    };
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key,value) {
      if (key === "malaga-saved") {
        Storage.prototype.setItem = set;
        throw new DOMException("Full", "QuotaExceededError");
      }
      return set.call(this,key,value);
    };
  }),matching);
  await upload(data);
  await expect(panel.locator(".restore-preview")).toContainText("1 new");
  await panel.locator("select").selectOption("both");
  await merge();
  await expect(panel.getByRole("status")).toContainText("Retry");
  await merge();
  await expect(panel.getByRole("status")).toContainText("Added 2");
  const result = await download();
  expect(result.saved).toEqual(data.saved);
  expect(result.tools["Trip Budget"]).toEqual(data.tools["Trip Budget"]);
  const packing = result.tools["Packing List"];
  expect(packing).toHaveLength(7);
  expect(new Set(packing.map(item => item.uid)).size).toBe(7);
  await upload(data);
  await expect(panel.locator(".restore-preview")).toContainText("0 new");
  await expect(panel.locator(".restore-preview")).toContainText("0 to review");
  await panel.locator("[data-cancel]").click();
  await page.locator("[data-settings-back]").click();
  await expect(page.locator(".settings-panel")).toBeHidden();
  await page.locator("#menu-button").click();
  await page.locator('#menu-sheet [data-tab="Packing List"]').click();
  // Only the imported starter is translatable. The identical personal
  // copy keeps its literal title, even though it occupies the first slot.
  const copies = page.locator(".pack-check").filter({hasText:"Lavalava or village cover-up"});
  await expect(copies).toHaveCount(2);
  await expect(copies.first().locator("[translate=no]")).toHaveCount(1);
  await expect(copies.last().locator("[translate=no]")).toHaveCount(0);
});
