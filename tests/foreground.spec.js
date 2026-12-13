import {test,expect} from "@playwright/test";
import {enterGuide} from "./support/guide.js";
import {validEvent} from "../diagnostics/schema.js";

test("local command centre counts a failed asset once and discards interrupted click timings",async({page})=>{
  const sent=[];
  await page.route("**/__diagnostics/v1/events",route=>{
    const {events}=route.request().postDataJSON();
    sent.push(...events);
    return route.fulfill({json:{accepted:events.map(e=>e.id)}});
  });
  await page.addInitScript(()=>localStorage.setItem("sou-radio-enabled","off"));
  await page.goto("./");
  await enterGuide(page);
  await expect.poll(()=>sent.length,{timeout:20000}).toBeGreaterThan(0);
  const start=await page.evaluate(async()=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const start=Date.now();
    const img=document.createElement("img");
    img.src="data:image/png;base64,not-a-real-image";
    img.hidden=true;
    document.body.append(img);
    const button=document.querySelector("#toggle-map-tools");
    button.addEventListener("click",()=>document.dispatchEvent(new Event("freeze")),{once:true});
    return start;
  });
  await page.locator("#toggle-map-tools").click();
  await page.locator("#toggle-map-tools").click();
  const measured=()=>sent.filter(e=>e.at>=start&&e.screen==="map");
  await expect.poll(()=>measured().filter(e=>e.action==="input").length,{timeout:18000}).toBe(1);
  const errors=measured().filter(e=>e.fault==="asset");
  expect(errors).toHaveLength(1);
  expect(errors[0]).toMatchObject({asset:"image",action:"resource",build:expect.stringMatching(/^[a-f0-9]{16}$/)});
  expect(JSON.stringify(errors)).not.toContain("not-a-real-image");
  expect(measured().every(e=>validEvent(e))).toBe(true);
});
