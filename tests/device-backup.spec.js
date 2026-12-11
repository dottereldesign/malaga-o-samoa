import {expect,test} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {enterGuide} from "./support/guide.js";

test("device backup validates before merging and repeats without duplicating records", async ({page}) => {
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
  const data = await download();
  const base = data.tools["Packing List"].length;
  data.saved = ["lalomanu"];
  data.tools["Packing List"].push({title:"Custom item", checked:true});
  data.tools["Trip Budget"].push({title:"Lunch",planned:2500,actual:2300});
  const upload = backup => panel.locator("input").setInputFiles({name:"guide.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))});
  await upload({...data,tools:{...data.tools,"Travel Journal":[{title:"Invalid",date:"2026-12-12",photo:"https://example.org/external"}]}});
  await expect(panel.getByRole("status")).toContainText("Choose a valid");
  await expect(panel.getByRole("button",{name:"Merge backup"})).toBeHidden();
  for (const count of [2,0]) {
    await upload(data);
    await panel.getByRole("button",{name:"Merge backup"}).click();
    await expect(panel.getByRole("status")).toContainText("Added " + count + " trip entries.");
  }
  const result = await download();
  expect(result.saved).toEqual(["apia","lalomanu"]);
  expect(result.tools["Packing List"]).toHaveLength(base+1);
  expect(result.tools["Trip Budget"]).toEqual(data.tools["Trip Budget"]);
});
