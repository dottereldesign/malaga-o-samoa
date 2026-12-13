import {expect, test} from "@playwright/test";
import {enterGuide,findPlace} from "./support/guide.js";

test.beforeEach(async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(() => localStorage.setItem("sou-radio-enabled","off"));
});

const selection = page => page.locator(".studio-current").evaluateAll(buttons => buttons.map(button => button.title));
const controls = (page,key) => page.locator('.studio-pager[data-layer="'+key+'"] button');
const collection = (page,index) => page.locator(".studio-collections button").nth(index);

async function waitForMap(page) {
  await page.waitForFunction(() => {
    const surfaces = document.querySelectorAll(".studio-surface");
    const images = [...document.querySelectorAll("#map .leaflet-image-layer, .studio-surface img")];
    const image = document.querySelector(".tour-map-camera img");
    return surfaces.length === 1 && images.length > 1 &&
      images.every(img => img.complete && img.naturalWidth > 0) &&
      (!image || image.src === document.querySelector("#map .leaflet-image-layer").src);
  });
}

async function selectFirstLight(page) {
  await page.locator(".studio-looks").click();
  await collection(page,0).click();
  await page.locator(".studio-grid button").first().click();
  await waitForMap(page);
}

test("Map studio starts with Reef break, Rainforest and Charred oak and respects saved layers", async ({page}) => {
  await page.goto("./");
  await expect(page.locator(".tour-map-camera img")).toHaveAttribute("src",/land\/rainforest\.webp$/);
  await enterGuide(page);
  await waitForMap(page);
  expect(await selection(page)).toEqual(["Reef break","Rainforest","Charred oak"]);
  await expect(page.locator(".studio-current span")).toHaveText(["23 / 30","11 / 20","38 / 40"]);
  await expect(page.locator(".studio-natural img")).toHaveAttribute("src",/ocean\/surf\.webp$/);
  await expect(page.locator("#map .leaflet-image-layer")).toHaveAttribute("src",/land\/rainforest\.webp$/);
  await expect(page.locator("#app")).toHaveAttribute("data-pins","pin-sign-charcoal");
  await page.locator(".wave-open").click();
  const values = () => page.locator("#wave-editor input").evaluateAll(inputs=>inputs.map(el=>el.valueAsNumber));
  expect(await values()).toEqual([20,95,90,200,50]);
  await page.locator("#wave-density").fill("145");
  await page.locator(".wave-reset").click();
  expect(await values()).toEqual([20,95,90,200,50]);
  await page.locator(".wave-done").click();
  await controls(page,"pins").last().click();
  await page.reload();
  await enterGuide(page);
  expect(await selection(page)).toEqual(["Reef break","Rainforest","Coir loop"]);
});

test("Map preview hides only design tools and keeps the same view and effects", async ({page}) => {
  await page.goto("./");
  await enterGuide(page);
  await waitForMap(page);
  const eye=page.locator("#toggle-map-tools");
  const land=page.locator("#map .leaflet-image-layer");
  const before=await land.boundingBox();
  const mix=await selection(page);
  const tools=page.locator(".studio-toolbar,.camera-open,.weather-open,.wave-open,.studio-looks");
  await expect(tools).toHaveCount(5);
  await expect(eye).toHaveAccessibleName("Hide map design controls");
  expect((await eye.boundingBox()).y).toBeLessThan((await page.locator("#activity-filter").boundingBox()).y);
  await eye.click();
  await expect(eye).toHaveAccessibleName("Show map design controls");
  for (const tool of await tools.all()) await expect(tool).toBeHidden();
  for (const selector of ["#activity-filter","#locate","#islands",".weather-layer",".studio-surface"]) {
    await expect(page.locator(selector)).toBeVisible();
  }
  expect(await land.boundingBox()).toEqual(before);
  await eye.click();
  for (const tool of await tools.all()) await expect(tool).toBeVisible();
  expect(await selection(page)).toEqual(mix);
  expect(await land.boundingBox()).toEqual(before);
});

test("Camera profiles start on Silk, remember individual edits and zoom under the pointer",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("malaga-studio-ocean","sea-reef"));
  await page.goto("./");
  await enterGuide(page);
  const open=page.locator(".camera-open");
  const editor=page.locator("#camera-editor");
  const name=editor.locator("strong");
  const values=()=>editor.locator("input").evaluateAll(inputs=>inputs.map(el=>el.valueAsNumber));
  const next=editor.getByRole("button",{name:"Next camera profile"});
  expect((await open.boundingBox()).y).toBeLessThan((await page.locator(".weather-open").boundingBox()).y);
  await open.click();
  await expect(name).toHaveText("Silk");
  await expect(editor.locator("#camera-2")).toBeDisabled();
  await page.emulateMedia({reducedMotion:"no-preference"});
  for(const profile of ["Drift","Cinematic","Original","Precision","Silk"]) {
    await next.click();
    await expect(name).toHaveText(profile);
  }
  const land=page.locator("#map .leaflet-image-layer");
  const start=await land.boundingBox();
  const frame=await page.locator("#atlas").boundingBox();
  const x=frame.x+frame.width*.6,y=frame.y+185;
  await page.mouse.move(x,y);
  await page.mouse.wheel(0,-100);
  await expect.poll(async()=> (await land.boundingBox()).width).toBeGreaterThan(start.width);
  await expect(page.locator("#atlas[data-camera-moving]")).toHaveCount(0);
  const after=await land.boundingBox();
  expect((x-after.x)/after.width).toBeCloseTo((x-start.x)/start.width,2);
  expect((y-after.y)/after.height).toBeCloseTo((y-start.y)/start.height,2);
  await next.click();
  const initial=await values();
  const edits=[120,125,350,75];
  for(const [i,v] of edits.entries()) await editor.locator("#camera-"+i).fill(String(v));
  await page.reload();
  await enterGuide(page);
  await open.click();
  await expect(name).toHaveText("Drift");
  expect(await values()).toEqual(edits);
  await editor.locator(".camera-reset").click();
  expect(await values()).toEqual(initial);
  await editor.getByRole("button",{name:"Previous camera profile"}).click();
  expect(await values()).toEqual([100,100,300,55]);
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
});

test("Clouds expand as they fade and return to their original size on zoom out", async ({page}) => {
  await page.addInitScript(()=>localStorage.setItem("malaga-map-weather-v1",JSON.stringify({scene:"trade",live:false})));
  await page.goto("./");
  await enterGuide(page);
  await page.emulateMedia({reducedMotion:"no-preference"});
  const clouds = page.locator(".sky-clouds");
  const scale = () => clouds.locator("i").first().evaluate(el=>Number(getComputedStyle(el,"::before").scale));
  const opacity = () => clouds.evaluate(el=>Number(getComputedStyle(el).opacity));
  const full = await opacity();
  expect(await scale()).toBe(1);
  await page.locator("#atlas").hover();
  await page.mouse.wheel(0,-75);
  await expect.poll(scale).toBeGreaterThan(1);
  await page.locator(".leaflet-zoom-anim").waitFor({state:"detached"});
  expect(await opacity()).toBeLessThan(full);
  expect(await opacity()).toBeGreaterThan(0);
  await page.mouse.wheel(0,1400);
  await expect.poll(scale).toBe(1);
  await expect.poll(opacity).toBeCloseTo(full,3);
});

test("Map studio lets an open card pan up and keeps the zoom anchor at the widest view", async ({page}) => {
  await page.addInitScript(()=>localStorage.setItem("malaga-map-weather-v1",JSON.stringify({scene:"trade",live:false})));
  await page.goto("./");
  await enterGuide(page);
  const land = page.locator("#map .leaflet-image-layer");
  const clouds = page.locator(".sky-clouds");
  const opacity = () => clouds.evaluate(el=>Number(getComputedStyle(el).opacity));
  const aligned = async () => {
    await expect.poll(async()=>clouds.boundingBox()).toEqual(await land.boundingBox());
  };
  await aligned();
  await findPlace(page,"Lalomanu");
  const frame = page.locator("#atlas");
  const area = await frame.boundingBox();
  const center = [area.x+area.width/2,area.y+area.height/2];
  const full = await opacity();
  expect(full).toBeGreaterThan(0);
  await page.mouse.move(...center);
  await page.mouse.wheel(0,-75);
  await expect.poll(async () => (await land.boundingBox()).width).toBeGreaterThan(920);
  await page.locator(".leaflet-zoom-anim").waitFor({state:"detached"});
  const before = await land.boundingBox();
  expect(await opacity()).toBeLessThan(full);
  expect(await opacity()).toBeGreaterThan(0);
  await aligned();
  const bank = clouds.locator("i").nth(1);
  const initialBank = await bank.boundingBox();
  expect(initialBank.y+initialBank.height).toBeGreaterThan(before.y+before.height);
  await expect(clouds).toHaveCSS("overflow","visible");
  await page.mouse.move(85,area.y+area.height-80);
  await page.mouse.down();
  await page.mouse.move(85,area.y+area.height-190,{steps:8});
  await page.waitForTimeout(180);
  await page.mouse.up();
  await page.waitForTimeout(380);
  const after = await land.boundingBox();
  expect(after.y).toBeLessThan(before.y-95);
  expect((await bank.boundingBox()).y-initialBank.y).toBeCloseTo(after.y-before.y,0);
  await page.mouse.move(...center);
  await page.mouse.wheel(0,1400);
  await expect.poll(async () => (await land.boundingBox()).width).toBeLessThan(405);
  await page.locator(".leaflet-zoom-anim").waitFor({state:"detached"});
  // Allow time for any unwanted second pan after the wheel zoom finishes.
  await page.waitForTimeout(450);
  const overview = await land.boundingBox();
  expect(await opacity()).toBeCloseTo(full,3);
  await aligned();
  expect(overview.width).toBeGreaterThan(360);
  const ratio=overview.width/after.width;
  expect(Math.abs(overview.x-center[0]-(after.x-center[0])*ratio)).toBeLessThan(3);
  expect(Math.abs(overview.y-center[1]-(after.y-center[1])*ratio)).toBeLessThan(3);
  await page.mouse.wheel(0,1400);
  await page.waitForTimeout(200);
  expect(await land.boundingBox()).toEqual(overview);
  await expect(page.locator("#card")).toBeVisible();
  await page.mouse.wheel(0,-1500);
  await expect.poll(opacity).toBe(0);
});

test("Map studio slides only the place content, with keyboard navigation and no dialogs", async ({page}) => {
  await page.goto("./");
  await enterGuide(page);
  await findPlace(page,"Papapapaitai Falls");
  const tabs = page.locator("#card [role=tab]");
  const card = page.locator("#card");
  const panel = page.getByRole("tabpanel");
  await expect(tabs).toHaveText(["Details","Story","Info"]);
  await expect(card.locator("#panel-details h2")).toHaveText("Papapapaitai Falls");
  await expect(card.locator(".card-reading > p:first-child")).toHaveCount(2);
  await expect(card.locator(".card-reading > p:last-child")).toHaveCount(2);
  await expect(card.locator("#panel-story > p:last-child")).toContainText("Tiavi Falls");
  await expect(panel).toContainText("Tiavi highlands");
  const initial = await card.boundingBox();
  const row = await page.locator(".card-tabs").boundingBox();
  await page.emulateMedia({reducedMotion:"no-preference"});
  // Inspect on the click frame before a slow graphics device can finish the slide.
  expect(await tabs.nth(1).evaluate(tab=>{
    tab.click();
    tab.focus();
    return [...document.querySelectorAll(".card-panel")].filter(el=>el.getAnimations().length).length;
  })).toBe(2);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(panel).toHaveId("panel-story");
  await page.keyboard.press("ArrowRight");
  await expect(panel).toHaveId("panel-visit");
  const directions = panel.getByRole("link",{name:/Google Maps directions/});
  await expect(directions).toHaveAttribute("target","_blank");
  const route = new URL(await directions.getAttribute("href"));
  expect(route.searchParams.get("destination")).toBe("-13.957,-171.782");
  expect(route.searchParams.get("origin")).toBe("-13.829,-171.752");
  await expect(tabs.last()).toBeFocused();
  expect(await card.boundingBox()).toEqual(initial);
  expect(await page.locator(".card-tabs").boundingBox()).toEqual(row);
  await page.keyboard.press("Home");
  await expect(panel).toContainText("Tiavi highlands");
  await expect(card.locator("[data-save]")).toBeVisible();
  for (const [from,to] of [[0,1],[1,0],[0,2],[2,1],[1,2],[2,0]]) {
    const frames = await tabs.evaluateAll((buttons,[from,to])=>{
      buttons[to].click();
      const slide = i => document.getElementById(buttons[i].getAttribute("aria-controls"))
        .getAnimations()[0].effect.getKeyframes();
      return [slide(from).at(-1).transform,slide(to)[0].transform];
    },[from,to]);
    expect(frames).toEqual(to > from
      ? ["translateX(-100%)","translateX(100%)"]
      : ["translateX(100%)","translateX(-100%)"]);
  }
  await page.emulateMedia({reducedMotion:"reduce"});
  await tabs.last().click();
  expect(await card.locator(".card-panel").evaluateAll(nodes=>nodes.every(el=>!el.getAnimations().length))).toBe(true);
});

test("Map studio follows card swipes, snaps back and allows vertical reading", async ({page,browserName}) => {
  test.skip(browserName!=="chromium","Touch injection uses CDP");
  await page.goto("./");
  await enterGuide(page);
  await findPlace(page,"Papapapaitai Falls");
  await page.emulateMedia({reducedMotion:"no-preference"});
  const box = await page.locator(".card-pages").boundingBox();
  const touch = await page.context().newCDPSession(page);
  const send = (type,x=0,y=0) => touch.send("Input.dispatchTouchEvent", {
    type, touchPoints: type==="touchEnd" ? [] : [{id:1,x:box.x+box.width/2+x,y:box.y+box.height*.65+y}],
  });
  const active = page.locator("#card [aria-selected=true]");
  async function swipe(dx,expected) {
    const line = () => page.locator(".card-tabs").evaluate(el=>{
      const style=getComputedStyle(el,"::before");
      return new DOMMatrix(style.transform).m41/parseFloat(style.width);
    });
    const from = await line();
    await send("touchStart");
    await send("touchMove",dx);
    if (expected==="Story" && dx<0) {
      await expect.poll(async()=>Math.round((await page.locator("#panel-details").boundingBox()).x-box.x)).toBe(dx);
      expect(await line()).toBeCloseTo(from-dx/box.width,2);
      expect((await page.locator("#panel-story").boundingBox()).x).toBeCloseTo(box.x+box.width+dx,0);
    }
    await send("touchEnd");
    await expect(active).toHaveText(expected);
    await expect.poll(line).toBeCloseTo(["Details","Story","Info"].indexOf(expected),2);
    await expect.poll(()=>page.locator(".card-pages").evaluate(el=>el.getAnimations({subtree:true}).length)).toBe(0);
  }
  await swipe(120,"Details");
  await swipe(-18,"Details");
  await swipe(-130,"Story");
  const story = page.locator("#panel-story");
  await story.evaluate(el=>el.querySelector("p").style.minHeight="600px");
  await send("touchStart");
  for(let i=1;i<=6;i++) await send("touchMove",i,-15*i);
  await send("touchEnd");
  await expect.poll(()=>story.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  await expect(active).toHaveText("Story");
  await swipe(-130,"Info");
  await swipe(-120,"Info");
  await swipe(130,"Story");
  await swipe(130,"Details");
});

test("Map studio slides one island highlight independently of the marker style", async ({page}) => {
  await page.goto("./");
  await enterGuide(page);
  const board = page.locator("#islands");
  const buttons = board.locator("button");
  await expect(buttons).toHaveCount(2);
  await expect(board).toHaveCSS("background-color","rgb(255, 255, 255)");
  const offset = () => board.evaluate(el=>new DOMMatrix(getComputedStyle(el,"::before").transform).m41);
  const width = (await buttons.first().boundingBox()).width;
  expect(await offset()).toBeCloseTo(width,1);
  await controls(page,"pins").last().click();
  await expect(board).toHaveCSS("background-image","none");
  await page.emulateMedia({reducedMotion:"no-preference"});
  await buttons.first().click();
  await expect(buttons.first()).toHaveAttribute("aria-pressed","true");
  await expect.poll(offset).toBe(0);
  await page.emulateMedia({reducedMotion:"reduce"});
  await buttons.last().click();
  expect(await offset()).toBeCloseTo(width,1);
});

test("Map studio cycles three independent layers, preserving a selected place and camera", async ({page}) => {
  test.setTimeout(90000);
  await page.goto("./");
  await enterGuide(page);
  await selectFirstLight(page);
  const firstLight = ["Sunwake","Sunlit canopy","Ivory drop"];
  expect(await selection(page)).toEqual(firstLight);
  await expect(page.locator(".studio-glints i").first()).toHaveCSS("animation-name","none");
  await expect(page.locator(".studio-sky")).toBeHidden();
  await page.emulateMedia({reducedMotion:"no-preference"});
  await expect(page.locator(".studio-sky")).toBeVisible();
  await expect(page.locator(".studio-glints i").first()).toHaveCSS("animation-name","studio-light");
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.locator('.placepin[title="Piula Cave Pool"]').click();
  const pin = page.locator("#map .placepin.chosen");
  const position = await pin.boundingBox();
  const cluster = page.locator("#map .map-cluster").first();
  const pins = new Set(), actions = new Set(), clusters = new Set();
  for (const [i,key] of ["ocean","land","pins"].entries()) {
    const items = new Set();
    const arrows = controls(page,key);
    const total = {ocean:30,land:20,pins:40}[key];
    for (let step = 0; step < total; step++) {
      await arrows.last().click();
      const selected = await selection(page);
      items.add(selected[i]);
      selected[i] = firstLight[i];
      expect(selected).toEqual(firstLight);
      if (key === "pins") {
        pins.add(await pin.innerHTML());
        actions.add(await page.locator("#activity-filter").innerHTML());
        clusters.add(await cluster.evaluate(el => getComputedStyle(el.querySelector(".cluster-face")).getPropertyValue("--disc")));
      }
    }
    expect(items.size).toBe(total);
    expect(await selection(page)).toEqual(firstLight);
    await arrows.first().click();
    await expect(arrows.nth(1)).toContainText(total + " / " + total);
    await arrows.last().click();
  }
  expect([pins.size,actions.size,clusters.size]).toEqual([40,40,40]);
  await waitForMap(page);
  expect(await pin.boundingBox()).toEqual(position);
  await expect(page.locator("#card h2")).toHaveText("Piula Cave Pool");
  await expect(page.locator(".map-label")).toBeVisible();
  await expect(page.locator("#map .leaflet-image-layer")).toHaveCount(1);
});

test.describe("incomplete map pack", () => {
  test.use({serviceWorkers:"block"});
  test("Map studio keeps core artwork when optional styles cannot download", async ({page}) => {
    await page.route("**/map-studio/land/paper.webp", route => route.abort());
    await page.route("**/map-studio/ocean/pearl.webp", route => route.abort());
    await page.route("**/map-studio/ocean/midnight.webp", route => route.abort());
    await page.goto("./");
    await enterGuide(page);
    await selectFirstLight(page);
    await controls(page,"land").last().click();
    await expect(page.locator(".studio-feedback")).toHaveText("Style unavailable");
    await controls(page,"ocean").last().click();
    await expect(page.locator(".studio-feedback")).toHaveText("Style unavailable");
    await waitForMap(page);
    await expect(page.locator("#map .leaflet-image-layer")).toHaveAttribute("src",/canopy.webp$/);
    await expect(page.locator(".studio-surface img").first()).toHaveAttribute("src",/sunwake.webp$/);
    await controls(page,"land").last().click();
    await controls(page,"ocean").last().click();
    await waitForMap(page);
    await expect(page.locator("#map .leaflet-image-layer")).toHaveAttribute("src",/prism.webp$/);
    await expect(page.locator(".studio-surface img").first()).toHaveAttribute("src",/bloom.webp$/);
    await controls(page,"ocean").nth(1).click();
    await collection(page,1).click();
    await page.locator(".studio-grid button").last().click();
    await expect(page.locator(".studio-feedback")).toHaveText("Style unavailable");
    await waitForMap(page);
    await expect(page.locator(".studio-natural img")).toHaveAttribute("src",/sunwake.webp$/);
    await controls(page,"ocean").first().click();
    await waitForMap(page);
    await expect(page.locator(".studio-natural img")).toHaveAttribute("src",/twilight.webp$/);
  });
});

test("Map studio uses one continuous natural sea through zoom, pan and resize", async ({page}) => {
  const failures = [];
  page.on("pageerror", error => failures.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("malaga-studio-ocean","sea-pacific");
    localStorage.setItem("malaga-studio-land","land-rainforest");
    localStorage.setItem("malaga-studio-pins","pin-habitat");
  });
  await page.goto("./");
  await enterGuide(page);
  await waitForMap(page);
  const alignment = () => page.evaluate(() => {
    const land = document.querySelector("#map .leaflet-image-layer").getBoundingClientRect();
    const water = document.querySelector(".studio-natural img").getBoundingClientRect();
    // Compare the actual wave image, including its CSS crop and transform.
    return Math.max(
      Math.abs(water.left + water.width/2 - land.left - land.width/2),
      Math.abs(water.top + water.height/2 - land.top - land.height/2),
      Math.abs(water.width - land.width*1.25),
      Math.abs(water.height - land.height*3.125),
    );
  });
  const checkSurface = async () => {
    await expect(page.locator(".studio-surface")).toHaveCount(1);
    await expect(page.locator(".studio-natural.ready img")).toBeVisible();
    await expect.poll(() => page.evaluate(() => {
      const frame = document.getElementById("map").getBoundingClientRect();
      const surface = document.querySelector(".studio-natural");
      const sea = surface.getBoundingClientRect();
      const outer = getComputedStyle(surface,"::before");
      const dx = (parseFloat(outer.width) - sea.width) / 2;
      const dy = (parseFloat(outer.height) - sea.height) / 2;
      return outer.visibility === "visible" && outer.backgroundRepeat === "no-repeat" &&
        sea.left-dx <= frame.left && sea.top-dy <= frame.top &&
        sea.right+dx >= frame.right && sea.bottom+dy >= frame.bottom;
    })).toBe(true);
    expect(await alignment()).toBeLessThan(.5);
  };
  await checkSurface();
  const sea = page.locator(".studio-natural");
  const shimmer = () => sea.evaluate(el => getComputedStyle(el,"::after").animationName);
  expect(await shimmer()).toBe("none");
  const start = await sea.boundingBox();
  await page.mouse.move(100,290);
  await page.mouse.down();
  await page.mouse.move(235,333,{steps:10});
  await expect.poll(async () => (await sea.boundingBox()).x - start.x).toBeGreaterThan(90);
  expect(await alignment()).toBeLessThan(.5);
  await page.mouse.up();
  await page.locator('[data-island="Savaiʻi"]').click();
  await checkSurface();
  await expect.poll(() => sea.boundingBox()).not.toEqual(start);
  await page.setViewportSize({width:360,height:990});
  await checkSurface();
  await page.mouse.move(180,440);
  await page.mouse.wheel(0,900);
  await expect.poll(async () => (await sea.boundingBox()).width).toBeLessThan(380);
  await expect(page.locator(".leaflet-zoom-anim")).toHaveCount(0);
  const overview = await sea.boundingBox();
  expect(overview.width).toBeGreaterThan(340);
  await page.mouse.wheel(0,900);
  await page.waitForTimeout(180);
  expect((await sea.boundingBox()).width).toBe(overview.width);
  await checkSurface();
  await page.locator("#locate").click();
  await expect(page.locator("#map .leaflet-popup")).toBeVisible();
  await checkSurface();
  await page.setViewportSize({width:480,height:470});
  await checkSurface();
  await page.emulateMedia({reducedMotion:"no-preference"});
  await expect.poll(shimmer).not.toBe("none");
  // Interleave the tiled and single-image layers before previous fades finish.
  await controls(page,"ocean").evaluateAll(([prev,,next]) => {
    for (let i=0; i<5; i++) { prev.click(); next.click(); }
  });
  await waitForMap(page);
  await checkSurface();
  await expect(page.locator(".studio-glints")).toHaveCount(0);
  expect(failures).toEqual([]);
});

test.describe("Animated oceans", () => {
  test("Map studio edits waves live, freezes time and remembers each ocean independently", async ({page,browserName}) => {
    test.skip(browserName !== "chromium", "Inspect the live WebGL uniforms in Chromium");
    test.setTimeout(90000);
    await page.addInitScript(()=>{if (!localStorage.getItem("malaga-studio-ocean")) localStorage.setItem("malaga-studio-ocean","sea-reef");});
    await page.goto("./");
    await enterGuide(page);
    const open = page.locator(".wave-open");
    const editor = page.locator("#wave-editor");
    const ocean = controls(page,"ocean");
    const canvas = page.locator(".studio-motion canvas");
    const values = () => editor.locator("input").evaluateAll(inputs=>inputs.map(el=>el.valueAsNumber));
    const sample = name => canvas.evaluate((el,key)=>{
      const gl=el.getContext("webgl");
      const program=gl.getParameter(gl.CURRENT_PROGRAM);
      const value=gl.getUniform(program,gl.getUniformLocation(program,key));
      return typeof value==="number" ? value : Array.from(value);
    },name);
    await expect(open).toHaveCount(0);
    await ocean.nth(1).click();
    await collection(page,2).click();
    await page.locator(".studio-grid button").first().click();
    await page.emulateMedia({reducedMotion:"no-preference"});
    await expect(canvas).toBeVisible({timeout:15000});
    await open.click();
    await expect(editor).toBeVisible();
    const defaults = [100,100,100,100,100];
    expect(await values()).toEqual(defaults);
    const terrain = await page.locator("#map .leaflet-image-layer").boundingBox();
    await page.locator("#wave-speed").press("Home");
    await page.locator("#wave-intensity").fill("150");
    await page.locator("#wave-density").fill("125");
    await page.locator("#wave-size").fill("75");
    await page.locator("#wave-detail").fill("50");
    const custom = [150,125,75,50,0];
    expect(await values()).toEqual(custom);
    const shader = [1.5,1.25,.75,.5];
    await expect.poll(()=>sample("tuning")).toEqual(shader);
    const frozen = await sample("time");
    await page.waitForTimeout(200);
    expect(await sample("time")).toBe(frozen);
    expect(await page.locator("#map .leaflet-image-layer").boundingBox()).toEqual(terrain);
    await ocean.last().click();
    await expect(editor.locator("h2")).toHaveText("Lagoon glass");
    expect(await values()).toEqual(defaults);
    await expect.poll(()=>sample("tuning")).toEqual([1,1,1,1]);
    await page.locator("#wave-detail").fill("175");
    await ocean.first().click();
    expect(await values()).toEqual(custom);
    await expect.poll(()=>sample("tuning")).toEqual(shader);
    await editor.locator(".wave-done").click();
    await expect(open).toBeFocused();
    await page.reload();
    await enterGuide(page);
    await open.click();
    expect(await values()).toEqual(custom);
    await expect(editor.locator("#wave-speed")).toBeDisabled();
    await expect(canvas).toBeVisible({timeout:15000});
    await expect.poll(()=>sample("tuning")).toEqual(shader);
    expect(await sample("time")).toBe(0);
    await editor.locator(".wave-reset").click();
    expect(await values()).toEqual(defaults);
    await expect(canvas).toHaveCount(0);
    await ocean.last().click();
    expect(await values()).toEqual([100,100,100,175,100]);
    await ocean.first().click();
    await ocean.first().click();
    await expect(open).toBeHidden();
    await expect(editor).toBeHidden();
  });

  test("Map studio keeps the wave editor usable on short phones and restores the place card", async ({page}) => {
    await page.addInitScript(()=>localStorage.setItem("malaga-studio-ocean","sea-plankton"));
    await page.setViewportSize({width:320,height:568});
    await page.goto("./");
    await enterGuide(page);
    await findPlace(page,"Lalomanu");
    const open = page.locator(".wave-open");
    await open.click();
    await expect(page.locator("#card")).toBeHidden();
    await expect(page.locator("#wave-title")).toHaveText("Sea sparkle");
    await expect(page.locator("#wave-speed")).toBeInViewport();
    await expect(page.locator(".wave-reduced")).toBeVisible();
    await page.setViewportSize({width:480,height:390});
    await expect(page.locator(".wave-done")).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(page.locator("#wave-editor")).toBeHidden();
    await expect(page.locator("#card h2")).toHaveText("Lalomanu");
    await expect(page.locator("#card")).toBeVisible();
    await expect(open).toBeFocused();
  });

  test("Map studio keeps the moving ocean registered and pauses it when covered", async ({page,browserName}) => {
    test.skip(browserName !== "chromium", "Use Chromium's software WebGL for deterministic wave coverage");
    test.setTimeout(90000);
    await page.addInitScript(() => localStorage.setItem("malaga-studio-ocean","sea-swell"));
    await page.goto("./");
    await enterGuide(page);
    await waitForMap(page);
    const canvas = page.locator(".studio-motion canvas");
    await expect(canvas).toHaveCount(0);
    await page.emulateMedia({reducedMotion:"no-preference"});
    await expect(canvas).toBeVisible({timeout:15000});
    const sample = () => canvas.evaluate(el => {
      const gl = el.getContext("webgl");
      const program = gl.getParameter(gl.CURRENT_PROGRAM);
      const uniform = name => gl.getUniform(program,gl.getUniformLocation(program,name));
      const [x,y,w] = uniform("frame");
      const sea = el.getBoundingClientRect();
      const land = document.querySelector("#map .leaflet-image-layer").getBoundingClientRect();
      return {
        drift:Math.max(Math.abs(land.left + (.5+x)*land.width - sea.left),
          Math.abs(land.top + land.height*.5 + y*land.width - sea.top),
          Math.abs(w*land.width - sea.width)),
        time:uniform("time"),
        width:land.width,
      };
    });
    const start = await sample();
    await expect.poll(async () => (await sample()).time).toBeGreaterThan(start.time);
    await page.mouse.move(100,280);
    await page.mouse.down();
    await page.mouse.move(215,325,{steps:7});
    await page.mouse.up();
    await page.mouse.wheel(0,-450);
    await expect.poll(async () => (await sample()).width).toBeGreaterThan(start.width);
    await expect(page.locator(".leaflet-zoom-anim")).toHaveCount(0);
    await expect.poll(async () => (await sample()).drift).toBeLessThan(1);
    await controls(page,"ocean").nth(1).click();
    await expect(collection(page,2)).toHaveAttribute("aria-pressed","true");
    const paused = await sample();
    await page.waitForTimeout(160);
    expect((await sample()).time).toBe(paused.time);
    await page.locator("#studio-gallery .round").click();
    await expect.poll(async () => (await sample()).time).toBeGreaterThan(paused.time);
    await page.emulateMedia({reducedMotion:"reduce"});
    await expect(canvas).toHaveCount(0);
    await expect(page.locator(".studio-motion.ready img")).toBeVisible();
    await controls(page,"ocean").first().click();
    await waitForMap(page);
    await expect(page.locator(".studio-motion")).toHaveCount(0);
  });
});

test("Map studio previews and combines all twenty looks offline and restores the original menu", async ({page,context,baseURL,browserName}) => {
  test.setTimeout(90000);
  // Playwright's WebKit offline emulation also blocks service worker
  // responses on Windows. Shut down a dedicated origin for that engine.
  const server = browserName === "webkit" && await (await import("vite")).preview({
    configFile:false, base:new URL(baseURL).pathname, preview:{host:"127.0.0.1",port:0},
  });
  try {
    await page.goto(server ? "http://127.0.0.1:" + server.httpServer.address().port + server.config.base : "./");
    await enterGuide(page);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const health = await page.evaluate(() => new Promise(resolve => {
      const channel = new MessageChannel();
      channel.port1.onmessage = e => { channel.port1.close(); resolve(e.data); };
      navigator.serviceWorker.controller.postMessage({type:"offline-prepare"},[channel.port2]);
    }));
    expect(health.packs.studio.total).toBeGreaterThanOrEqual(80);
    expect(health.packs.studio.cached).toBe(health.packs.studio.total);
  } finally {
    if (server) {
      server.httpServer.closeAllConnections();
      await server.close();
    }
  }
  if (!server) await context.setOffline(true);
  const gallery = page.locator("#studio-gallery");
  const cards = gallery.locator(".studio-grid button");
  const layers = [new Set(),new Set(),new Set()];
  for (let i=0; i<20; i++) {
    await page.locator(".studio-looks").click();
    if (i % 10 === 0) await collection(page,i/10).click();
    await expect(collection(page,Math.floor(i/10))).toHaveAttribute("aria-pressed","true");
    await expect(cards).toHaveCount(10);
    await cards.nth(i%10).click();
    await waitForMap(page);
    if (i >= 10) {
      await expect(page.locator(".studio-natural.ready img")).toHaveCount(1);
      await page.locator(".studio-natural").evaluate(async el => {
        const image = new Image();
        image.src = getComputedStyle(el,"::before").backgroundImage.slice(4,-1).replace(/^["']|["']$/g,"");
        await image.decode();
      });
      await expect(page.locator(".studio-glints")).toHaveCount(0);
      await expect(page.locator(".studio-current span")).toHaveText([30,20,40].map(total => (i+1) + " / " + total));
      await expect(page.locator("#map .leaflet-image-layer")).not.toHaveAttribute("src",/canopy.webp$/);
      await expect(page.locator(".studio-natural img")).not.toHaveAttribute("src",/sunwake.webp$/);
    }
    (await selection(page)).forEach((name,index) => layers[index].add(name));
  }
  expect(layers.map(set => set.size)).toEqual([20,20,20]);
  await controls(page,"ocean").nth(1).click();
  await collection(page,2).click();
  await expect(collection(page,2)).toContainText("Animated");
  await expect(gallery.locator(".wave-preview")).toHaveCount(10);
  await gallery.locator(".wave-preview").evaluateAll(async samples => {
    await Promise.all(samples.map(async el => {
      const img = new Image();
      img.src = getComputedStyle(el).backgroundImage.slice(4,-1).replace(/^["']|["']$/g,"");
      await img.decode();
    }));
    await Promise.all(["spectrum","water-detail","coast-distance"].map(async key => {
      const img = new Image();
      img.src = "./assets/map-studio/ocean/"+key+".png";
      await img.decode();
    }));
  });
  await cards.first().click();
  await waitForMap(page);
  await expect(page.locator(".studio-motion.ready img")).toHaveAttribute("src",/swell\.webp$/);
  await expect(page.locator(".studio-motion canvas")).toHaveCount(0);
  await controls(page,"ocean").first().click();
  await controls(page,"pins").nth(1).click();
  await collection(page,2).click();
  await expect(cards).toHaveCount(10);
  await cards.last().click();
  const signs = ["Moon passage","Last light","Night market"];
  expect(await selection(page)).toEqual(signs);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await enterGuide(page);
  expect(await selection(page)).toEqual(signs);
  await controls(page,"pins").nth(1).click();
  await expect(collection(page,2)).toHaveAttribute("aria-pressed","true");
  await expect(cards.last()).toHaveAttribute("aria-pressed","true");
  const previews = gallery.locator(".marker-preview .sign-symbol");
  for (const index of [2,3]) {
    await collection(page,index).click();
    await expect(previews).toHaveCount(20);
    await previews.evaluateAll(async images => {
      await Promise.all(images.map(async image => {
        await image.decode();
        const board = new Image();
        board.src = getComputedStyle(image.parentElement).backgroundImage.slice(4,-1).replace(/^["']|["']$/g,"");
        await board.decode();
      }));
    });
  }
  await cards.last().click();
  expect(await selection(page)).toEqual(["Moon passage","Last light","Canopy lodge"]);
  await controls(page,"pins").nth(1).click();
  await expect(collection(page,3)).toHaveAttribute("aria-pressed","true");
  await expect(cards.last()).toHaveAttribute("aria-pressed","true");
  await gallery.locator(".round").click();
  for (const layer of ["land","pins","ocean"]) {
    await controls(page,layer).nth(1).click();
    await expect(gallery.locator(".studio-grid")).toHaveAttribute("data-layer",layer);
    if (layer === "land") await collection(page,0).click();
    if (layer === "pins") await collection(page,1).click();
    await expect(cards).toHaveCount(10);
    await cards.nth(1).click();
  }
  const mix = ["Sand lagoon","Cut paper","Pearly shells"];
  expect(await selection(page)).toEqual(mix);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await enterGuide(page);
  expect(await selection(page)).toEqual(mix);
  await page.locator("#settings").click();
  await page.getByRole("button",{name:"Original maps"}).click();
  await page.getByRole("radio",{name:"Golden Hour"}).check();
  await page.locator("#ocean-choice").selectOption("jade");
  await page.locator(".settings-heading button").click();
  await expect(page.locator(".studio-toolbar")).toBeHidden();
  await expect(page.locator(".ocean-name")).toHaveText("Jade currents");
  await page.locator("#map-icon-picker [data-cycle='1']").click();
  await page.locator("#settings").click();
  const settings = page.locator(".settings-panel");
  await settings.locator('[data-collection="studio"]').click();
  expect(await selection(page)).toEqual(mix);
  await settings.locator('[data-collection="original"]').click();
  await expect(page.locator("#ocean-choice")).toHaveValue("jade");
  await expect(page.locator("#map-icon-picker output")).toHaveText("2 / 10");
});

test("Map studio keeps preview captions and navigation reachable on a small phone", async ({page}) => {
  await page.setViewportSize({width:320, height:568});
  await page.goto("./");
  await enterGuide(page);
  await page.locator(".studio-looks").click();
  const gallery = page.locator("#studio-gallery");
  const captions = gallery.locator(".studio-caption");
  await expect(collection(page,1)).toHaveAttribute("aria-pressed","true");
  await gallery.locator(".studio-tabs button").last().click();
  await expect(collection(page,3)).toHaveAttribute("aria-pressed","true");
  await collection(page,1).click();
  await expect(captions.first()).toContainText("Tiny islands");
  await collection(page,2).click();
  await expect(captions.first()).toContainText("Trail arrow");
  await expect(captions.last()).toContainText("Night market");
  await collection(page,3).click();
  await expect(captions.first()).toContainText("Ironwood");
  await expect(captions.last()).toContainText("Canopy lodge");
  await captions.last().scrollIntoViewIfNeeded();
  await expect(captions.last()).toBeInViewport({ratio:.95});
  await gallery.locator(".studio-tabs button").first().click();
  await expect(collection(page,2)).toBeHidden();
  await expect(collection(page,3)).toBeHidden();
  await expect(captions.first()).toContainText("Pacific canopy");
  await gallery.locator(".studio-tabs button").last().click();
  await expect(collection(page,3)).toHaveAttribute("aria-pressed","true");
  await gallery.locator(".studio-tabs button").first().click();
  await expect(captions).toHaveCount(10);
  expect(await captions.evaluateAll(entries => entries.every(entry =>
    entry.getBoundingClientRect().bottom <= entry.closest("button").getBoundingClientRect().bottom
  ))).toBe(true);
  await captions.last().scrollIntoViewIfNeeded();
  await expect(captions.last()).toBeInViewport({ratio:.95});
  await expect(gallery.locator(".round")).toBeInViewport({ratio:.95});
  await captions.last().click();
  expect(await selection(page)).toEqual(["Moon passage","Last light","Sailcloth"]);
  await expect(page.locator(".studio-looks")).toBeFocused();
});
