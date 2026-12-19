// Run after npm run build. Default: one warm-up and ten alternating pairs,
// followed by a separate visual pass. Use --pairs 1 --quick for a smoke test.
import {parseArgs} from "node:util";
import {cp,mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {chromium,webkit,firefox,expect} from "@playwright/test";
import {preview} from "vite";
import {enterGuide,findPlace} from "../tests/support/guide.js";
import {rendererDirectory,saveRendererReport} from "../diagnostics/lab.js";

const {values:{pairs,quick,engine}}=parseArgs({options:{
  pairs:{type:"string",default:"10"},quick:{type:"boolean",default:false},engine:{type:"string",default:"chromium"},
}});
const count=Number(pairs);
if(!Number.isInteger(count)||count<1||count>100||!["chromium","webkit","firefox"].includes(engine))
  throw Error("Use --pairs 1..100 [--quick] [--engine chromium|webkit|firefox]");
const directory=rendererDirectory();
const folder=await mkdtemp(join(tmpdir(),"malaga-renderer-"));
process.env.MALAGA_DIAGNOSTICS_DB=join(folder,"synthetic.sqlite3");
const dist=join(folder,"dist");
const report={
  schema:1,source:"synthetic",scenario:"renderer-compare",at:new Date().toISOString(),
  pairs:count,quick,status:"running",failures:0,summary:[],trials:[],
  fixture:"390x844 @2x touch, full motion, overcast, default waves, warm map, radio and diagnostics off",
};
let browser,server,url;

// Observe only DOM writes during movement. Reading geometry every frame would
// force layout and interfere with the very stutter we are measuring.
async function measure(page,selector) {
  await page.evaluate(()=>{
    window.flight=new Promise(resolve=>{
      document.addEventListener("click",event=>{
        const map=document.querySelector("#map");
        const atlas=document.querySelector("#atlas");
        const counters=document.querySelector(".studio-motion canvas")?.__mapStats;
        const before=counters && {...counters};
        const draws=[];
        const start=event.timeStamp;
        let first,change,latest,invalid=document.hidden,finished=false;
        const samples=[];
        const tick=()=>{latest=performance.now();change??=latest;};
        const hide=()=>{invalid=true;};
        const observer=new MutationObserver(tick);
        for(const surface of map.querySelectorAll(".leaflet-map-pane,.leaflet-image-layer,.studio-surface"))
          observer.observe(surface,{attributes:true,attributeFilter:["style","class"]});
        const transition=e=>{
          if(e.propertyName==="transform" && e.target.matches(".leaflet-image-layer,.studio-surface")) tick();
        };
        map.addEventListener("transitionend",transition,true);
        document.addEventListener("visibilitychange",hide);
        function sample(){
          if(finished) return;
          const now=performance.now();
          first??=now;
          samples.push(now);
          // Read plain JS counters, never the graphics context. A post-trial
          // snapshot alone would include ~1 second of stationary animation.
          if(counters) draws.push([counters.seaDraws,counters.cacheHits,counters.composites,counters.allocations]);
          const busy=atlas.hasAttribute("data-map-busy");
          if(now-start<1600 || samples.length<3 ||
             (now-start<5000 && (busy || (latest && (now-latest<200 || samples.at(-2)<latest))))){
            requestAnimationFrame(sample);
            return;
          }
          finished=true;
          observer.disconnect();
          map.removeEventListener("transitionend",transition,true);
          document.removeEventListener("visibilitychange",hide);
          const end=samples.findIndex(t=>t>=latest);
          if(invalid || busy || end<0 || end+1>=samples.length || now-latest<200){
            resolve({error:invalid?"interrupted":"missing or unsettled camera motion"});
            return;
          }
          const round=Math.round;
          // Include input to first rAF and the two frames straddling settlement.
          // Ignore subsequent idle frames even on very fast machines.
          const gaps=samples.slice(0,end+2).map((v,i)=>v-(i?samples[i-1]:start)).sort((a,b)=>a-b);
          const pct=p=>round(gaps[Math.ceil(gaps.length*p)-1]);
          // Keep the historical combined metric. Also isolate intervals
          // between the first camera write and arrival from input latency
          // and the final redraw. Sparse flights can have no such intervals.
          const begin=samples.findIndex(t=>t>=change);
          const moving=samples.slice(begin+1,end+1).map((v,i)=>round(v-samples[begin+i]));
          const gpuWork=before && Object.fromEntries(["seaDraws","cacheHits","composites","allocations"]
            .map((key,i)=>[key,draws[end+1][i]-before[key]]));
          resolve({
            firstRafMs:round(first-start),firstCameraWriteMs:round(change-start),
            motionMs:round(latest-change),settleMs:round(samples[end+1]-start),
            movingFrameGapsMs:moving,arrivalFrameMs:round(samples[end+1]-samples[end]),gpuWork,
            frames:gaps.length,p50:pct(.5),p95:pct(.95),p99:pct(.99),worst:pct(1),
            overMs:[33,50,100,150].map(limit=>gaps.filter(ms=>ms>limit).length),
            excess60HzMs:round(gaps.reduce((n,gap)=>n+Math.max(0,gap-1000/60),0)),
          });
        }
        requestAnimationFrame(sample);
      },{once:true,capture:true});
    });
  });
  await page.locator(selector).click();
  const result=await page.evaluate(()=>Promise.race([
    window.flight,new Promise(resolve=>setTimeout(()=>resolve({error:"motion timed out"}),9000)),
  ]));
  if(result.error) throw Error(result.error);
  return result;
}

function summarise(){
  const median=values=>{
    if(!values.length) return null;
    values.sort((a,b)=>a-b);
    return (values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2;
  };
  return ["island","saved"].map(journey=>{
    const deltas=[];
    for(let pair=1;pair<=count;pair++){
      const rows=report.trials.filter(t=>t.pass==="timing"&&t.pair===pair&&t.status==="complete");
      const classic=rows.find(t=>t.requested==="classic")?.[journey];
      const gpu=rows.find(t=>t.requested==="gpu")?.[journey];
      if(!classic||!gpu) continue;
      deltas.push({pair,classicP95:classic.p95,gpuP95:gpu.p95,classicWorst:classic.worst,gpuWorst:gpu.worst,
        deltaWorst:gpu.worst-classic.worst,deltaP95:gpu.p95-classic.p95});
    }
    const metrics=Object.fromEntries(["classicP95","gpuP95","classicWorst","gpuWorst","deltaWorst","deltaP95"]
      .map(k=>[k,median(deltas.map(row=>row[k]))]));
    return {journey,pairs:deltas.length,wins:deltas.filter(row=>row.deltaWorst<0).length,...metrics,deltas};
  });
}

async function trial(requested,pair,pass){
  const started=Date.now();
  const row={pass,pair,requested,status:"running"};
  report.trials.push(row);
  console.log(pass,pair,requested);
  const context=await browser.newContext({
    viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:engine!=="firefox",
    hasTouch:true,locale:"en-NZ",serviceWorkers:"block",
  });
  try {
    await context.addInitScript(choice=>{
      localStorage.setItem("malaga-map-renderer-v1",choice);
      localStorage.setItem("malaga-saved",JSON.stringify(["lalomanu"]));
      localStorage.setItem("malaga-map-weather-v1",JSON.stringify({scene:"overcast",live:false,enabled:true}));
      localStorage.setItem("malaga-local-diagnostics","off");
      localStorage.setItem("sou-radio-enabled","off");
      // Repeatable rain sheet generation in this disposable profile only.
      let seed=37;
      Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
    },requested);
    const page=await context.newPage();
    const errors=[];
    page.on("pageerror",error=>errors.push(error.name));
    page.setDefaultTimeout(20000);
    await page.goto(url);
    await enterGuide(page);
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.waitForFunction(choice=>document.documentElement.dataset.mapActive===choice &&
      document.querySelector(".studio-motion canvas") && !document.querySelector(".leaflet-zoom-anim"),requested);
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    const active=async()=>{
      const state=await page.evaluate(()=>{
        const canvas=document.querySelector(".studio-motion canvas");
        return {pipeline:document.documentElement.dataset.mapActive,stats:canvas?.__mapStats,
          width:canvas?.width,height:canvas?.height};
      });
      (row.resources??=[]).push(state);
      row.effective=state.pipeline;
      if(row.effective!==requested) throw Error("renderer mismatch");
    };
    await active();
    await page.waitForTimeout(900);
    const capture=async name=>{
      const filename=report.at.replaceAll(":","-")+"-"+requested+"-"+name+".png";
      await page.screenshot({path:join(directory,filename)});
      (row.captures??=[]).push(filename);
    };
    if(pass==="visual") await capture("overview");
    const journey=async(name,selector)=>{
      if(pass==="visual"){
        await page.locator(selector).click();
        await page.waitForTimeout(1800);
        await capture(name);
      } else row[name]=await measure(page,selector);
      await active();
    };
    await journey("island",'[data-island="Savaiʻi"]');
    await findPlace(page,"Lalomanu");
    await expect(page.locator("#card h2")).toHaveText("Lalomanu");
    await page.locator('#nav [data-tab="Saved"]').click();
    await page.waitForTimeout(900);
    await journey("saved",'#page [data-place="lalomanu"]');
    await expect(page.locator("#card h2")).toHaveText("Lalomanu");
    const pin=await page.locator("#map .placepin.chosen").boundingBox();
    const atlas=await page.locator("#atlas").boundingBox();
    row.offsetPx=Math.round(Math.hypot(pin.x+pin.width/2-atlas.x-atlas.width/2,pin.y+pin.height/2-atlas.y-atlas.height/2)*100)/100;
    if(row.offsetPx>3) throw Error("off-centre arrival");
    if(errors.length) throw Error("page error "+errors[0]);
    row.status="complete";
  } catch(error) {
    row.status="failed";
    row.reason=error.message.split("\n")[0].slice(0,160);
    report.failures++;
    console.error(row.reason);
  } finally {
    row.elapsedMs=Date.now()-started;
    await context.close();
    report.summary=summarise();
    await saveRendererReport(directory,report);
  }
}

try {
  await cp(process.env.MALAGA_BUILD_DIR || "dist",dist,{recursive:true});
  const {commit,dirty}=JSON.parse(await readFile(join(dist,"guide-release.json"),"utf8"));
  report.release=commit;
  report.dirty=dirty;
  report.build=(await readFile(join(dist,"index.html"),"utf8")).match(/name="guide-build" content="([a-f0-9]{16})"/)?.[1];
  server=await preview({logLevel:"error",build:{outDir:dist},preview:{port:0,host:"127.0.0.1"}});
  url="http://127.0.0.1:"+server.httpServer.address().port+server.config.base;
  browser=await ({chromium,webkit,firefox})[engine].launch();
  report.profile=engine+" "+browser.version()+" · 390x844@2 · untraced";
  const modes=["classic","gpu"];
  if(!quick) for(const mode of modes) await trial(mode,0,"warmup");
  for(let pair=1;pair<=count;pair++){
    for(const mode of pair%2 ? modes : [...modes].reverse()) await trial(mode,pair,"timing");
    if(!report.summary[0].pairs && report.failures>=2) break;
  }
  if(!quick) for(const mode of modes) await trial(mode,0,"visual");
  report.status=report.failures ? "incomplete" : "complete";
  if(report.failures) process.exitCode=1;
} catch(error) {
  report.status="aborted";
  throw error;
} finally {
  report.durationMs=Date.now()-Date.parse(report.at);
  console.log(await saveRendererReport(directory,report));
  console.table(report.summary.map(({deltas,...row})=>row));
  await browser?.close();
  if(server){server.httpServer.closeAllConnections();await new Promise(resolve=>server.httpServer.close(resolve));}
  await rm(folder,{recursive:true,force:true,maxRetries:4,retryDelay:250});
}
