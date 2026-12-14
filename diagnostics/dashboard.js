const $=s=>document.querySelector(s);
const date=ms=>new Date(ms).toLocaleString();
const mix=["mix","Ocean / Map / Icons",v=>v.join(" / ")];
const camera=([profile,wheel,pinch,ms,brake])=>
  `${["Original","Precision","Silk","Drift","Cinematic"][profile-1]} · wheel ${wheel}% · pinch ${pinch}% · ${ms} ms · deceleration ${brake}%`;
const settings=[
  ["scene","Camera",s=>s.camera?camera(s.camera):"—"],
  ["scene","View",s=>[s.mix?.join("/"),s.pipeline,s.renderer,s.mood,s.live?"live":"",s.zoom!=null?"z"+s.zoom/10:"",s.preview?"preview":""].filter(Boolean).join(" · ")],
  ["scene","Waves",s=>s.waves?.join(" / ")||"—"],
  ["scene","GPU totals",s=>s.resources ? s.resources[0]+" frames · "+s.resources[1]+" sea draws · "+s.resources[2]+" reused · "+s.resources[3]+" uploads · "+s.resources[4]+" KiB textures" : "—"],
  ["scene","Weather",s=>s.sky?.map((v,i)=>i===5?v/10+"×":v+"%").join(" / ")||"—"],
];
const frameColumns=[["frames","Intervals"],["late","Over 50 ms"],["worstMs","Worst gap (ms)"]];
function table(node,columns,rows){
  node.replaceChildren();
  if(!rows.length){node.textContent="No observations.";return;}
  const t=document.createElement("table"),head=t.createTHead().insertRow(),body=t.createTBody();
  for(const [,label] of columns){const h=document.createElement("th");h.scope="col";h.textContent=label;head.append(h);}
  for(const row of rows){const tr=body.insertRow();for(const [key,,fmt]of columns){const td=tr.insertCell();td.textContent=row[key]==null?"—":fmt?fmt(row[key]):row[key];}}
  node.append(t);
}
function activity(report){
  const c=$("canvas"),ctx=c.getContext("2d");
  const start=Math.floor(report.fromMs/3600000)*3600000, end=Math.floor(report.throughMs/3600000)*3600000;
  const units=(end-start)/3600000+1,w=c.width/units,max=Math.max(1,...report.hourly.map(h=>h.events));
  ctx.clearRect(0,0,c.width,c.height);
  for(const h of report.hourly){
    const x=(h.hourMs-start)/3600000*w,bar=(v,color)=>{ctx.fillStyle=color;ctx.fillRect(x,c.height-c.height*v/max,w*.82,c.height*v/max);};
    bar(h.events,"#00834d");bar(h.failures,"#aa243a");
  }
}
let revision=0;
function reportLab({current,reports,renderer},summary){
  $("#renderer-status").textContent=renderer
    ? [date(renderer.at),renderer.profile,renderer.build,renderer.dirty?"local edits":"clean build",
      renderer.quick?"quick check":"paired simulation",renderer.status,renderer.failures+" incomplete trials",
      "Median active frame gaps in ms. Lower is better. Synthetic results are separate from local sessions."].join(" · ")
    : "No paired runs yet. Build the app and run node scripts/renderer-compare.mjs.";
  table($("#renderer-summary"),[
    ["journey","Journey"],["pairs","Pairs"],["classicP95","Classic p95"],["gpuP95","Experimental p95"],
    ["classicWorst","Classic worst"],["gpuWorst","Experimental worst"],["wins","Experimental worst-gap wins"]
  ],renderer?.summary??[]);
  const rows=(summary.screenCoverage??[]).filter(r=>r.release===current);
  const sessions=summary.releases.find(r=>r.release===current)?.sessions??0;
  const screens=[...document.querySelector('select[name="screen"]').options].map(o=>o.value).filter(Boolean);
  const selected=document.querySelector('select[name="screen"]').value;
  table($("#coverage-table"),[["screen","Screen"],["sessions","Sessions"],["events","Events"],["failures","Failures"],["state","Coverage"]],screens.filter(s=>!selected||s===selected).map(screen=>{
    const seen=rows.find(r=>r.screen===screen);
    return seen?{...seen,state:"Observed"}:{screen,sessions:0,events:0,failures:null,state:"No observations"};
  }));
  $("#coverage").textContent=`Commit ${current} · ${sessions} sessions · ${summary.hourly.length} active hour buckets across reported builds · ${summary.emptyHours} empty · ${summary.receivedOverFiveMinutesLate} events over five minutes late. Observed screens for this commit include ${rows.map(r=>r.screen).join(", ")||"none yet"}.`;
  const previous=summary.releases.find(r=>r.release!==current)?.release;
  const lost=(summary.screenCoverage??[]).filter(r=>r.release===previous&&!rows.some(c=>c.screen===r.screen));
  const changes=lost.map(r=>({what:r.screen,change:"Previously observed; no reports in this window"}));
  for(const r of summary.errors.filter(r=>r.release===current)){
    if(!summary.errors.some(p=>p.release===previous&&p.screen===r.screen&&p.action===r.action&&p.fault===r.fault&&p.result===r.result))
      changes.push({what:r.screen+" / "+r.action,change:r.result+" in "+r.sessions+" sessions; absent from comparison reports"});
  }
  // A Git revision may contain unrelated local builds. Avoid picking an
  // arbitrary fingerprint as the comparison cohort in that case.
  const comparable=[current,previous].every(id=>summary.builds.filter(b=>b.release===id).length===1);
  for(const r of summary.timings.filter(r=>comparable&&r.release===current&&r.p75!=null)){
    const p=summary.timings.find(p=>p.release===previous&&p.p75!=null&&["screen","action","metric","engine","pipeline","style","motion","sample"].every(k=>p[k]===r[k]));
    if(p&&p.p75<r.p75)changes.push({what:r.screen+" / "+r.action+" / "+r.metric,change:"p75 "+p.p75+" → "+r.p75});
  }
  if(previous&&sessions) table($("#difference"),[["what","Observed comparison with "+previous],["change","Change in this window"]],changes);
  else $("#difference").textContent="A comparison needs observations from both builds.";
  const [latest,prior]=reports;
  $("#lab-status").textContent=latest?`Build ${latest.release} · ${date(latest.at)} · ${latest.profile}. Navigation results are medians of three runs. ${prior?"Comparison build "+prior.release+".":"Awaiting another measured build with the same profile."}`:"No local Lighthouse reports. Run npm run audit:guide after building the guide.";
  if(latest?.build) $("#lab-status").textContent+=" Fingerprint "+latest.build+(latest.dirty?" (local edits).":".");
  if(latest?.budgetFailures) $("#lab-status").textContent+=latest.budgetFailures.length
    ? " Outside budget · "+latest.budgetFailures.join(" · ") : " All timing checks passed.";
  const median=(rows,key)=>{
    const values=rows.map(r=>r[key]).filter(Number.isFinite).sort((a,b)=>a-b);
    return values.length?values[Math.floor(values.length/2)]:null;
  };
  const results=[],findings=[];
  for(const name of new Set(latest?.rows.map(r=>r.name))){
    const runs=latest.rows.filter(r=>r.name===name), score=median(runs,"score"), before=median((prior?.rows||[]).filter(r=>r.name===name),"score");
    results.push({name,mode:runs[0].mode,score,delta:score!=null&&before!=null?score-before:null,lcp:median(runs,"lcp"),blocking:median(runs,"blocking"),cls:median(runs,"cls"),bytes:median(runs,"bytes"),next:median(runs,"nextFrameMs"),frame:median(runs,"frameP95Ms")});
    if(runs[0].mode==="snapshot") for(const failure of runs[0].failures) findings.push({name,audit:failure.audit,elements:failure.elements.join(", ")});
    for(const audit of new Set(runs.flatMap(r=>r.auditErrors||[]))) findings.push({name,audit,elements:"Audit could not be evaluated"});
  }
  table($("#lab"),[["name","Screen or flow"],["mode","Audit"],["score","Score"],["delta","Score change"],["lcp","LCP (ms)",Math.round],["blocking","Blocking (ms)",Math.round],["cls","Layout shift",v=>v.toFixed(3)],["bytes","Transfer (KB)",v=>Math.round(v/1000)],["next","Input to next frame (ms)"],["frame","p95 frame gap (ms)"]],results);
  table($("#lab-findings"),[["name","Screen"],["audit","Audit"],["elements","Elements"]],findings);
}
async function refresh(){
  if(document.hidden)return;
  const token=++revision,params=new URLSearchParams(new FormData($("#filters")));
  for (const [key,value] of [...params]) if (!value) params.delete(key);
  try{
    const response=await fetch("v1/summary?"+params,{cache:"no-store"});
    if(!response.ok)throw new Error();
    const r=await response.json();
    const lab=await fetch("v1/lab",{cache:"no-store"}).then(response=>response.ok?response.json():null).catch(()=>null);
    if(token!==revision)return;
    $("#content").hidden=false;
    if(lab) reportLab(lab,r);
    else $("#lab-status").textContent="Lab reports unavailable.";
    $("#status").textContent=r.events?r.sessions+" reporting sessions · "+r.events+" events · Last received "+date(r.latestReceivedMs):"No events in this window. Open the guide on localhost with local recording enabled.";
    activity(r);
    table($("#pressure"),[["screen","Screen"],["action","Measurement"],["observations","Samples"],["over100","≥100 ms"],["over250","≥250 ms"],["maxMs","Worst (ms)"]],r.pressure);
    table($("#profiles"),[["release","Build"],["build","Fingerprint"],["engine","Engine"],["motion","Motion"],["style","Style"],mix,
      ["camera","Camera",camera],["mood","Weather"],["pipeline","Map backend"],["renderer","Renderer"],["action","Measurement"],["windows","Windows"],...frameColumns,
      ["maxP95","Worst window p95 (ms)"],["lastMs","Last seen",date],["waves","Waves",v=>v.join(" / ")],
      ["sky","Weather settings",v=>v.map((n,i)=>i===5?n/10+"×":n+"%").join(" / ")]],r.mapProfiles);
    table($("#layers"),[["action","Measurement"],["result","Result"],["reports","Reports"],["maxMs","Max (ms)"],...frameColumns,["lastMs","Last seen",date]],r.mapHealth);
    table($("#map-log"),[["at","Time",date],["release","Build"],["action","Action"],["result","Result"],["fault","Fault"],
      ["ms","Time (ms)"],["metric","Metric"],["value","Value"],...settings],r.mapLog);
    const frames=r.timings.filter(row=>row.metric==="frame_p95");
    const chart=$("#frames");
    chart.replaceChildren();
    if(frames.length){
      const highest=Math.max(1,...frames.map(row=>row.p95??row.max));
      for(const row of frames){
        const line=document.createElement("label"),meter=document.createElement("meter");
        const value=row.p95??row.max;
        meter.min=0;meter.max=highest;meter.value=value;
        line.append([row.release,row.style||"Map",row.pipeline,row.action,row.motion,row.engine,(row.p95===null?"max ":"p95 ")+value+" ms",row.observations+" observations"].join(" · "),meter);
        chart.append(line);
      }
    }
    table($("#startup"),[["elapsedMs","Since navigation (ms)"],["screen","Screen"],["action","Milestone"],["result","Outcome"],["ms","Recorded time (ms)"]],r.startup);
    table($("#motion"),[["release","Release"],["style","Style"],["action","Action"],["motion","Motion"],["metric","Metric"],["observations","Count"],["max","Max"],["p75","p75"],["p95","p95"]],r.timings.filter(row=>row.screen==="map"));
    table($("#hourly"),[["hourMs","Hour",date],["events","Events"],["failures","Failures"],["sessions","Sessions"]],r.hourly);
    table($("#times"),[["release","Release"],["build","Fingerprint"],["screen","Screen"],["action","Action"],["style","Style"],["metric","Metric"],["observations","Count"],["max","Max"],["p75","p75"],["p95","p95"]],r.slowInteractions);
    table($("#errors"),[["release","Release"],["build","Fingerprint"],["screen","Screen"],["action","Action"],["fault","Family"],["asset","Asset type"],["online","Online"],["controlled","Controlled"],["build","Fingerprint"],["result","Outcome"],["occurrences","Reports"],["sessions","Sessions"],["firstMs","First seen",date],["lastMs","Last seen",date]],r.errors);
    table($("#delivery"),[["action","Action"],["result","Outcome"],["reports","Reports"],["count","Count reported"]],r.delivery);
    table($("#releases"),[["release","Release"],["build","Fingerprint"],["dirty","Local edits",v=>v==null?"Unknown":v?"Yes":"No"],["events","Events"],["sessions","Sessions"]],r.builds??r.releases);
    $("#incidents").replaceChildren();for(const item of r.incidents){const a=document.createElement("a");a.href="#lookup";a.onclick=()=>{$("#code").value=item.incident;$("#lookup").requestSubmit();};a.textContent=date(item.at)+" · "+item.incident;$("#incidents").append(a,document.createElement("br"));}
    if(!r.incidents.length)$("#incidents").textContent="No incident reports.";
  }catch{if(token===revision){$("#status").textContent="Collector unavailable. Check the local server and database.";$("#content").hidden=true;}}
}
for(const name of "boot welcome onboarding map handbook saved menu settings membership search directory trip-tools currency radio diagnostics worker".split(" "))$("select[name=screen]").add(new Option(name,name));
for(const [name,count] of Object.entries({ocean:30,land:20,icons:40})) {
  const select=$("#filters").elements[name];
  for(let i=1;i<=count;i++) select.add(new Option(String(i).padStart(2,"0"),String(i)));
  select.onchange=()=>{if(select.value) $("#filters").elements.screen.value="map";};
}
$("#filters").elements.screen.onchange=e=>{
  if(e.target.value!=="map") for(const name of ["ocean","land","icons"]) $("#filters").elements[name].value="";
};
$("#filters").onsubmit=e=>{e.preventDefault();refresh();};
let timer;
function watching(){clearInterval(timer);if(!document.hidden){refresh();timer=setInterval(refresh,60000);}}
document.addEventListener("visibilitychange",watching);watching();

let lookupRevision=0;
$("#lookup").onsubmit=async e=>{
  e.preventDefault();
  const revision=++lookupRevision;
  const id=$("#code").value.trim(), target=$("#timeline");
  target.textContent="Loading timeline…";
  try{
    const response=await fetch("v1/incidents/"+encodeURIComponent(id),{cache:"no-store"});
    if(revision!==lookupRevision)return;
    if(response.status===404){target.textContent="Unknown or expired incident code.";return;}
    if(!response.ok)throw new Error();
    const report=await response.json();
    if(revision!==lookupRevision)return;
    table(target,[["at","Local time",date],["relativeMs","Relative to report (ms)"],["release","Release"],["build","Fingerprint"],["screen","Screen"],["action","Action"],["result","Outcome"],["ms","Milliseconds"],["metric","Metric"],["value","Value"],["fault","Fault"],...settings],report.timeline);
  }catch{if(revision===lookupRevision)target.textContent="Incident lookup unavailable.";}
};
