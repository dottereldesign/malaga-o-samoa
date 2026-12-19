import {test,expect} from "@playwright/test";
import {enterGuide} from "./support/guide.js";

test.use({serviceWorkers:"block"});
test.beforeEach(async ({page,browserName})=>{
  test.skip(browserName!=="chromium","Software WebGL reference");
  test.setTimeout(120000);
  await page.addInitScript(()=>{
    localStorage.setItem("sou-radio-enabled","off");
    localStorage.setItem("malaga-map-renderer-v1","gpu");
    localStorage.setItem("malaga-map-weather-v1",JSON.stringify({scene:"storm",live:false,enabled:true}));
  });
});

async function start(page) {
  await page.goto("./");
  await enterGuide(page);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await expect(page.locator("html")).toHaveAttribute("data-map-active","gpu",{timeout:20000});
}

test("Experimental weather shares presets and tuning with a single GPU surface",async ({page})=>{
  await start(page);
  const layer=page.locator(".weather-layer");
  await expect(layer).toHaveAttribute("data-composited","",{timeout:15000});
  await expect(layer).toBeHidden();
  await page.locator(".weather-open").click();
  const modes=new Set();
  for(let i=0;i<10;i++){
    modes.add(await layer.getAttribute("data-mood"));
    await page.getByRole("button",{name:"Next weather",exact:true}).click();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await expect(layer).toHaveAttribute("data-composited","");
  }
  expect(modes.size).toEqual(10);
  await page.getByRole("button",{name:"Conditions",exact:true}).click();
  await page.locator("#weather-4").fill("0");
  await page.locator("#weather-0").fill("65");
  await page.locator(".sky-done").click();
  const canvas=page.locator(".gpu-surface canvas");
  await expect(canvas).toHaveCount(1);
  expect(await canvas.evaluate(el=>el.getContext("webgl").getError())).toBe(0);
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(layer).toBeVisible();
  await page.locator(".weather-open").click();
  await page.getByRole("button",{name:"Conditions",exact:true}).click();
  await expect(page.locator("#weather-0")).toHaveValue("65");
  await expect(page.locator("#weather-4")).toBeDisabled();
});

test("Missing optional cloud texture leaves CSS weather usable over the GPU ocean",async ({page})=>{
  await page.route("**/atmosphere/sunlit-cumulus.webp",route=>route.abort());
  await start(page);
  await expect(page.locator(".weather-layer")).toBeVisible();
  await expect(page.locator(".sky-rain")).toBeVisible();
  await page.locator(".weather-open").click();
  await page.getByRole("button",{name:"Conditions",exact:true}).click();
  await page.locator("#weather-3").fill("0");
  await expect(page.locator(".sky-rain")).toBeHidden();
  await expect(page.locator(".gpu-surface canvas")).toBeVisible();
});

test("Experimental weather frees textures when switched off and resumes without duplicate surfaces",async ({page})=>{
  await start(page);
  const canvas=page.locator(".gpu-surface canvas");
  const layer=page.locator(".weather-layer");
  const stats=()=>canvas.evaluate(el=>el.__mapStats);
  await expect.poll(async()=>(await stats()).weatherBytes).toBeGreaterThan(0);
  await page.locator(".weather-open").click();
  await page.locator("#weather-enabled").uncheck();
  await expect.poll(async()=>(await stats()).weatherBytes).toBe(0);
  await expect(layer).not.toHaveAttribute("data-composited","");
  await expect(layer).toBeHidden();
  await page.locator("#weather-enabled").check();
  await expect(layer).toHaveAttribute("data-composited","");
  await expect(canvas).toHaveCount(1);
  await expect.poll(async()=>(await stats()).weatherBytes).toBeGreaterThan(0);
  expect(await canvas.evaluate(el=>el.getContext("webgl").getError())).toBe(0);
});
