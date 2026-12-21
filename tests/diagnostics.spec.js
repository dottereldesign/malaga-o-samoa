import {test,expect} from "@playwright/test";
import {enterGuide} from "./support/guide.js";
import {validEvent} from "../diagnostics/schema.js";

test("stored inputs identify the screen at the tap, including after dialogs close", async ({page, request}) => {
  test.setTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("sou-radio-enabled","off"));
  await page.route("https://open.er-api.com/**", route => route.abort());
  await page.route("https://api.frankfurter.dev/**", route => route.abort());
  await page.goto("./");
  await enterGuide(page);
  // A click is reported at the second frame. Keep adjacent inputs separate
  // so the stored timeline can be compared directly with the audit journey.
  const settle = () => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await settle();
  const start = await page.evaluate(() => Date.now());
  const expected = [];
  async function tap(selector, screen) {
    expected.push(screen);
    await page.locator(selector).click();
    await settle();
  }
  await tap("#settings", "map");
  await tap("[data-settings-back]", "settings");
  await expect(page.locator("#map")).toBeVisible();
  await tap("#nav [data-tab=Handbook]", "map");
  await tap("[data-section=Currency]", "handbook");
  await tap("#nav [data-tab=Saved]", "currency");
  await tap("#search", "saved");
  await tap("#dialog [data-close]", "search");
  await tap("#nav [data-tab=Map]", "saved");
  await tap('#islands [data-island="Savaiʻi"]', "map");
  await tap("#menu-button", "map");
  await tap('#menu-sheet [data-tab="Trip Budget"]', "menu");
  await tap("#nav [data-tab=Map]", "trip-tools");
  await tap("#settings", "map");
  await tap("[data-command-centre]", "settings");
  await tap("[data-return]", "diagnostics");
  await tap("[data-command-centre]", "settings");
  await page.keyboard.press("Escape");
  await expect(page.locator("#dialog")).not.toBeVisible();
  await expect(page.locator("[data-command-centre]")).toBeFocused();
  await tap("[data-settings-back]", "settings");
  await expect(page.locator("#map")).toBeVisible();
  await tap("#settings", "map");
  await tap("[data-command-centre]", "settings");
  await page.locator("[data-report]").click();
  const id = (await page.locator("[data-code]").textContent()).split(" · ").at(-1);
  // The prioritised incident can arrive before the preceding queue batches.
  await expect.poll(async () => {
    const response = await request.get("./__diagnostics/v1/incidents/" + id);
    if (!response.ok()) return [];
    const {timeline} = await response.json();
    if (!timeline.some(e => e.at >= start && e.action === "search" && e.screen === "search" && e.ms >= 0)) return [];
    return timeline.filter(e => e.at >= start && e.action === "input").map(e => e.screen);
  }, {timeout:25000}).toEqual(expected);
});

test("map measurements reach the local centre and the performance dashboard",async({page,request})=>{
  test.setTimeout(90000);
  const invalid=[],errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>{
    if(r.url().endsWith("__diagnostics/v1/events")) {
      for(const e of r.postDataJSON().events) if(!validEvent(e)) invalid.push(e);
    }
  });
  await page.addInitScript(()=>{
    localStorage.setItem("sou-radio-enabled","off");
    localStorage.setItem("malaga-map-weather-v1",JSON.stringify({scene:"trade",live:false,enabled:true}));
  });
  await page.goto("./");
  await enterGuide(page);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.locator(".weather-open").click();
  await page.getByRole("button",{name:"Conditions",exact:true}).click();
  await page.locator("#weather-0").fill("45");
  await page.locator(".sky-done").click();
  await page.locator(".wave-open").click();
  await page.locator("#wave-density").fill("145");
  await page.locator(".wave-done").click();
  await page.locator("#locate").click();
  await expect(page.locator(".leaflet-popup-content")).toHaveText("Apia preview");
  await page.locator("#atlas").hover();
  await page.mouse.wheel(0,-75);
  await page.waitForTimeout(6200);
  await page.locator("#settings").click();
  await page.getByRole("button",{name:"Command centre"}).click();
  await page.locator("[data-refresh]").click();
  await expect(page.locator("[data-coverage]")).toContainText("sessions",{timeout:15000});
  expect(invalid).toEqual([]);
  const report=async()=> (await request.get("./__diagnostics/v1/summary?screen=map&style=studio")).json();
  await expect.poll(async()=> (await report()).mapHealth.map(r=>r.action),{timeout:25000}).toEqual(
    expect.arrayContaining(["frame","locate-response","locate-flight","wave-tune","weather-tune","ocean-load","land-load","input","wave-ready"]));
  const data=await report();
  expect(data.mapLog.some(r=>r.action==="locate-flight" && r.metric==="frame_p95" && r.frames>0 && r.ms>0)).toBe(true);
  expect(data.mapLog.some(r=>r.scene?.waves?.[1]===145 && r.scene?.sky?.[0]===45)).toBeTruthy();
  expect(data.mapProfiles.some(r=>r.mix.join("/")==="23/11/38")).toBeTruthy();
  await page.goto("./__diagnostics/command");
  await expect(page.locator("#profiles")).toContainText("23 / 11 / 38");
  await expect(page.locator("#layers")).toContainText("weather-tune");
  await page.locator('[name="ocean"]').selectOption("23");
  await page.locator('[name="land"]').selectOption("11");
  await page.locator('[name="icons"]').selectOption("38");
  const filtered=page.waitForResponse(r=>r.url().includes("ocean=23&land=11&icons=38"));
  await page.locator("#filters button").click();
  expect((await filtered).ok()).toBeTruthy();
  await expect(page.locator("#profiles")).toContainText("23 / 11 / 38");
  expect(errors).toEqual([]);
});

test("local command centre recovers queued incidents after a collector outage", async ({page,request}) => {
  await page.addInitScript(() => localStorage.setItem("sou-radio-enabled","off"));
  let offline = true;
  const sent = [];
  await page.route("**/__diagnostics/v1/events", async route => {
    sent.push(...route.request().postDataJSON().events);
    if (offline) return route.fulfill({status:503,body:"unavailable"});
    return route.continue();
  });
  await page.goto("./");
  await enterGuide(page);
  await page.locator("#settings").click();
  await page.getByRole("button",{name:"Command centre"}).click();
  await page.getByRole("button",{name:"Create incident code"}).click();
  const code = page.locator("[data-code]");
  await expect(code).toContainText("Incident code");
  const id = (await code.textContent()).split(" · ").pop();
  await expect(page.locator("[data-queue]")).toContainText("Waiting to retry");
  offline = false;
  await page.getByRole("button",{name:"Refresh",exact:true}).click();
  await expect.poll(async () => (await request.get("./__diagnostics/v1/incidents/"+id)).status()).toBe(200);
  for (const event of sent) {
    expect(Object.keys(event)).not.toEqual(expect.arrayContaining(["url"]));
    expect(JSON.stringify(event)).not.toContain("Lalomanu");
  }
  const dashboard = await request.get("./__diagnostics/command");
  expect(dashboard.ok()).toBeTruthy();
  await page.locator("[data-enabled]").uncheck();
  await expect(page.locator("[data-report]")).toBeDisabled();
  await page.getByRole("button",{name:"Back to Settings"}).click();
  await expect(page.getByRole("button",{name:"Command centre"})).toBeFocused();
});

test("pausing recording in another tab clears waiting incidents and updates the open centre", async ({context}) => {
  await context.addInitScript(() => localStorage.setItem("sou-radio-enabled","off"));
  let outage = true;
  const sentAfterPause = [];
  await context.route("**/__diagnostics/v1/events", async route => {
    const events = route.request().postDataJSON().events;
    if (outage) return route.fulfill({status:503, body:"unavailable"});
    sentAfterPause.push(...events);
    return route.fulfill({json:{accepted:events.map(e=>e.id)}});
  });
  const [a,b] = await Promise.all([context.newPage(),context.newPage()]);
  await Promise.all([a,b].map(async page => {
    await page.goto("./");
    await enterGuide(page);
    await page.locator("#settings").click();
    await page.getByRole("button", {name:"Command centre"}).click();
  }));
  await a.getByRole("button", {name:"Create incident code"}).click();
  await expect(a.locator("[data-queue]")).toContainText("Waiting to retry");
  const code = (await a.locator("[data-code]").textContent()).split(" · ").at(-1);
  await b.locator("[data-enabled]").uncheck();
  await expect(a.locator("[data-enabled]")).not.toBeChecked();
  await expect(a.locator("[data-report]")).toBeDisabled();
  await expect(a.locator("[data-code]")).toBeEmpty();
  outage = false;
  await b.locator("[data-enabled]").check();
  await expect(a.locator("[data-enabled]")).toBeChecked();
  await a.getByRole("button", {name:"Create incident code"}).click();
  await expect.poll(() => sentAfterPause.some(e=>e.action==="incident")).toBe(true);
  expect(sentAfterPause.some(e=>e.incident===code)).toBe(false);
});

test("queued incidents and a bounded loss count fit the remaining daily allowance", async ({page}) => {
  await page.addInitScript(() => localStorage.setItem("sou-radio-enabled","off"));
  const deliveries = [];
  // The startup timer can already be flushing when the centre opens. Reset
  // the capture inside the same lock as the budget fixture, after that flush.
  await page.exposeFunction("resetCapturedBatches", () => { deliveries.length = 0; });
  await page.route("**/__diagnostics/v1/events", route => {
    const events = route.request().postDataJSON().events;
    deliveries.push(...events);
    return route.fulfill({json:{accepted:events.map(e=>e.id)}});
  });
  await page.goto("./");
  await enterGuide(page);
  await page.locator("#settings").click();
  await page.getByRole("button", {name:"Command centre"}).click();
  await expect(page.locator("[data-enabled]")).toBeEnabled();
  const release = await page.locator('meta[name="guide-release"]').getAttribute("content");
  // Leave 600 bytes for two 40-character release IDs. Exercise the same
  // boundary in local builds, where both release strings are shorter.
  const remaining = 600 - 2 * (40 - release.length);
  await page.evaluate(remaining => navigator.locks.request("malaga-diagnostic-delivery", () => new Promise((resolve,reject) => {
    const req = indexedDB.open("malaga-diagnostics", 2);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(["traffic","queue"],"readwrite");
      const now = Date.now(), session = crypto.randomUUID();
      const traffic = tx.objectStore("traffic"), queue = tx.objectStore("queue");
      traffic.clear();
      traffic.put({id:"budget",at:now,bytes:8*1024*1024-remaining});
      queue.clear();
      for (let i=0;i<208;i++) queue.put({id:crypto.randomUUID(),session,at:now-1000+i,
        screen:"map",action:"open",result:"ok",engine:"chromium",motion:"reduced",release:"local"});
      tx.oncomplete = () => {
        db.close();
        window.resetCapturedBatches().then(() => {
          document.querySelector("[data-report]").click();
          resolve();
        }, reject);
      };
      tx.onabort = () => reject(tx.error);
    };
  })),remaining);
  await expect.poll(() => deliveries.some(e=>e.action==="incident")).toBe(true);
  expect(deliveries[0].action).toBe("incident");
  expect(deliveries[0].release).toBe(release);
  expect(deliveries[0].incident).toBeTruthy();
  expect(deliveries.every(e=>validEvent(e))).toBe(true);
  expect(Buffer.byteLength(JSON.stringify({events:deliveries}))).toBeLessThanOrEqual(remaining);
  const counts = deliveries.filter(e=>e.action==="drop");
  expect(counts.length).toBe(1);
  expect(counts[0].value).toBeGreaterThanOrEqual(8);
  await page.getByRole("button",{name:"Refresh",exact:true}).click();
  await expect(page.locator("[data-queue]")).toContainText("Delivery resumes");
});
