import {test,expect} from "@playwright/test";
import {validEvent} from "../diagnostics/schema.js";

test.use({hasTouch:true, serviceWorkers:"block"});
// Match the radio suite's AAC-capable Linux browser.
if (process.env.GITHUB_ACTIONS && process.platform === "linux") test.use({channel:"chrome"});

test("the welcome still paints the three light masks without a worker",async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem("sou-radio-enabled","off");
    window.Worker = class extends Worker {
      constructor(url,options) {
        if (String(url).includes("pulse-worker")) throw new Error("No graphics worker");
        super(url,options);
      }
    };
  });
  await page.goto("./");
  await page.locator(".logo-start").tap();
  const pulse=page.locator(".welcome-pulse");
  await expect(pulse).toHaveCount(3);
  const shapes=await pulse.evaluateAll(nodes=>nodes.map(node=>{
    const [animation]=node.getAnimations();
    return [node.width,node.height,animation.effect.getTiming().duration];
  }));
  expect(shapes).toEqual(Array(3).fill([480,480,1600]));
  await expect(page.locator(".framing-flag")).toBeVisible();
});

test("opening playback remains gesture gated, shares one output and reports startup phases",async({page})=>{
  const events=[];
  await page.route("**/__diagnostics/v1/events",async route=>{
    events.push(...route.request().postDataJSON().events);
    await route.continue();
  });
  await page.addInitScript(()=>{
    window.outputs = 0;
    window.AudioContext = class extends AudioContext {
      constructor(...args) { super(...args); window.outputs++; }
    };
  });
  await page.goto("./");
  await expect(page.locator(".logo-start-hint")).toHaveCSS("opacity","1");
  await expect(page.locator(".sou-audio")).toHaveJSProperty("paused",true);
  await page.locator(".logo-start").tap();
  await expect(page.locator("#intro-next")).toBeVisible({timeout:15000});
  expect(await page.evaluate(()=>window.outputs)).toBe(1);
  await expect.poll(()=>events.filter(e=>e.result==="ok" && e.ms!=null).map(e=>e.action),
    {timeout:12000}).toEqual(expect.arrayContaining(["pulse-prepare","pulse-play","audio-ready","audio-cue","audio-clock","guide-ready","continue-ready"]));
  expect(events.filter(e=>!validEvent(e))).toEqual([]);
  const tap=events.find(e=>e.action==="logo-tap");
  const ready=events.find(e=>e.action==="continue-ready");
  expect(Math.abs(ready.at-tap.at-ready.ms)).toBeLessThan(100);
});
