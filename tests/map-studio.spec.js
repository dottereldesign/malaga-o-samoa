import {expect, test} from "@playwright/test";
import {enterGuide,findPlace} from "./support/guide.js";

test.beforeEach(async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(() => localStorage.setItem("sou-radio-enabled","off"));
});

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

test("Map studio starts with Reef break, Rainforest and Charred oak and ignores retired layers", async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem("malaga-map-collection","original");
    localStorage.setItem("malaga-studio-pins","pin-ivory");
    localStorage.setItem("malaga-studio-land","land-paper");
    localStorage.setItem("malaga-studio-ocean","sea-pearl");
  });
  await page.goto("./");
  await expect(page.locator(".tour-map-camera img")).toHaveAttribute("src",/land\/rainforest\.webp$/);
  await enterGuide(page);
  await waitForMap(page);
  await expect(page.locator(".studio-toolbar,.studio-looks,#studio-gallery,#camera-editor,.camera-open,#ocean-picker,#map-icon-picker")).toHaveCount(0);
  await expect(page.locator(".studio-natural img")).toHaveAttribute("src",/ocean\/surf\.webp$/);
  await expect(page.locator("#map .leaflet-image-layer")).toHaveAttribute("src",/land\/rainforest\.webp$/);
  await expect(page.locator("#map .leaflet-image-layer")).toHaveJSProperty("decoding","async");
  await expect(page.locator("#app")).toHaveAttribute("data-pins","pin-sign-charcoal");
  await page.locator(".wave-open").click();
  const values = () => page.locator("#wave-editor input").evaluateAll(inputs=>inputs.map(el=>el.valueAsNumber));
  expect(await values()).toEqual([20,95,90,200,50]);
  await page.locator("#wave-density").fill("145");
  await page.locator(".wave-reset").click();
  expect(await values()).toEqual([20,95,90,200,50]);
  await page.locator(".wave-done").click();
});

test("Land adjusts only terrain, compares with original and remembers edits", async ({page}) => {
  await page.goto("./");
  await enterGuide(page);
  await waitForMap(page);
  const open = page.locator(".land-open");
  const editor = page.locator("#land-editor");
  const land = page.locator("#map .leaflet-image-layer");
  const ocean = page.locator(".studio-natural img");
  const filter = element => element.evaluate(el => getComputedStyle(el).filter);
  const sea = await filter(ocean);
  const before = await land.boundingBox();
  await open.click();
  expect((await land.boundingBox()).y).toBeLessThan(before.y);
  const preset = editor.locator("select");
  for (const label of ["Emerald ridges","Sunlit canopy","Cloud forest","Fog & Fern"]) {
    await preset.selectOption({label});
    expect(await filter(land)).not.toBe("none");
    expect(await filter(ocean)).toBe(sea);
  }
  await editor.locator("#land-hue").fill("26");
  await expect(preset).toHaveValue("-1");
  const adjusted = await filter(land);
  expect(adjusted).toContain("26deg");
  await editor.getByText("Show original").click();
  expect(await filter(land)).toBe("none");
  await editor.getByText("Show edits").click();
  expect(await filter(land)).toBe(adjusted);
  await editor.getByText("Done").click();
  await expect.poll(()=>land.boundingBox()).toEqual(before);
  await page.reload();
  await enterGuide(page);
  await waitForMap(page);
  expect(await filter(land)).toBe(adjusted);
  await open.click();
  await editor.getByText("Reset").click();
  expect(await filter(land)).toBe("none");
  await page.keyboard.press("Escape");
  await expect(editor).toBeHidden();
});

test("Map preview hides only design tools and keeps the same view and effects", async ({page}) => {
  await page.addInitScript(()=>localStorage.setItem("malaga-map-weather-v1",JSON.stringify({scene:"overcast",live:false,enabled:true})));
  await page.goto("./");
  await enterGuide(page);
  await waitForMap(page);
  const eye=page.locator("#toggle-map-tools");
  const land=page.locator("#map .leaflet-image-layer");
  const before=await land.boundingBox();
  const tools=page.locator(".studio-toolbar,.camera-open,.weather-open,.wave-open,.land-open,.studio-looks");
  await expect(tools).toHaveCount(3);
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
  expect(await land.boundingBox()).toEqual(before);
});

test("Silk zoom stays under the pointer even with an old camera preference",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("malaga-camera-v1",'{"index":4}'));
  await page.goto("./");
  await enterGuide(page);
  await page.emulateMedia({reducedMotion:"no-preference"});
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
});

test("Clouds expand as they fade and return to their original size on zoom out", async ({page}) => {
  await page.addInitScript(()=>localStorage.setItem("malaga-map-weather-v1",JSON.stringify({scene:"trade",live:false,enabled:true})));
  await page.goto("./");
  await enterGuide(page);
  await page.emulateMedia({reducedMotion:"no-preference"});
  const clouds = page.locator(".sky-clouds");
  const scale = () => clouds.locator("i > span").first().evaluate(el=>Number(getComputedStyle(el).scale));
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
  await page.addInitScript(()=>localStorage.setItem("malaga-map-weather-v1",JSON.stringify({scene:"trade",live:false,enabled:true})));
  await page.goto("./");
  await enterGuide(page);
  const land = page.locator("#map .leaflet-image-layer");
  const clouds = page.locator(".sky-clouds");
  const opacity = () => clouds.evaluate(el=>Number(getComputedStyle(el).opacity));
  const aligned = async () => {
    await expect.poll(async()=>clouds.boundingBox()).toEqual(await land.boundingBox());
  };
  await aligned();
  // Search now flies directly to street level where clouds have faded.
  // A direct sign tap opens the same card at overview scale.
  await page.locator('.placepin[title="Piula Cave Pool"]').click();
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
  await expect(board).toHaveCSS("background-image","none");
  await page.emulateMedia({reducedMotion:"no-preference"});
  await buttons.first().click();
  await expect(buttons.first()).toHaveAttribute("aria-pressed","true");
  await expect.poll(offset).toBe(0);
  await page.emulateMedia({reducedMotion:"reduce"});
  await buttons.last().click();
  expect(await offset()).toBeCloseTo(width,1);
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
      Math.abs(water.width - land.width*1.5),
      Math.abs(water.height - land.height*3.75),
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
  await waitForMap(page);
  await checkSurface();
  await expect(page.locator(".studio-glints")).toHaveCount(0);
  expect(failures).toEqual([]);
});

test.describe("Animated oceans", () => {
  test("Saved flight keeps the sea transparent and falls back to the island image on context loss", async ({page}) => {
    await page.addInitScript(()=>localStorage.setItem("malaga-saved",JSON.stringify(["lalomanu","saleaula"])));
    await page.goto("./");
    await enterGuide(page);
    await waitForMap(page);
    await page.emulateMedia({reducedMotion:"no-preference"});
    const saved=page.locator('#nav [data-tab="Saved"]');
    const texture=page.locator(".land-texture");
    const base=page.locator("#map .leaflet-image-layer");
    await saved.click();
    await expect(texture).toHaveCount(1);

    // A bitmaprenderer could pass a browser screenshot yet paint black on
    // the Android display. Check the backing surface as well as its pixels.
    const alpha=await texture.evaluate(canvas=>{
      if (!canvas.getContext("2d")) return null;
      const sample=document.createElement("canvas");
      sample.width=64;
      sample.height=40;
      const ctx=sample.getContext("2d");
      ctx.drawImage(canvas,0,0,sample.width,sample.height);
      const pixels=ctx.getImageData(0,0,sample.width,sample.height).data;
      const opacity=pixels.filter((_,i)=>i%4===3);
      return [Math.min(...opacity),Math.max(...opacity)];
    });
    expect(alpha).toEqual([0,255]);
    await page.locator('#page [data-place="lalomanu"]').click();
    await expect(base).toHaveCSS("opacity","0");
    await texture.dispatchEvent("contextlost");
    await expect(texture).toHaveCount(0);
    await expect(base).toHaveCSS("opacity","1");
    await expect(page.locator("#map .map-label")).toHaveText("Lalomanu");
    await saved.click();
    await expect(texture).toHaveCount(1);
    await page.locator('#page [data-place="saleaula"]').click();
    await expect(page.locator("#map .map-label")).toHaveText(["Saleaula Lava Field"]);
    await expect(texture).toBeVisible();
  });

  test("Saved flight keeps live waves at full density above the card and restores hidden water", async ({page,browserName}) => {
    test.skip(browserName !== "chromium", "Inspect the live WebGL surface in Chromium");
    test.setTimeout(90000);
    await page.setViewportSize({width:390,height:844});
    await page.addInitScript(()=>localStorage.setItem("malaga-saved",JSON.stringify(["lalomanu"])));
    await page.goto("./");
    await enterGuide(page);
    await waitForMap(page);
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.locator('#nav [data-tab="Saved"]').click();
    const texture=page.locator(".land-texture");
    await expect(texture).toHaveCount(1);
    await page.locator('#page [data-place="lalomanu"]').click();
    const canvas=page.locator(".studio-motion canvas");
    await expect(canvas).toBeVisible({timeout:15000});
    await expect(page.locator(".leaflet-zoom-anim")).toHaveCount(0);
    const sample=()=>canvas.evaluate(el=>{
      const sea=el.getBoundingClientRect();
      const map=document.querySelector("#map").getBoundingClientRect();
      const atlas=document.querySelector("#atlas").getBoundingClientRect();
      const gl=el.getContext("webgl");
      const program=gl.getParameter(gl.CURRENT_PROGRAM);
      const time=gl.getUniform(program,gl.getUniformLocation(program,"time"));
      return {
        time,guard:Math.min(map.left-sea.left,sea.right-map.right,map.top-sea.top),
        below:sea.bottom-atlas.bottom, full:sea.bottom-map.bottom,
        pixels:el.width*el.height,
        projected:el.width/sea.width*el.height/sea.height*(map.width+168)*(map.height+168)
      };
    });
    await expect.poll(async ()=>(await sample()).full).toBeLessThan(0);
    const label=page.locator("#map .map-label");
    await expect(label).toHaveText("Lalomanu");
    await expect.poll(async ()=>label.evaluate(el=>{
      const pin=document.querySelector("#map .placepin.chosen").getBoundingClientRect();
      const box=el.getBoundingClientRect();
      return Math.abs(box.left+box.width/2-pin.left-pin.width/2);
    })).toBeLessThan(1);
    const cropped=await sample();
    await expect.poll(()=>texture.boundingBox()).toEqual(await page.locator(".leaflet-image-layer").boundingBox());
    expect(cropped.guard).toBeGreaterThanOrEqual(36);
    expect(cropped.below).toBeGreaterThan(36+22);
    expect(cropped.pixels).toBeLessThan(cropped.projected*.65);
    expect(cropped.projected).toBeGreaterThan(148000);
    await expect.poll(async ()=>(await sample()).time).toBeGreaterThan(cropped.time);
    await page.locator(".wave-open").click();
    await expect.poll(async ()=>(await sample()).full).toBeGreaterThan(80);
    await page.locator("#wave-editor .wave-done").click();
    await expect.poll(async ()=>(await sample()).full).toBeLessThan(0);
    await page.keyboard.press("Escape");
    await expect.poll(async ()=>(await sample()).full).toBeGreaterThan(80);
    await page.locator('#nav [data-tab="Handbook"]').click();
    await expect(texture).toHaveCount(0);
  });

  test("Map studio edits waves live, freezes time and remembers adjustments", async ({page,browserName}) => {
    test.skip(browserName !== "chromium", "Inspect the live WebGL uniforms in Chromium");
    test.setTimeout(90000);
    await page.addInitScript(()=>{if (!localStorage.getItem("malaga-studio-ocean")) localStorage.setItem("malaga-studio-ocean","sea-reef");});
    await page.goto("./");
    await enterGuide(page);
    const open = page.locator(".wave-open");
    const editor = page.locator("#wave-editor");
    const canvas = page.locator(".studio-motion canvas");
    const values = () => editor.locator("input").evaluateAll(inputs=>inputs.map(el=>el.valueAsNumber));
    const sample = name => canvas.evaluate((el,key)=>{
      const gl=el.getContext("webgl");
      const program=gl.getParameter(gl.CURRENT_PROGRAM);
      const value=gl.getUniform(program,gl.getUniformLocation(program,key));
      return typeof value==="number" ? value : Array.from(value);
    },name);
    await page.emulateMedia({reducedMotion:"no-preference"});
    await expect(canvas).toBeVisible({timeout:15000});
    await open.click();
    await expect(editor).toBeVisible();
    const defaults = [20,95,90,200,50];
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
    await expect(page.locator("#wave-title")).toHaveText("Reef break");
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
    await page.locator("#settings").click();
    const paused = await sample();
    await page.waitForTimeout(160);
    expect((await sample()).time).toBe(paused.time);
    await page.keyboard.press("Escape");
    await expect.poll(async () => (await sample()).time).toBeGreaterThan(paused.time);
    await page.emulateMedia({reducedMotion:"reduce"});
    await expect(canvas).toHaveCount(0);
    await expect(page.locator(".studio-motion.ready img")).toBeVisible();
  });
});

test.describe("Touch map",()=>{
  test.use({hasTouch:true,deviceScaleFactor:2,serviceWorkers:"block"});
  test("Map studio taps at the old location button stay with the camera as the sheet closes",async ({page})=>{
    await page.goto("./");
    await enterGuide(page);
    await findPlace(page,"Lalomanu");
    await expect(page.locator("#card h2")).toHaveText("Lalomanu");
    await page.emulateMedia({reducedMotion:"no-preference"});
    const locate=page.locator("#locate");
    // Schedule the repeat on the page clock. A round trip to Playwright's
    // driver can outlast the entire double-tap window under CPU load.
    await locate.evaluate(button=>{
      button.addEventListener("click",({clientX,clientY})=>{
        setTimeout(()=>{
          const target=document.elementFromPoint(clientX,clientY);
          const touch={clientX,clientY,bubbles:true,cancelable:true,pointerType:"touch",isPrimary:true};
          target.dispatchEvent(new PointerEvent("pointerdown",touch));
          target.dispatchEvent(new PointerEvent("pointerup",touch));
          window.repeatHandled=!target.dispatchEvent(new PointerEvent("click",{...touch,detail:1}));
        },120);
      },{once:true});
    });
    await locate.tap();
    await expect.poll(()=>page.evaluate(()=>window.repeatHandled)).toBe(true);
    await expect(page.locator("#dialog")).toBeHidden();
    await expect(page.locator(".leaflet-popup-content")).toHaveText("Apia preview",{timeout:3000});
    await page.locator("#activity-filter").tap();
    await expect(page.locator("#place-filters")).toBeVisible();
    await expect(page.locator("#dialog")).toBeHidden();
  });

  test("Map studio centres location above the card in one trip and ignores repeat taps",async ({page})=>{
    test.setTimeout(60000);
    // Odd dimensions exercise the half-pixel centre of a real phone.
    await page.setViewportSize({width:411,height:727});
    await page.goto("./");
    await enterGuide(page);
    await findPlace(page,"Lalomanu");
    await expect(page.locator("#card h2")).toHaveText("Lalomanu");
    await page.emulateMedia({reducedMotion:"no-preference"});
    await expect(page.locator(".studio-motion canvas")).toBeVisible({timeout:15000});
    const button=page.locator("#locate"), atlas=page.locator("#atlas");
    const popup=page.locator(".leaflet-popup-content");
    await expect(button).toHaveCSS("touch-action","manipulation");
    await atlas.evaluate(el=>{
      window.trips=0;
      new MutationObserver(changes=>{
        for(const change of changes) if(change.oldValue===null) window.trips++;
      }).observe(el,{attributes:true,attributeOldValue:true,attributeFilter:["data-map-busy"]});
      const button=document.getElementById("locate"),pin=el.querySelector(".demo-waypoint");
      // Timestamp the actual arrival in the page. A later assertion poll
      // can add hundreds of milliseconds on a busy browser test runner.
      const arrival=new MutationObserver(()=>{
        if (el.querySelector(".leaflet-popup-content")?.textContent !== "Apia preview") return;
        window.arrived=performance.now();
        arrival.disconnect();
      });
      arrival.observe(el.querySelector(".leaflet-popup-pane"),{childList:true,subtree:true});
      window.positions=[];
      function sample(){
        const {m41,m42}=new DOMMatrixReadOnly(pin.style.transform);
        window.positions.push([m41,m42]);
        if(el.hasAttribute("data-map-busy")) requestAnimationFrame(sample);
      }
      button.addEventListener("click",()=>{
        window.departed=performance.now();
        sample();
        requestAnimationFrame(()=>button.click());
      },{once:true});
    });
    await button.tap();
    await expect(popup).toHaveText("Apia preview",{timeout:3000});
    const arrival=await atlas.evaluate(el=>{
      const view=el.getBoundingClientRect(),pin=el.querySelector(".demo-waypoint").getBoundingClientRect();
      return {trips:window.trips,ms:window.arrived-window.departed,positions:window.positions,
        dx:Math.abs(pin.left+pin.width/2-view.left-view.width/2),
        dy:Math.abs(pin.top+pin.height/2-view.top-view.height/2)};
    });
    expect(arrival.trips).toBe(1);
    expect(arrival.ms).toBeGreaterThan(0);
    expect(arrival.ms).toBeLessThan(2500);
    expect(arrival.dx).toBeLessThan(2);
    expect(arrival.dy).toBeLessThan(2);
    // After the pin reaches the centre, the final zoom must not make it
    // alternate between adjacent pixels.
    expect(arrival.positions.length).toBeGreaterThan(2);
    for(const axis of [0,1]) {
      const offsets=arrival.positions.map(p=>Math.abs(p[axis]-arrival.positions.at(-1)[axis]));
      expect(offsets).toEqual([...offsets].sort((a,b)=>b-a));
    }
    await button.tap();
    await expect(popup).toHaveCount(1);
    await page.locator(".leaflet-popup-close-button").click();
    await expect(popup).toHaveCount(0);
    await button.tap();
    await expect(popup).toHaveText("Apia preview");
    expect(await page.evaluate(()=>window.trips)).toBe(1);
    await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  });

  test("Map studio stays in motion when location takes over an island zoom",async ({page})=>{
    await page.goto("./");
    await enterGuide(page);
    await page.locator("#locate").click();
    const popup=page.locator(".leaflet-popup-content");
    await expect(popup).toHaveText("Apia preview");
    await page.emulateMedia({reducedMotion:"no-preference"});
    // Queue the request during the actual CSS zoom, independent of frame rate.
    await page.locator("#atlas").evaluate(el=>{
      const state=window.handoff={queued:false,arrived:false};
      const busy=()=>el.hasAttribute("data-map-busy");
      const observer=new MutationObserver(()=>{
        if(!state.queued && busy() && el.querySelector(".leaflet-zoom-anim")) {
          state.queued=true;
          document.getElementById("locate").click();
        } else if(state.queued && !busy()){
          state.arrived=!!el.querySelector(".leaflet-popup-content");
          observer.disconnect();
        }
      });
      observer.observe(el,{attributes:true,attributeFilter:["data-map-busy"]});
      document.querySelector('[data-island="Savaiʻi"]').click();
    });
    await expect.poll(()=>page.evaluate(()=>window.handoff)).toEqual({queued:true,arrived:true});
    await expect(popup).toHaveText("Apia preview");
    await expect(page.locator('[data-island="Upolu"]')).toHaveAttribute("aria-pressed","true");
  });

  test("Map studio cancels a location trip when leaving the map",async ({page})=>{
    await page.goto("./");
    await enterGuide(page);
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.evaluate(()=>{
      document.getElementById("locate").click();
      document.querySelector('#nav [data-tab="Saved"]').click();
    });
    await expect(page.locator("#explore")).toBeHidden();
    await expect(page.locator("#atlas")).not.toHaveAttribute("data-map-busy","");
    await page.locator('#nav [data-tab="Map"]').tap();
    await expect(page.locator(".leaflet-popup")).toHaveCount(0);
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.locator("#locate").tap();
    await expect(page.locator(".leaflet-popup-content")).toHaveText("Apia preview");
  });

  test("Map studio carries frozen water through a real pinch and restores the poster on loss",async ({page,context,browserName})=>{
    test.skip(browserName!=="chromium","CDP touch gestures and WebGL");
    test.setTimeout(90000);
    await page.addInitScript(()=>localStorage.setItem("malaga-waves-surf",JSON.stringify({speed:0})));
    await page.goto("./");
    await enterGuide(page);
    const poster=page.locator(".studio-natural img");
    const canvas=page.locator(".studio-motion canvas");
    await expect(canvas).toBeVisible({timeout:15000});
    await page.emulateMedia({reducedMotion:"no-preference"});
    await expect(poster).toBeHidden();
    const check=()=>canvas.evaluate(async el=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const gl=el.getContext("webgl"), program=gl.getParameter(gl.CURRENT_PROGRAM);
      const [x,y,w]=gl.getUniform(program,gl.getUniformLocation(program,"frame"));
      const land=document.querySelector("#map .leaflet-image-layer");
      const rect=land.getBoundingClientRect();
      const water=el.getBoundingClientRect();
      const map=document.querySelector("#atlas").getBoundingClientRect();
      return {...el.__mapStats,layout:land.style.width,width:rect.width,
        coverage:Math.min(map.left-water.left,water.right-map.right,map.top-water.top,water.bottom-map.bottom),
        drift:Math.max(Math.abs(rect.x+(.5+x)*rect.width-water.x),
          Math.abs(rect.y+.5*rect.height+y*rect.width-water.y),Math.abs(rect.width*w-water.width))};
    });
    const cdp=await context.newCDPSession(page);
    const touch=(type,distance)=>cdp.send("Input.dispatchTouchEvent",{
      type,touchPoints:distance?[-1,1].map((dir,id)=>({x:195+dir*distance,y:240,id})):[],
    });
    const initial=await check();
    await touch("touchStart",55);
    for(const d of [60,64,67,71,78,81,86,91,94]){
      await touch("touchMove",d);
      const sample=await check();
      expect(sample.drift).toBeLessThan(1);
      expect(sample.coverage).toBeGreaterThan(0);
      expect(sample.layout).toBe(initial.layout);
    }
    await touch("touchEnd");
    await expect(page.locator("#atlas")).not.toHaveAttribute("data-map-busy","");
    const settled=await check();
    expect(settled.width).toBeGreaterThan(initial.width*1.4);
    expect(settled.drift).toBeLessThan(1);
    expect(settled.cacheHits).toBeGreaterThan(initial.cacheHits);
    expect(settled.allocations).toBe(initial.allocations);
    expect(settled.layout).not.toBe(initial.layout);
    await expect(poster).toBeHidden();
    const supported=await canvas.evaluate(el=>{
      const ext=el.getContext("webgl").getExtension("WEBGL_lose_context");
      ext?.loseContext();
      return !!ext;
    });
    if(supported) await expect(poster).toBeVisible();
  });
});
