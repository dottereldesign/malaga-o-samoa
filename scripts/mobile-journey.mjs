import assert from "node:assert/strict";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {cp, mkdtemp, readFile, rename, rm, writeFile} from "node:fs/promises";
import {chromium, webkit, expect} from "@playwright/test";
import {preview} from "vite";
import {enterGuide, findPlace} from "../tests/support/guide.js";

const [engine = "chromium", minutesText = "20", output] = process.argv.slice(2);
const minutes = Number(minutesText);
const pipeline=process.env.MALAGA_MAP_RENDERER;
if (pipeline && !["classic","gpu"].includes(pipeline)) throw Error("MALAGA_MAP_RENDERER must be classic or gpu.");
if (!["chromium","webkit"].includes(engine) || !Number.isFinite(minutes) || minutes <= 0) {
  throw Error("Usage: node scripts/mobile-journey.mjs chromium|webkit minutes [output.json]");
}
const folder = await mkdtemp(join(tmpdir(), "malaga-journey-"));
process.env.MALAGA_DIAGNOSTICS_DB = join(folder, "synthetic.sqlite");
const report = {source:"synthetic", at:new Date().toISOString(), device:"emulated touch viewport", engine, minutes, rounds:[], errors:[]};
async function saveReport() {
  if (!output) return;
  const temp=output+"."+process.pid+".tmp";
  await writeFile(temp,JSON.stringify(report,null,2));
  await rename(temp,output);
}
let browser, server;
try {
  const dist = join(folder, "dist");
  await cp(new URL("../dist/",import.meta.url), dist, {recursive:true});
  report.release = JSON.parse(await readFile(join(dist,"guide-release.json"),"utf8")).commit;
  server = await preview({logLevel:"error", build:{outDir:dist},preview:{host:"127.0.0.1",port:0}});
  browser = await ({chromium,webkit})[engine].launch();
  report.browserVersion=browser.version();
  const context = await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  report.pipeline=pipeline || "default";
  await context.addInitScript(choice => {
    if(choice) localStorage.setItem("malaga-map-renderer-v1",choice);
    localStorage.setItem("sou-radio-enabled","off");
    localStorage.setItem("malaga-local-diagnostics","off");
  },pipeline??null);
  const page = await context.newPage();
  page.on("pageerror",err=>report.errors.push(err.message));
  const nav = name => page.locator("#nav").getByRole("button",{name,exact:true});
  const started = Date.now();
  await page.goto("http://127.0.0.1:"+server.httpServer.address().port+server.config.base);
  await enterGuide(page);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  for (const place of ["Lalomanu","Piula Cave Pool"]) {
    await findPlace(page,place);
    await page.locator("#card").getByRole("button",{name:"Save",exact:true}).tap();
    await expect(page.locator("#card [aria-pressed=true]")).toBeVisible();
  }
  await nav("Saved").tap();
  const list = page.getByRole("list",{name:"Saved places"});
  const grip = list.getByRole("button",{name:"Reorder Piula Cave Pool"});
  await grip.focus();
  await page.keyboard.press("Enter");
  await list.getByRole("button",{name:"Move up"}).focus();
  await page.keyboard.press("Enter");
  await expect(grip).toBeFocused();
  await expect(list.locator("li").first()).toContainText("Piula Cave Pool");
  await expect(page.locator("#page [role=status]")).toContainText("position 1 of 2");
  const enlarged = await page.addStyleTag({content:"html { font-size: 200% !important }"});
  for (const name of ["Map","Handbook","Saved","Menu"]) await expect(nav(name)).toBeInViewport();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await list.getByRole("button",{name:/Piula Cave Pool/}).first().press("Enter");
  await expect(page.locator("#card h2")).toHaveText("Piula Cave Pool");
  await enlarged.evaluate(el=>el.remove());
  await page.emulateMedia({reducedMotion:"no-preference"});
  if(pipeline) await page.waitForFunction(choice=>document.documentElement.dataset.mapActive===choice,pipeline,{timeout:15000});
  const session = engine==="chromium" ? await context.newCDPSession(page) : null;
  if (session) await session.send("Performance.enable");
  async function retainedResources() {
    await session.send("HeapProfiler.collectGarbage");
    const {metrics}=await session.send("Performance.getMetrics");
    return Object.fromEntries(metrics.filter(m=>["Nodes","JSEventListeners","JSHeapUsedSize"].includes(m.name))
      .map(m=>[m.name,m.value]));
  }
  do {
    await nav("Map").tap();
    await page.locator("#map").tap({position:{x:18,y:55}});
    await expect(page.locator("#card")).toBeHidden();
    await page.getByRole("button",{name:"Savaiʻi",exact:true}).tap();
    await page.waitForTimeout(150);
    await page.getByRole("button",{name:"Upolu",exact:true}).tap();
    await page.waitForTimeout(1600);
    const sample = await page.evaluate(()=>new Promise(resolve=>{
      const gaps=[];
      requestAnimationFrame(start=>{
        document.querySelector('[data-island="Savaiʻi"]').click();
        let last=start;
        function frame(now){
          gaps.push(now-last); last=now;
          if(now-start<1400) return requestAnimationFrame(frame);
          gaps.sort((a,b)=>a-b);
          resolve({frames:gaps.length,frameP95Ms:Math.round(gaps[Math.ceil(gaps.length*.95)-1])});
        }
        requestAnimationFrame(frame);
      });
    }));
    await page.getByRole("button",{name:"Filter places"}).tap();
    await page.getByRole("button",{name:"Close",exact:true}).tap();
    await nav("Menu").tap();
    await page.getByRole("button",{name:"Travel & Accommodation"}).tap();
    await expect(page.getByLabel("Travel agent")).toBeVisible();
    await page.getByRole("button",{name:"Browse Upolu stays"}).tap();
    await page.getByRole("searchbox",{name:"Search stays by name"}).fill("Taufua");
    await expect(page.locator(".stay-list article")).toContainText(["Taufua Beach Fales"]);
    await page.getByRole("button",{name:"Close",exact:true}).tap();
    await nav("Handbook").tap();
    await nav("Saved").tap();
    await expect(list.locator("li").first()).toContainText("Piula Cave Pool");
    await list.locator("[data-place=lalomanu]").tap();
    await expect(page.locator("#card h2")).toHaveText("Lalomanu");
    await page.waitForTimeout(1600);
    Object.assign(sample, await page.evaluate(()=>({
      mapNodes:document.querySelectorAll("#map *").length,
      panes:document.querySelectorAll(".leaflet-pane").length,
      markers:document.querySelectorAll(".leaflet-marker-icon").length,
      activeAnimations:document.getAnimations().filter(a=>a.playState==="running").length,
      mediaPlayers:document.querySelectorAll("audio").length
    })));
    if(session){
      const {metrics}=await session.send("Performance.getMetrics");
      Object.assign(sample,Object.fromEntries(metrics.filter(v=>["JSHeapUsedSize","JSEventListeners","Nodes"].includes(v.name)).map(v=>[v.name,v.value])));
      if (!report.rounds.length) report.firstRetained=await retainedResources();
      await session.send("Page.setWebLifecycleState",{state:"frozen"});
      await new Promise(resolve=>setTimeout(resolve,300));
      await session.send("Page.setWebLifecycleState",{state:"active"});
    }
    sample.elapsedSeconds=Math.round((Date.now()-started)/1000);
    if(pipeline) assert.equal(await page.evaluate(()=>document.documentElement.dataset.mapActive),pipeline);
    report.rounds.push(sample);
    await saveReport();
    if (Date.now()-started+20000 < minutes*60000) await page.waitForTimeout(15000);
  } while(Date.now()-started < minutes*60000);
  if (session) report.lastRetained=await retainedResources();
  await context.setOffline(true);
  if (engine==="chromium") { await page.reload(); await enterGuide(page); }
  await nav("Saved").tap();
  await expect(list.locator("li").first()).toContainText("Piula Cave Pool");
  await expect(list.locator("li")).toHaveCount(2);
  assert.deepEqual(report.errors,[]);
  for (const key of ["panes","mediaPlayers"]) {
    assert.ok(report.rounds.every(sample=>sample[key]===report.rounds[0][key]),key+" accumulated across visits");
  }
  report.firstCrossingP95Ms=report.rounds[0].frameP95Ms;
  report.lastCrossingP95Ms=report.rounds.at(-1).frameP95Ms;
  report.offlineCheck=engine==="chromium" ? "reopened from offline cache" : "offline navigation in open session";
  report.passed=true;
} catch(error) {
  report.failure=error.message;
  process.exitCode=1;
} finally {
  await saveReport();
  console.log(JSON.stringify(report,null,2));
  await browser?.close();
  if(server){server.httpServer.closeAllConnections();await new Promise(resolve=>server.httpServer.close(resolve));}
  await rm(folder,{recursive:true,force:true,maxRetries:5,retryDelay:300});
}
