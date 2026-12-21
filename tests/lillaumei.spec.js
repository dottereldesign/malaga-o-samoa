import {test as base, expect} from "@playwright/test";
import {updateSite} from "./support/update-site.js";
import {readFileSync} from "node:fs";
import {day, night} from "../src/lillaumei/pixels.js";

const test=base.extend({
  // Disconnect an isolated copy of the server. Blocking navigation through
  // WebKit's inspector would bypass the service worker even on cache hits.
  site:async ({},use)=>{
    const site=await updateSite();
    site.publish();
    try { await use(site); } finally { await site.close(); }
  }
});

const key="malaga-lillaumei-v1";
const act=(page,name)=>page.locator(`[data-game="${name}"]`).tap();
const read=page=>page.evaluate(name=>JSON.parse(localStorage.getItem(name)),key);
const scene=page=>page.locator(".pet-touch canvas");
test.use({viewport:{width:390,height:844},hasTouch:true,reducedMotion:"reduce"});
test.beforeEach(async ({context})=>{
  test.setTimeout(90000);
  await context.addInitScript(()=>{
    localStorage.setItem("malaga-tour-complete","yes");
    localStorage.setItem("sou-radio-enabled","off");
    localStorage.setItem("malaga-design-preview","off");
  });
});
async function open(page) {
  await page.locator("#menu-button").tap();
  const button=page.locator('[data-tab="LilLaumei"]');
  await expect(button).not.toHaveAttribute("data-membership",/.*/);
  await button.tap();
  await expect(scene(page)).toBeVisible();
}
async function start(page) {
  await page.goto("./");
  await page.locator("#open-guide").tap();
  await open(page);
}
async function colours(page) {
  return scene(page).evaluate(canvas=>{
    const data=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;
    const rgb=new Set();
    for(let i=0;i<data.length;i+=4) {
      if(data[i+3]!==255) throw Error("Transparent pixel in the game world");
      rgb.add("#"+(data[i]*65536+data[i+1]*256+data[i+2]).toString(16).padStart(6,"0"));
    }
    return [...rgb];
  });
}

async function solve(page,firstPairOnly=false) {
  // Match on the visible art, without seeding any points or calling game logic.
  const slots=page.locator(".pet-board button");
  const decks=await slots.evaluateAll(cards=>{
    const groups={};
    cards.forEach((card,i)=>(groups[card.querySelector("canvas").toDataURL()]??=[]).push(i));
    return Object.values(groups);
  });
  expect([3,4,6]).toContain(decks.length);
  expect(decks.every(group=>group.length===2)).toBe(true);
  for (const [a,b] of decks) {
    if(await slots.nth(a).getAttribute("aria-disabled")) continue;
    await slots.nth(a).tap();
    await slots.nth(b).tap();
    if(firstPairOnly) return;
  }
}

test("an offline turtle needs repeat visits, remembers real-time naps and evolves through play", async ({page,site})=>{
  await page.clock.install();
  await page.goto(site.url);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.locator("#open-guide").tap();
  site.disconnect();
  await open(page);
  await expect(page.locator(".pet-bar h2")).toHaveAccessibleName("LilLaumei");
  expect(day).toEqual(expect.arrayContaining(await colours(page)));
  await expect(page.locator(".pet-touch")).toHaveAccessibleName("Hatch egg");
  await act(page,"hatch");
  await expect(page.locator(".pet-touch")).toHaveAccessibleName("Greet LilLaumei");
  await expect(page.locator(".pet-growth h3")).toHaveText("Hatchling");
  for(let turn=1;turn<=3;turn++) {
    if(turn>1) await page.clock.fastForward(12*3600000);
    await act(page,"feed");
    await act(page,"clean");
    await act(page,"play");
    if(turn===1) {
      await solve(page,true);
      await act(page,"help");
      await expect(page.locator("#pet-guide")).toBeVisible();
      await act(page,"help");
      await expect(page.locator(".pet-board [aria-disabled=true]")).toHaveCount(2);
    }
    await solve(page);
    await expect.poll(async()=>(await read(page)).rounds).toBe(turn);
    await expect(page.locator(".pet-care")).toBeVisible();
    expect((await read(page)).stars).toBe(turn*4);
    if(turn!==3) {
      await expect(page.locator("[data-game=evolve]")).toBeHidden();
      await act(page,"nap");
      await expect(page.locator("[data-game=feed]")).toBeDisabled();
    }
  }
  await act(page,"evolve");
  await expect(page.locator(".pet-growth h3")).toHaveText("Reef swimmer");
  await act(page,"nap");
  await expect(page.locator('[data-game="feed"]')).toBeDisabled();
  expect(night).toEqual(expect.arrayContaining(await colours(page)));
  await page.clock.fastForward(60000);
  await page.reload();
  await page.locator("#open-guide").tap();
  await open(page);
  await expect(page.locator(".pet-growth h3")).toHaveText("Reef swimmer");
  await expect(page.locator("[data-game=feed]")).toBeDisabled();
  expect(await read(page)).toMatchObject({rounds:3,stage:2,stars:12});
  await page.clock.fastForward(3600000);
  await expect(page.locator("[data-game=feed]")).toBeEnabled();
  await act(page,"play");
  await expect(page.locator(".pet-board button")).toHaveCount(8);
  await expect(page.locator(".pet-pairs p")).toContainText("Practice");
  await solve(page);
  await expect(page.locator(".pet-care")).toBeVisible();
  expect(await read(page)).toMatchObject({rounds:4,stage:2,stars:12});
  await act(page,"back");
  await expect(page.locator("#map")).toBeVisible();
  await expect(page.locator(".laumei")).toHaveCount(0);
});

test("leaving on the final match retains the win and stops painting the hidden habitat", async ({page})=>{
  await start(page);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await act(page,"hatch");
  await expect(page.locator(".pet-care")).toBeVisible();
  await scene(page).evaluate(canvas=>{
    const ctx=canvas.getContext("2d"),draw=ctx.drawImage.bind(ctx);
    window.paints=0;
    ctx.drawImage=(...args)=>{window.paints++;return draw(...args);};
  });
  await expect.poll(()=>page.evaluate(()=>window.paints)).toBeGreaterThan(1);
  await act(page,"play");
  await solve(page);
  await page.locator('#nav [data-tab="Saved"]').tap();
  await expect(page.locator(".laumei")).toHaveCount(0);
  await expect.poll(async()=>(await read(page)).stars).toBe(2);
  const count=await page.evaluate(()=>window.paints);
  await page.waitForTimeout(720);
  expect(await page.evaluate(()=>window.paints)).toBe(count);
  await open(page);
  await expect(page.locator(".pet-growth b")).toHaveText("2 / 12");
});

test("open tabs share a turtle and cannot collect the same round twice",async ({page,context})=>{
  await start(page);
  await act(page,"hatch");
  const other=await context.newPage();
  await start(other);
  await act(other,"clean");
  await expect(page.locator(".pet-growth b")).toHaveText("1 / 12");
  await act(page,"play");
  await act(other,"play");
  await solve(page);
  await expect(other.locator(".pet-care")).toBeVisible();
  expect(await read(other)).toMatchObject({rounds:1,stars:3});
  await act(other,"play");
  await solve(other);
  await expect(page.locator(".pet-growth b")).toHaveText("3 / 12");
  await expect.poll(async()=>(await read(page)).rounds).toBe(2);
  expect((await read(page)).stars).toBe(3);
});

test("a damaged pet save stays intact and the temporary turtle survives in-tab navigation",async ({page})=>{
  await page.addInitScript(key=>localStorage.setItem(key,"unreadable"),key);
  await start(page);
  await expect(page.locator(".pet-storage")).toBeVisible();
  await act(page,"hatch");
  await act(page,"clean");
  await page.locator("#nav [data-tab=Map]").tap();
  await open(page);
  await expect(page.locator(".pet-growth b")).toHaveText("1 / 12");
  expect(await page.evaluate(key=>localStorage.getItem(key),key)).toBe("unreadable");
});

test("a full device uses tab storage across reloads without replacing its last good save",async ({page})=>{
  await start(page);
  await act(page,"hatch");
  await expect(page.locator(".pet-care")).toBeVisible();
  const old=await read(page);
  await page.evaluate(key=>{
    const put=Storage.prototype.setItem;
    Storage.prototype.setItem=function(name,value) {
      if (this===localStorage && name===key) throw new DOMException("Full","QuotaExceededError");
      return put.call(this,name,value);
    };
  },key);
  await act(page,"clean");
  await expect(page.locator(".pet-storage")).toBeVisible();
  expect(await read(page)).toEqual(old);
  await page.reload();
  await page.locator("#open-guide").tap();
  await open(page);
  await expect(page.locator(".pet-storage")).toBeVisible();
  await expect(page.locator(".pet-growth b")).toHaveText("1 / 12");
  await act(page,"feed");
  await expect(page.locator(".pet-growth b")).toHaveText("2 / 12");
  expect(await read(page)).toEqual(old);
});

test("the lagoon and controls fit without scrolling between game modes",async ({page})=>{
  await start(page);
  const fits = async (checkLagoon=true) => {
    for(const [width,height] of [[320,568],[375,667],[390,740],[390,844],[480,800],[568,320],[844,390]]) {
      await page.setViewportSize({width,height});
      const geometry=await page.locator("#page").evaluate(root=>{
        const lagoon=root.querySelector(".pet-window");
        return [root.scrollHeight-root.clientHeight,lagoon.offsetWidth];
      });
      expect(geometry[0],width+"x"+height).toBe(0);
      if (width===390 && checkLagoon) expect(geometry[1]).toBeGreaterThanOrEqual(354);
    }
    await page.setViewportSize({width:390,height:844});
  };
  await fits();
  await act(page,"hatch");
  await fits();
  await act(page,"help");
  await fits(false);
  await page.locator("#pet-guide button").tap();
  await act(page,"play");
  await fits();
  await page.locator(".pet-pairs button").tap();
  await act(page,"nap");
  await fits();
});

test("small screens and offline languages keep pet controls readable and reachable",async ({page})=>{
  await page.setViewportSize({width:320,height:568});
  for(const code of ["en","sm","de","ja"]) {
    if(code!=="en") await page.evaluate(lang=>localStorage.setItem("malaga-preferred-language",lang),code);
    await start(page);
    const messages = code==="en"?{}:JSON.parse(readFileSync(new URL("../src/locales/"+code+".json",import.meta.url),"utf8"));
    if(code==="en") {
      await act(page,"pet");
      await expect(page.locator(".pet-care")).toBeVisible();
      await expect(page.locator("[data-game=nap]")).toBeInViewport({ratio:.98});
    }
    await expect(page.locator("[data-game=feed]")).toHaveAccessibleName(messages.Feed||"Feed");
    await expect(page.locator(".pet-growth h3")).toHaveText(messages.Hatchling||"Hatchling");
    await act(page,"help");
    await expect(page.locator("#pet-guide h3")).toHaveText(messages["How to play"]||"How to play");
    expect(await page.locator("#page").evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
    await page.locator("#pet-guide button").tap();
    await act(page,"play");
    await expect(page.locator(".pet-pairs h3")).toHaveText(messages["Lagoon pairs"]||"Lagoon pairs");
    await page.locator(".pet-pairs button").tap();
  }
});

test("reduced motion wakes at the end of a nap without requiring another input",async ({page})=>{
  await page.clock.install({time:new Date("2026-12-21T02:15:00Z")});
  await start(page);
  await act(page,"hatch");
  await act(page,"nap");
  await expect(page.locator("[data-game=feed]")).toBeDisabled();
  await page.clock.fastForward(60000);
  await expect(page.locator("[data-game=feed]")).toBeDisabled();
  await page.clock.fastForward(16*60000);
  await expect(page.locator("[data-game=feed]")).toBeEnabled();
  await expect(page.locator("[data-game=nap]")).toHaveAccessibleName("Nap");
  await expect(page.locator("[data-game=nap] .pet-action span")).toHaveText("100%");
});

test("choosing a shell unlocks a larger matching game and survives leaving the lagoon",async ({page})=>{
  const state={version:1,stage:2,stars:60,rounds:15,form:"",rest:0,food:75,joy:87,shell:80,energy:70};
  await page.addInitScript(([key,state])=>localStorage.setItem(key,JSON.stringify({...state,at:Date.now()})),[key,state]);
  await start(page);
  await act(page,"evolve");
  await act(page,"help");
  await page.locator("#pet-guide button").tap();
  await page.locator('[data-shell="moon"]').tap();
  await expect(page.locator(".pet-growth h3")).toHaveText("Moon turtle");
  await act(page,"play");
  await expect(page.locator(".pet-board button")).toHaveCount(12);
  await solve(page);
  await expect(page.locator(".pet-care")).toBeVisible();
  await page.locator("#nav [data-tab=Saved]").tap();
  await open(page);
  await expect(page.locator(".pet-growth h3")).toHaveText("Moon turtle");
  expect(await read(page)).toMatchObject({stage:3,form:"moon",stars:62,rounds:16});
});

test("a guardian can revisit all three shells and keeps the same stars",async ({page})=>{
  const state={version:1,stage:3,stars:180,rounds:45,form:"sun",rest:0,food:78,joy:100,shell:80,energy:68};
  await page.addInitScript(([key,state])=>localStorage.setItem(key,JSON.stringify({...state,at:Date.now()})),[key,state]);
  await start(page);
  await act(page,"evolve");
  await expect(page.locator(".pet-growth h3")).toHaveText("Reef guardian");
  const looks=new Set();
  for(const shell of ["moon","bloom","sun"]) {
    await act(page,"evolve");
    await page.locator(`[data-shell="${shell}"]`).tap();
    await expect(page.locator(".pet-choices")).toBeHidden();
    expect(await read(page)).toMatchObject({stage:4,form:shell,stars:180,rounds:45});
    looks.add(await scene(page).evaluate(canvas=>canvas.toDataURL()));
  }
  expect(looks.size).toBe(3);
});
