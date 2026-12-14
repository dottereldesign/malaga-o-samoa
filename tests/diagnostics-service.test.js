import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp,rm } from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {randomUUID} from "node:crypto";
import {createServer} from "node:http";
import {localDiagnostics} from "../diagnostics/vite-plugin.js";
import {validEvent,day} from "../diagnostics/schema.js";
import {persistReport,labDirectory,rendererDirectory,rendererReport,saveRendererReport} from "../diagnostics/lab.js";

const event=()=>({id:randomUUID(),session:randomUUID(),release:"local",at:Date.now()-5,screen:"map",action:"frame",result:"ok",metric:"frame_p95",value:18});
test("reporting only accepts bounded, sanitized events",()=>{
  const e=event();
  assert.ok(validEvent(e));
  const frame={...e,scene:{mix:[23,11,38],mood:"overcast",renderer:"webgl",waves:[20,95,90,200,50]},frames:35,late:2,worst:130};
  assert.ok(validEvent(frame));
  assert.equal(validEvent({...frame,scene:{pipeline:"freeform"}}),false);
  for(const scene of [{text:"note"},{mix:[31,1,1]},{waves:[1,2,3,4,"text"]},{mood:"unknown"},{location:[1,1]}])
    assert.equal(validEvent({...frame,scene}),false);
  assert.equal(validEvent({...frame,late:36}),false);
  for(const extras of [{url:"/secret"},{at:Date.now()-day-5},{session:"visitor"},{ms:Infinity},{sample:0},{screen:"user input"},{metric:"count",value:undefined}])assert.equal(validEvent({...e,...extras}),false);
});
test("local collector, report and incident share one durable, deduplicated SQLite store",async()=>{
  const folder=await mkdtemp(path.join(tmpdir(),"malaga-diagnostics-")), prior=process.env.MALAGA_DIAGNOSTICS_DB;
  process.env.MALAGA_DIAGNOSTICS_DB=path.join(folder,"isolated.sqlite");
  let middleware;const http=createServer((req,res)=>middleware(req,res,()=>{res.statusCode=404;res.end();}));
  try{
    await new Promise(resolve=>http.listen(0,"127.0.0.1",resolve));
    localDiagnostics().configureServer({config:{base:"/app/"},httpServer:http,middlewares:{use:f=>{middleware=f;}}});
    const root="http://127.0.0.1:"+http.address().port+"/app/__diagnostics/";
    const post=events=>fetch(root+"v1/events",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({events})});
    const empty=await (await fetch(root+"v1/summary")).json();assert.equal(empty.status,"empty");
    assert.deepEqual((await (await fetch(root+"v1/lab")).json()).reports,[]);
    assert.equal(await rendererReport(),null);
    for(let day=1;day<=11;day++) await saveRendererReport(rendererDirectory(),{
      schema:1,scenario:"renderer-compare",at:new Date(Date.UTC(2026,0,day)).toISOString(),
      summary:[{pairs:day}],trials:[{requested:"gpu"}],
    });
    assert.equal((await rendererReport()).summary[0].pairs,11);
    for(const [day,release,profile] of [[1,"older","mobile"],[2,"intervening","desktop"],[3,"current","mobile"],[4,"current","mobile"]]){
      await persistReport(labDirectory(),{schema:1,at:new Date(Date.UTC(2026,0,day)).toISOString(),release,profile,rows:[{name:"Map",score:96}]});
    }
    const lab=await (await fetch(root+"v1/lab")).json();
    assert.deepEqual(lab.reports.map(r=>r.release),["current","older"]);
    assert.equal(lab.renderer.summary[0].pairs,11);
    assert.equal(lab.renderer.trials,undefined);
    const e=event(),incident=randomUUID(),marker={...e,id:randomUUID(),action:"incident",incident};
    assert.deepEqual((await (await post([e,marker])).json()).accepted,[e.id,marker.id]);
    assert.equal((await post([e])).status,200);
    const summary=await (await fetch(root+"v1/summary?since=1h&screen=map")).json();
    assert.equal(summary.events,2);assert.equal(summary.sessions,1);assert.equal(summary.timings[0].p95,null);
    assert.deepEqual(summary.screenCoverage,[{release:"local",screen:"map",events:2,sessions:1,failures:0}]);
    const timeline=await (await fetch(root+"v1/incidents/"+incident)).json();assert.equal(timeline.timeline.length,2);
    const window={...event(),style:"studio",scene:{mix:[23,11,38],renderer:"webgl",requested:"gpu",pipeline:"gpu"},frames:29,late:3,worst:108};
    assert.equal((await post([window])).status,200);
    const report=await (await fetch(root+"v1/summary?style=studio")).json();
    assert.deepEqual(report.mapLog[0].scene,window.scene);
    assert.equal(report.mapProfiles[0].late,3);
    assert.equal(report.mapProfiles[0].pipeline,"gpu");
    assert.equal((await (await fetch(root+"v1/summary?pipeline=gpu")).json()).events,1);
    assert.equal((await (await fetch(root+"v1/summary?pipeline=classic")).json()).events,0);
    assert.equal(report.mapHealth[0].worstMs,108);
    assert.equal((await (await fetch(root+"v1/summary?ocean=23&land=11&icons=38")).json()).events,1);
    assert.equal((await (await fetch(root+"v1/summary?ocean=2")).json()).events,0);
    assert.equal((await fetch(root+"v1/summary?icons=41")).status,400);
    assert.equal((await fetch(root+"v1/incidents/"+randomUUID())).status,404);
    assert.equal((await post([{...e,location:"private"}])).status,400);
    assert.equal((await fetch(root+"v1/errors",{headers:{origin:"https://elsewhere.example"}})).status,403);
    assert.equal((await fetch(root+"v1/summary?since=48h")).status,400);
    assert.match(await (await fetch(root+"command")).text(),/Command centre/);
    assert.match(await (await fetch(root+"command.js")).text(),/refresh/);
  }finally{
    http.closeAllConnections();await new Promise(resolve=>http.close(resolve));
    if(prior===undefined)delete process.env.MALAGA_DIAGNOSTICS_DB;else process.env.MALAGA_DIAGNOSTICS_DB=prior;
    await rm(folder,{recursive:true,force:true});
  }
});
import {query} from "../diagnostics/storage.js";
test("expiry, concurrency and small-cohort statistics stay consistent across fresh readers", async()=>{
  const folder=await mkdtemp(path.join(tmpdir(),"malaga-reports-"));
  const prior=process.env.MALAGA_DIAGNOSTICS_DB;
  process.env.MALAGA_DIAGNOSTICS_DB=path.join(folder,"isolated.sqlite");
  try{
    const old={...event(),at:Date.now()-day-1000};
    assert.deepEqual((await query("ingest",{},[old])).accepted,[]);
    const seed=event();
    const events=Array.from({length:100},(_,i)=>({...seed,id:randomUUID(),value:i+1}));
    await query("ingest",{},events.slice(0,29));
    assert.equal((await query("slow")).timings[0].p75,null);
    await Promise.all([query("ingest",{},events.slice(29,65)),query("ingest",{},events.slice(55))]);
    const report=await query("summary");
    assert.equal(report.events,100);
    assert.equal(report.sessions,1);
    assert.equal(report.timings[0].p75,75);
    assert.equal(report.timings[0].p95,95);
    assert.equal(report.timings[0].release,"local");
    const input = {id:randomUUID(),session:seed.session,release:"local",at:Date.now(),
      screen:"directory",action:"input",result:"ok",ms:40,build:"1234567890abcdef",dirty:true};
    assert.equal(validEvent({...input,build:"private/path"}),false);
    assert.equal(validEvent({...input,asset:"private filename"}),false);
    assert.equal(validEvent({...input,dirty:"yes"}),false);
    await query("ingest",{},[input,
      {...input,id:randomUUID(),build:"abcdef1234567890",ms:90},
      {...input,id:randomUUID(),action:"transition",ms:4500},
      {...input,id:randomUUID(),action:"resource",result:"failed",asset:"image",online:true,controlled:false,fault:"asset"}]);
    const grouped=await query("summary",{screen:"directory"});
    assert.equal(grouped.builds.length,2);
    assert.equal(grouped.errors[0].asset,"image");
    assert.equal(grouped.errors[0].controlled,0);
    assert.equal(grouped.slowInteractions.length,2);
    assert.ok(grouped.slowInteractions.every(t=>t.action==="input" && t.observations===1));
    assert.equal((await query("health",{screen:"saved"})).status,"empty");
  }finally{
    if(prior===undefined)delete process.env.MALAGA_DIAGNOSTICS_DB;else process.env.MALAGA_DIAGNOSTICS_DB=prior;
    await rm(folder,{recursive:true,force:true});
  }
});
