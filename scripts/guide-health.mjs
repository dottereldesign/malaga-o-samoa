import {writeFile} from "node:fs/promises";
import {chromium, firefox, webkit, expect} from "@playwright/test";
import {enterGuide, findPlace} from "../tests/support/guide.js";

const [url, output] = process.argv.slice(2);
if (!url || !output) throw Error("Pass the published guide URL and output JSON path.");
const engine = process.env.GUIDE_PROBE_ENGINE || "chromium";
const result = {at:new Date().toISOString(), source:"synthetic", engine, status:"failed", checks:[]};
let browser;
async function check(name, action) {
  const started = performance.now();
  try {
    await action();
    result.checks.push({name, status:"ok", ms:Math.round(performance.now() - started)});
  } catch (e) {
    result.checks.push({name, status:"failed", ms:Math.round(performance.now() - started)});
    throw e;
  }
}
try {
  browser = await ({chromium, firefox, webkit})[engine].launch();
  const context = await browser.newContext({viewport:{width:390,height:844}, reducedMotion:"reduce"});
  await context.addInitScript(() => {
    localStorage.setItem("sou-radio-enabled","off");
    localStorage.setItem("malaga-local-diagnostics","off");
  });
  const page = await context.newPage();
  let faults = 0;
  page.on("pageerror", () => faults++);
  await check("published release", async () => {
    const response = await context.request.get(new URL("guide-release.json",url).href, {timeout:30000});
    expect(response.ok()).toBe(true);
    const {commit} = await response.json();
    expect(commit).toMatch(/^(?:local|[a-f0-9]{7,40})$/);
    if (process.env.EXPECTED_RELEASE) expect(commit).toBe(process.env.EXPECTED_RELEASE);
    result.release = commit;
  });
  await check("onboarding and map", async () => {
    expect((await page.goto(url)).ok()).toBe(true);
    await expect(page.locator('meta[name="guide-release"]')).toHaveAttribute("content",result.release);
    await enterGuide(page);
    await expect(page.locator("#map .leaflet-image-layer").first()).toBeVisible();
  });
  await check("save a place", async () => {
    await findPlace(page,"Lalomanu");
    await page.locator("#card").getByRole("button",{name:"Save",exact:true}).click();
    await expect(page.locator("#card").getByRole("button",{name:"Saved",exact:true})).toBeVisible();
  });
  await check("offline core", async () => {
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, {timeout:90000});
    const health = await page.evaluate(() => new Promise((resolve,reject) => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => reject(Error("worker timeout")),6000);
      channel.port1.onmessage = e => { clearTimeout(timer); channel.port1.close(); resolve(e.data); };
      navigator.serviceWorker.controller.postMessage({type:"offline-health"},[channel.port2]);
    }));
    expect(health.coreReady).toBe(true);
    result.packs = health.packs;
  });
  // Playwright's WebKit offline emulation rejects navigation before the worker
  // receives it on Windows. CI exercises actual network loss in the worker fixture.
  const emulateOffline = engine !== "webkit";
  await check(emulateOffline ? "saved after offline reload" : "saved after worker-served reload", async () => {
    if (emulateOffline) await context.setOffline(true);
    expect((await page.reload()).fromServiceWorker()).toBe(true);
    await enterGuide(page);
    await page.getByRole("button",{name:"Saved",exact:true}).click();
    await expect(page.locator("#page")).toContainText("Lalomanu");
    expect(faults).toBe(0);
  });
  result.status = "ok";
} catch (e) { console.error(e.message); process.exitCode = 1; }
finally {
  await browser?.close();
  await writeFile(output, JSON.stringify(result,null,2) + "\n");
}
