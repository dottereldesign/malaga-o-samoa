// A touch input benchmark, separate from the visitor collector and the
// scripted camera flights in renderer-compare. Run against a production build.
import {setTimeout as sleep} from "node:timers/promises";
import {parseArgs} from "node:util";
import {readFile} from "node:fs/promises";
import {resolve,join} from "node:path";
import {chromium} from "@playwright/test";
import {preview} from "vite";
import {enterGuide} from "../tests/support/guide.js";

const {values:{dist,renderer,weather,repeat,cpu,scene}}=parseArgs({options:{
  dist:{type:"string",default:"dist"},renderer:{type:"string",default:"classic"},
  weather:{type:"string",default:"both"},repeat:{type:"string",default:"3"},
  cpu:{type:"string",default:"1"},scene:{type:"string",default:"overcast"},
}});
if(!["classic","gpu"].includes(renderer) || !["on","off","both"].includes(weather)
  || !["storm","overcast","trade"].includes(scene) || !Number.isInteger(+repeat) || +repeat<1 || +repeat>50 || !(+cpu>=1 && +cpu<=10))
  throw Error("Use --renderer classic|gpu --weather on|off|both --repeat 1..50 --cpu 1..10 --scene overcast|storm|trade");
const release=JSON.parse(await readFile(join(dist,"guide-release.json"),"utf8"));
const fixture={viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,
  hasTouch:true,locale:"en-NZ",serviceWorkers:"block"};
const server=await preview({configFile:false,logLevel:"error",base:"/malaga-o-samoa/",
  build:{outDir:resolve(dist)},preview:{port:0,host:"127.0.0.1"}});
const url="http://127.0.0.1:"+server.httpServer.address().port+server.config.base;
let browser;
const trials=[];
function setup({renderer,enabled,scene}){
  localStorage.setItem("malaga-map-renderer-v1",renderer);
  localStorage.setItem("malaga-map-weather-v1",JSON.stringify({scene,live:false,enabled}));
  localStorage.setItem("malaga-local-diagnostics","off");
  localStorage.setItem("sou-radio-enabled","off");
  let seed=37;
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  // Count submitted work also on older builds without renderer counters.
  // Never synchronously query the graphics driver or measure DOM geometry.
  window.draws=0;
  for(const gl of [window.WebGLRenderingContext,window.WebGL2RenderingContext]){
    if(!gl) continue;
    const draw=gl.prototype.drawArrays;
    gl.prototype.drawArrays=function(...args){
      window.draws++;
      return draw.apply(this,args);
    };
  }
}
function startTiming(){
  const canvas=document.querySelector(".studio-motion canvas");
  const stats=canvas.__mapStats;
  const frames=[];
  const start=performance.now(),before=window.draws;
  let raf,moves=0;
  const observer=new MutationObserver(()=>moves++);
  for(const surface of document.querySelectorAll("#map .leaflet-map-pane,#map .studio-surface"))
    observer.observe(surface,{attributes:true,attributeFilter:["style"]});
  function sample(){
    frames.push(performance.now());
    raf=requestAnimationFrame(sample);
  }
  sample();
  window.stopTiming=()=>{
    cancelAnimationFrame(raf);
    observer.disconnect();
    if(document.hidden||!moves||frames.length<3||!canvas.isConnected) throw Error("Invalid gesture");
    const gaps=frames.slice(1).map((v,i)=>v-frames[i]).sort((a,b)=>a-b);
    return {frames:gaps.length,moves,draws:window.draws-before,ms:performance.now()-start,
      p50:gaps[Math.ceil(gaps.length*.5)-1],p95:gaps[Math.ceil(gaps.length*.95)-1],
      worst:gaps.at(-1),over50:gaps.filter(v=>v>50).length,
      surface:[canvas.width,canvas.height],resources:stats && {...stats}};
  };
}
async function gesture(page,cdp,points){
  const metrics=async()=>Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(m=>[m.name,m.value]));
  const send=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
  await send("touchStart",points(0));
  const start=await metrics();
  await page.evaluate(startTiming);
  // Issue a fixed 1.2 s gesture. Waiting for each touch ACK would make
  // the input rate itself depend on how slow the previous paint was.
  const pending=[],at=performance.now();
  for(let i=1;i<=72;i++){
    const delay=at+i*1000/60-performance.now();
    if(delay>=1) await sleep(delay);
    pending.push(send("touchMove",points(i/72)));
  }
  await Promise.all(pending);
  const result=await page.evaluate(()=>window.stopTiming());
  const end=await metrics();
  await page.evaluate(()=>{
    const start=performance.now();
    let last=start;
    window.settlePeak=0;
    requestAnimationFrame(function frame(){
      const now=performance.now();
      window.settlePeak=Math.max(window.settlePeak,now-last);
      last=now;
      if(now-start<600) requestAnimationFrame(frame);
    });
  });
  await send("touchEnd",[]);
  await page.waitForTimeout(750);
  result.settlePeak=await page.evaluate(()=>window.settlePeak);
  await page.waitForFunction(()=>!document.querySelector("#atlas[data-map-busy],.leaflet-zoom-anim"));
  return {...result,layouts:end.LayoutCount-start.LayoutCount,layoutMs:1000*(end.LayoutDuration-start.LayoutDuration)};
}
async function trial(enabled,round){
  const context=await browser.newContext(fixture);
  try {
    await context.addInitScript(setup,{renderer,enabled,scene});
    const page=await context.newPage();
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(url);
    await enterGuide(page);
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.waitForFunction(({renderer,enabled})=>document.documentElement.dataset.mapActive===renderer
      && document.querySelector(".studio-motion canvas") && !document.querySelector(".leaflet-zoom-anim")
      && document.querySelector(".leaflet-atmosphere-pane")?.hidden===!enabled,{renderer,enabled});
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    const cdp=await context.newCDPSession(page);
    await cdp.send("Performance.enable");
    await cdp.send("Emulation.setCPUThrottlingRate",{rate:+cpu});
    await page.waitForTimeout(1050);
    const drag=await gesture(page,cdp,t=>[{x:90+196*t,y:218+60*t,id:0}]);
    const pinch=await gesture(page,cdp,t=>[-1,1].map((dir,id)=>({x:190+dir*(45+95*t),y:270,id})));
    const reverse=await gesture(page,cdp,t=>[-1,1].map((dir,id)=>({x:190+dir*(140-95*t),y:270,id})));
    if(errors.length || await page.evaluate(()=>document.documentElement.dataset.mapActive)!==renderer)
      throw Error("Renderer failed "+errors.join(", "));
    trials.push({round,enabled,drag,pinch,reverse});
  } finally {
    await context.close();
  }
}
try {
  browser=await chromium.launch();
  for(let round=1;round<=+repeat;round++){
    const modes=weather==="both"?(round%2?[true,false]:[false,true]):[weather==="on"];
    for(const enabled of modes) await trial(enabled,round);
  }
  console.log(JSON.stringify({scenario:"synthetic-touch",release,fixture,cpu:+cpu,renderer,scene,
    browser:browser.version(),trials},(_,v)=>typeof v==="number"?Math.round(v*10)/10:v,2));
} finally {
  await browser?.close();
  server.httpServer.closeAllConnections();
  await new Promise(done=>server.httpServer.close(done));
}
