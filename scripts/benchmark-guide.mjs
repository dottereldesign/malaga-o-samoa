import { chromium } from "@playwright/test";
import { preview } from "vite";
import { mkdtemp, rm, readFile, cp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { enterGuide, tapPortrait } from "../tests/support/guide.js";

const modes = process.argv.slice(2);
if (!modes.length) modes.push("off", "on");
if (modes.some(mode => !["off","on"].includes(mode))) throw Error("Use off, on, or both.");
const folder = await mkdtemp(path.join(tmpdir(), "malaga-benchmark-"));
process.env.MALAGA_DIAGNOSTICS_DB = path.join(folder, "synthetic.sqlite");
const median = values => {
  const sorted = [...values].sort((a,b) => a-b);
  return (sorted[Math.floor((sorted.length-1)/2)] + sorted[Math.floor(sorted.length/2)])/2;
};
const result = {source:"synthetic", at:new Date().toISOString(), cpuThrottle:4, viewport:"390x844@2", runs:{}};
for (const mode of modes) result.runs[mode] = {startup:[], crossings:{}};
let server, browser;
try {
  const buildDir=path.join(folder,"dist");
  await cp(new URL("../dist/",import.meta.url),buildDir,{recursive:true});
  server = await preview({logLevel:"error",build:{outDir:buildDir},preview:{host:"127.0.0.1",port:0}});
  const url = "http://127.0.0.1:"+server.httpServer.address().port+server.config.base;
  browser = await chromium.launch();
  result.browser = browser.version();
  result.build = JSON.parse(await readFile(path.join(buildDir,"guide-release.json"),"utf8"));
  async function setup(mode){
    const context = await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,reducedMotion:"no-preference"});
    await context.addInitScript(mode=>{
      localStorage.setItem("sou-radio-enabled","off");
      localStorage.setItem("malaga-local-diagnostics",mode);
      window.benchTasks=[];
      new PerformanceObserver(list=>{for(const task of list.getEntries())window.benchTasks.push(task.duration);}).observe({type:"longtask",buffered:true});
    }, mode);
    const page=await context.newPage();
    const session=await context.newCDPSession(page);
    await session.send("Emulation.setCPUThrottlingRate",{rate:4});
    await page.goto(url,{waitUntil:"domcontentloaded"});
    return {context,page,session};
  }
  for(let run=0;run<3;run++){
    for(const mode of run%2?[...modes].reverse():modes){
      const {context,page}=await setup(mode);
      await tapPortrait(page);
      await page.locator("#intro-next").waitFor({state:"visible",timeout:45000});
      result.runs[mode].startup.push(await page.evaluate(()=>({
        getStartedMs:Math.round(performance.now()),longTaskCount:window.benchTasks.length,
        maxLongTaskMs:Math.max(0,...window.benchTasks)
      })));
      await context.close();
    }
  }
  const styles=["studio","kingdom","watercolour","golden-hour"];
  const contexts=new Map();
  for(const mode of modes){
    const env=await setup(mode);
    await enterGuide(env.page);
    await env.page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await env.page.emulateMedia({reducedMotion:"no-preference"});
    await env.session.send('Page.setWebLifecycleState',{state:'frozen'});
    contexts.set(mode,env);
  }
  for(const sequence of [styles,[...styles].reverse()]){
    for (const style of sequence){
      for (const mode of sequence===styles?modes:[...modes].reverse()){
        const {page,session}=contexts.get(mode);
        await session.send('Page.setWebLifecycleState',{state:'active'});
        await page.bringToFront();
        await page.getByRole("button",{name:"Settings"}).click();
        await page.locator('[data-collection="'+(style === "studio" ? "studio" : "original")+'"]').click();
        if (style !== "studio") await page.locator('[name="map-appearance"][value="'+style+'"]').check();
        await page.getByRole("button",{name:"Close",exact:true}).click();
        await page.waitForTimeout(500);
        const samples=result.runs[mode].crossings[style]??=[];
        for (const island of ["Savaiʻi","Upolu","Savaiʻi","Upolu"]){
          const measurement=await page.evaluate(island=>new Promise(resolve=>{
            const button=[...document.querySelectorAll("[data-island]")].find(el=>el.dataset.island===island);
            const gaps=[];
            requestAnimationFrame(start=>{
              let prev=start;
              button.click();
              const tick=now=>{
                gaps.push(now-prev);prev=now;
                if(now-start<1200)return requestAnimationFrame(tick);
                gaps.sort((a,b)=>a-b);
                resolve({island,frames:gaps.length,p95Ms:Math.round(gaps[Math.ceil(gaps.length*.95)-1]*10)/10,maxMs:Math.round(gaps.at(-1)*10)/10});
              };
              requestAnimationFrame(tick);
            });
          }),island);
          samples.push(measurement);
          await page.waitForTimeout(150);
        }
        await session.send('Page.setWebLifecycleState',{state:'frozen'});
      }
    }
  }
  for(const mode of modes){
    const report=result.runs[mode];
    report.medianCrossingP95Ms=Object.fromEntries(Object.entries(report.crossings).map(([style,samples])=>[style,median(samples.map(s=>s.p95Ms))]));
  }
  console.log(JSON.stringify(result,null,2));
} finally {
  await browser?.close();
  if(server){server.httpServer.closeAllConnections();await new Promise(resolve=>server.httpServer.close(resolve));}
  await rm(folder,{recursive:true,force:true,maxRetries:5,retryDelay:300});
}
