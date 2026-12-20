import {test,expect} from "@playwright/test";
import {enterGuide,findPlace} from "./support/guide.js";

const key="malaga-map-renderer-v1";
test.beforeEach(async ({page})=>{
  test.setTimeout(150000);
  await page.addInitScript(()=>localStorage.setItem("sou-radio-enabled","off"));
});

test("Map studio ignores a retired renderer preference and keeps one ocean surface",async ({page})=>{
  await page.addInitScript(k=>localStorage.setItem(k,"gpu"),key);
  await page.goto("./");
  await enterGuide(page);
  await findPlace(page,"Lalomanu");
  await page.locator('[data-detail="story"]').click();
  await page.emulateMedia({reducedMotion:"no-preference"});
  const canvas=page.locator(".studio-motion canvas");
  await expect(canvas).toBeVisible({timeout:20000});
  // Lalomanu may be shown inside a numbered cluster at overview scale.
  const position=()=>page.locator("#map :is(.placepin,.map-cluster).chosen").boundingBox();
  const original=await position();
  await page.locator("#settings").click();
  await expect(page.locator(".map-rendering")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(canvas).toHaveCount(1);
  await expect(page.locator('[data-detail="story"]')).toHaveAttribute("aria-selected","true");
  expect(await position()).toEqual(original);
  await expect.poll(()=>canvas.evaluate(el=>el.__mapStats.seaDraws)).toBeGreaterThan(1);
  await expect.poll(()=>canvas.evaluate(el=>el.getContext("webgl").getError())).toBe(0);
});

test("Map studio works offline with reduced motion and falls back on context loss",async ({page,context})=>{
  await page.goto("./");
  await enterGuide(page);
  await page.evaluate(async k=>{localStorage.setItem(k,"gpu");await navigator.serviceWorker.ready},key);
  await page.waitForFunction(()=>navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await enterGuide(page);
  await expect(page.locator(".studio-motion canvas")).toHaveCount(0);
  await page.emulateMedia({reducedMotion:"no-preference"});
  const canvas=page.locator(".studio-motion canvas");
  await expect(canvas).toBeVisible();
  await findPlace(page,"Lalomanu");
  await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  const loss=await canvas.evaluate(el=>{
    const ext=el.getContext("webgl").getExtension("WEBGL_lose_context");
    ext?.loseContext();
    return !!ext;
  });
  if(loss){
    await expect(canvas).toHaveCount(0);
    await expect(page.locator(".leaflet-image-layer")).toBeVisible();
    await expect(page.locator(".studio-natural img")).toBeVisible();
    await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  }
});
