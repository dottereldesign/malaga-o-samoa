import {test,expect} from "@playwright/test";
import {enterGuide,findPlace} from "./support/guide.js";

const key="malaga-map-renderer-v1";
const active=(page,value)=>expect(page.locator("html")).toHaveAttribute("data-map-active",value,{timeout:20000});
async function choose(page,mode) {
  await page.locator("#settings").click();
  await page.locator('.map-rendering input[value="'+mode+'"]').check();
  await page.keyboard.press("Escape");
}

test.beforeEach(async ({page})=>{
  test.setTimeout(150000);
  await page.addInitScript(()=>localStorage.setItem("sou-radio-enabled","off"));
});

test("renderer settings preserve the map, selection, card and one active surface",async ({page})=>{
  await page.goto("./");
  await enterGuide(page);
  await findPlace(page,"Lalomanu");
  await page.locator('[data-detail="story"]').click();
  await active(page,"classic");
  await page.emulateMedia({reducedMotion:"no-preference"});
  const canvas=page.locator(".studio-motion canvas");
  await expect(canvas).toBeVisible({timeout:20000});
  // Lalomanu may be shown inside a numbered cluster at overview scale.
  const position=()=>page.locator("#map :is(.placepin,.map-cluster).chosen").boundingBox();
  const original=await position();
  for(const mode of ["gpu","classic","gpu"]){
    await choose(page,mode);
    await active(page,mode);
    await expect(canvas).toHaveCount(1);
    if(mode==="gpu") expect(await canvas.evaluate(el=>el.__mapStats)).toMatchObject({weatherBytes:0,weatherUploads:0});
    await expect(page.locator(".gpu-surface")).toHaveCount(mode==="gpu"?1:0);
    await expect(page.locator('[data-detail="story"]')).toHaveAttribute("aria-selected","true");
    expect(await position()).toEqual(original);
    expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe(mode);
    await expect.poll(()=>canvas.evaluate(el=>el.getContext("webgl").getError())).toBe(0);
  }
  await expect.poll(()=>canvas.evaluate(el=>el.__mapStats.composites)).toBeGreaterThan(1);
  await page.locator('#nav [data-tab="Saved"]').click();
  await choose(page,"classic");
  await page.locator('#nav [data-tab="Map"]').click();
  await active(page,"classic");
  await expect(page.locator(".studio-natural canvas")).toBeVisible();
});

test("experimental map keeps animating after an interrupted crossing without reuploading art",async ({page})=>{
  await page.addInitScript(k=>{
    localStorage.setItem(k,"gpu");
    localStorage.setItem("malaga-map-weather-v1",JSON.stringify({scene:"overcast",live:false,enabled:true}));
  },key);
  await page.goto("./");
  await enterGuide(page);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await active(page,"gpu");
  await expect(page.locator(".weather-layer")).toHaveAttribute("data-composited","");
  const canvas=page.locator(".gpu-surface canvas");
  const stats=()=>canvas.evaluate(el=>el.__mapStats);
  const initial=await stats();
  // Interrupt from the next display frame, even on a slow software GPU.
  await page.evaluate(async()=>{
    document.querySelector('[data-island="Savaiʻi"]').click();
    await new Promise(resolve=>requestAnimationFrame(resolve));
    document.querySelector('[data-island="Upolu"]').click();
  });
  await expect(page.locator("#atlas")).not.toHaveAttribute("data-map-busy","");
  const settled=await stats();
  await expect.poll(async()=>(await stats()).composites).toBeGreaterThan(settled.composites);
  expect(await stats()).toMatchObject({uploads:initial.uploads,weatherUploads:initial.weatherUploads});
  expect(await canvas.evaluate(el=>el.getContext("webgl").getError())).toBe(0);
});

test("experimental renderer loads again offline, honours reduced motion and recovers from context loss",async ({page,context})=>{
  await page.goto("./");
  await enterGuide(page);
  await page.evaluate(async k=>{localStorage.setItem(k,"gpu");await navigator.serviceWorker.ready},key);
  await page.waitForFunction(()=>navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await enterGuide(page);
  await active(page,"classic");
  await page.emulateMedia({reducedMotion:"no-preference"});
  await active(page,"gpu");
  const canvas=page.locator(".gpu-surface canvas");
  await expect(canvas).toBeVisible();
  await findPlace(page,"Lalomanu");
  await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  const loss=await canvas.evaluate(el=>{
    const ext=el.getContext("webgl").getExtension("WEBGL_lose_context");
    ext?.loseContext();
    return !!ext;
  });
  if(loss){
    await active(page,"classic");
    await expect(page.locator(".leaflet-image-layer")).toBeVisible();
    await expect(page.locator(".studio-natural img")).toBeVisible();
    await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  }
});

test("failed experimental import keeps Classic interactive",async ({browser})=>{
  const page=await browser.newPage({serviceWorkers:"block",viewport:{width:390,height:844}});
  try {
    await page.route("**/gpu-map-*.js",route=>route.abort());
    await page.goto("./");
    await enterGuide(page);
    await page.emulateMedia({reducedMotion:"no-preference"});
    await choose(page,"gpu");
    await expect(page.locator("html")).toHaveAttribute("data-map-pipeline","classic",{timeout:20000});
    await active(page,"classic");
    await expect(page.locator(".studio-natural canvas")).toBeVisible();
    await findPlace(page,"Lalomanu");
    await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  } finally { await page.close(); }
});
