import {chromium} from "@playwright/test";
import puppeteer from "puppeteer-core";
import {startFlow} from "lighthouse";
import {preview} from "vite";
import {mkdtemp, rm, readFile, cp} from "node:fs/promises";
import path from "node:path";
import {tmpdir} from "node:os";
import {findPlace, enterGuide, startWelcome, tapPortrait} from "../tests/support/guide.js";
import {labDirectory, persistReport} from "../diagnostics/lab.js";
import {auditGuideScreens} from "./audit-screens.mjs";
import {labFailures} from "./performance-budgets.mjs";

const directory = labDirectory();
const pipeline=process.env.MALAGA_MAP_RENDERER;
if (pipeline && !["classic","gpu"].includes(pipeline)) throw Error("MALAGA_MAP_RENDERER must be classic or gpu.");
const temp = await mkdtemp(path.join(tmpdir(), "samoa-lighthouse-"));
process.env.MALAGA_DIAGNOSTICS_DB = path.join(temp, "synthetic.sqlite3");
const rows = [];
let server, browser, driver;
try {
  const buildDir = path.join(temp,"dist");
  await cp(process.env.MALAGA_BUILD_DIR || "dist",buildDir,{recursive:true});
  const {commit:release,dirty} = JSON.parse(await readFile(path.join(buildDir,"guide-release.json"),"utf8"));
  const build = (await readFile(path.join(buildDir,"index.html"),"utf8")).match(/name="guide-build" content="([a-f0-9]{16})"/)?.[1];
  server = await preview({logLevel:"error",build:{outDir:buildDir},preview:{port:0,host:"127.0.0.1"}});
  const url = "http://127.0.0.1:" + server.httpServer.address().port + server.config.base;
  browser = await puppeteer.launch({headless:true, executablePath:chromium.executablePath()});
  driver = await chromium.connectOverCDP(browser.wsEndpoint());
  const profile = "390x844@2 · mobile simulated · " + await browser.version() + " · Lighthouse " +
    JSON.parse(await readFile(new URL("../node_modules/lighthouse/package.json",import.meta.url))).version+
    (pipeline ? " · "+pipeline : "");
  const screenEmulation = {mobile:true, width:390, height:844, deviceScaleFactor:2, disabled:false};
  for (let run = 1; run <= 3; run++) {
    const context = await browser.createBrowserContext();
    const target = await context.newPage();
    const page = driver.contexts().flatMap(c => c.pages()).at(-1);
    await target.setViewport({width:390,height:844,isMobile:true,deviceScaleFactor:2,hasTouch:true});
    await target.evaluateOnNewDocument(choice => {
      if (choice) localStorage.setItem("malaga-map-renderer-v1",choice);
      localStorage.setItem("sou-radio-enabled","off");
      localStorage.setItem("malaga-local-diagnostics","off");
    },pipeline??null);
    const button = name => page.getByRole("button",{name,exact:true});
    async function measure(name, mode, action) {
      console.error(run, name);
      let interaction;
      const flow = await startFlow(target,{name, flags:{screenEmulation,
        disableStorageReset:true, onlyCategories:[mode === "snapshot" ? "accessibility" : "performance"]}});
      if (mode === "navigation") await flow.navigate(url);
      else if (mode === "snapshot") await flow.snapshot();
      else {
        await flow.startTimespan();
        await page.evaluate(() => {
          const probe = window.auditInteraction = {gaps:[]};
          const first = event => {
            probe.start = event.timeStamp;
            document.removeEventListener("click",first,true);
            document.removeEventListener("input",first,true);
            let previous = performance.now();
            const sample = now => {
              if (now >= previous) probe.gaps.push(now-previous);
              previous = now;
              probe.frame = requestAnimationFrame(sample);
            };
            probe.frame = requestAnimationFrame(time => {
              // The RAF timestamp can precede the input in the same frame.
              probe.firstFrame = performance.now() - probe.start;
              sample(time);
            });
          };
          document.addEventListener("click",first,true);
          document.addEventListener("input",first,true);
        });
        await action();
        interaction = await page.evaluate(async () => {
          await new Promise(resolve => requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          const probe = window.auditInteraction;
          cancelAnimationFrame(probe.frame);
          if (probe.start === undefined) throw Error("The interaction produced no input event.");
          const gaps = probe.gaps.sort((a,b)=>a-b);
          delete window.auditInteraction;
          return {nextFrameMs:Math.max(0,Math.round(probe.firstFrame)),observedMs:Math.round(performance.now()-probe.start),
            frameP95Ms:Math.round(gaps[Math.ceil(.95*gaps.length)-1])};
        });
        await flow.endTimespan();
      }
      const {steps:[{lhr}]} = await flow.createFlowResult();
      if (lhr.runtimeError) throw Error(name + " · " + lhr.runtimeError.message);
      const value = id => lhr.audits[id]?.numericValue;
      const cat = lhr.categories[mode === "snapshot" ? "accessibility" : "performance"];
      const score = cat?.score;
      const failures = (cat?.auditRefs || []).filter(ref => ref.weight > 0 && lhr.audits[ref.id]?.score === 0)
        .map(ref => ({audit:ref.id, elements:(lhr.audits[ref.id].details?.items || []).map(item=>item.node?.selector).filter(Boolean).slice(0,8)}));
      const auditErrors = Object.values(lhr.audits).filter(a => a.scoreDisplayMode === "error")
        .map(a => a.id);
      if (mode === "snapshot") console.error(name, "accessibility", score, JSON.stringify(failures), "audit errors", auditErrors.join(", "));
      rows.push({name,mode,run,score:score == null ? null : Math.round(score*100),lcp:value("largest-contentful-paint"),
        blocking:value("total-blocking-time"),cls:value("cumulative-layout-shift"),bytes:value("total-byte-weight"),failures,auditErrors,...interaction});
    }
    const snapshot = name => measure(name,"snapshot");
    const span = (name,action) => measure(name,"timespan",action);
    await measure("First visit","navigation");
    if (run === 1) {
      await tapPortrait(page);
      await button("Get Started").waitFor({timeout:45000});
      await snapshot("Welcome");
      await startWelcome(page,false);
      for (const [index,name] of ["Language","Guide navigation","Location demo","Place introduction","Membership"].entries()) {
        await page.locator(["#tour-language","#tour-navigation","#tour-location","#tour-places","#tour-membership"][index]).waitFor();
        if (index === 1) await page.locator('.tour-rows li:last-child[data-reveal="ready"]').waitFor({timeout:60000});
        await snapshot(name);
        if (index === 2) await button("Use my location").click();
        await page.locator("#intro-next").click();
      }
      await button("Filter places").waitFor();
      if(pipeline) await page.waitForFunction(choice=>document.documentElement.dataset.mapActive===choice,pipeline,{timeout:15000});
      await snapshot("Map");
      await span("Island switch", async () => {
        await button("Savaiʻi").click();
        await page.waitForTimeout(1600);
      });
      await span("Open filters",async () => {
        await button("Filter places").click();
        await page.getByRole("dialog").waitFor();
      });
      await snapshot("Filters");
      await page.keyboard.press("Escape");
      await page.locator('#nav [data-tab="Saved"]').click();
      await snapshot("Empty Saved");
      await button("Map").click();
      await findPlace(page,"Lalomanu");
      await page.locator("#card [data-save]").waitFor();
      await snapshot("Place card");
      await page.locator("#card [data-save]").click();
      await page.locator('#nav [data-tab="Saved"]').click();
      await snapshot("Saved");
      await span("Saved to map",async () => {
        await page.locator(".saved-list li button").first().click();
        await page.locator("#card [data-save]").waitFor();
        await page.waitForTimeout(1600);
      });
      if(pipeline && await page.evaluate(()=>document.documentElement.dataset.mapActive)!==pipeline)
        throw Error("Requested renderer was unavailable during Saved flight.");
      await button("Handbook").click();
      await snapshot("Handbook history");
      await button("Customs").click();
      await span("Expand handbook note",async () => {
        await page.locator(".handbook-note summary").first().click();
        await page.locator(".handbook-note[open]").waitFor();
      });
      await snapshot("Handbook note");
      await button("Settings").click();
      await snapshot("Settings");
      await button("Close").click();
      await button("Menu").click();
      await snapshot("Menu");
      await button("Travel & Accommodation").click();
      await button("Browse Upolu stays").click();
      await span("Search accommodation",async () => {
        await page.getByRole("searchbox",{name:"Search stays by name"}).fill("zz-no-match");
        await page.getByText("No stays match this name.").waitFor();
      });
      await snapshot("Empty accommodation search");
      await auditGuideScreens(page,snapshot);
    } else await enterGuide(page);
    await page.waitForFunction(()=>navigator.serviceWorker.controller !== null);
    await measure("Returning visit","navigation");
    await context.close();
  }
  const budgetFailures = labFailures(rows);
  const report = {schema:1,source:"synthetic",at:new Date().toISOString(),release,build,dirty,profile,rows,budgetFailures};
  console.log(await persistReport(directory,report));
  if (budgetFailures.length) {
    console.error(budgetFailures.join("\n"));
    process.exitCode=1;
  }
} finally {
  await browser?.close();
  if (server) { server.httpServer.closeAllConnections(); await new Promise(resolve=>server.httpServer.close(resolve)); }
  await rm(temp,{recursive:true,force:true,maxRetries:4,retryDelay:250});
}
