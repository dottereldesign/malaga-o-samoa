const $=s=>document.querySelector(s);
const date=ms=>new Date(ms).toLocaleString();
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
async function refresh(){
  if(document.hidden)return;
  const token=++revision,params=new URLSearchParams(new FormData($("#filters")));if(!params.get("screen"))params.delete("screen");
  try{
    const response=await fetch("v1/summary?"+params,{cache:"no-store"});
    if(!response.ok)throw new Error();
    const r=await response.json();
    if(token!==revision)return;
    $("#content").hidden=false;
    $("#status").textContent=r.events?r.sessions+" reporting sessions · "+r.events+" events · Last received "+date(r.latestReceivedMs):"No events in this window. Open the guide on localhost with local recording enabled.";
    activity(r);
    const frames=r.timings.filter(row=>row.metric==="frame_p95");
    const chart=$("#frames");
    chart.replaceChildren();
    if(frames.length){
      const highest=Math.max(1,...frames.map(row=>row.p95??row.max));
      for(const row of frames){
        const line=document.createElement("label"),meter=document.createElement("meter");
        const value=row.p95??row.max;
        meter.min=0;meter.max=highest;meter.value=value;
        line.append((row.style||"Map")+" · "+(row.p95===null?"max ":"p95 ")+value+" ms · "+row.observations+" observations",meter);
        chart.append(line);
      }
    }
    table($("#startup"),[["elapsedMs","Since navigation (ms)"],["screen","Screen"],["action","Milestone"],["result","Outcome"],["ms","Recorded time (ms)"]],r.startup);
    table($("#motion"),[["style","Style"],["motion","Motion"],["metric","Metric"],["observations","Count"],["sample","Sampling rate",v=>Math.round(v*100)+"%"],["max","Max"],["p75","p75"],["p95","p95"]],r.timings.filter(row=>row.screen==="map"));
    table($("#hourly"),[["hourMs","Hour",date],["events","Events"],["failures","Failures"],["sessions","Sessions"]],r.hourly);
    table($("#times"),[["release","Release"],["screen","Screen"],["action","Action"],["style","Style"],["metric","Metric"],["observations","Count"],["max","Max"],["p75","p75"],["p95","p95"]],r.slowInteractions);
    table($("#errors"),[["release","Release"],["screen","Screen"],["action","Action"],["fault","Family"],["result","Outcome"],["occurrences","Reports"],["sessions","Sessions"],["firstMs","First seen",date],["lastMs","Last seen",date]],r.errors);
    table($("#delivery"),[["action","Action"],["result","Outcome"],["reports","Reports"],["count","Count reported"]],r.delivery);
    table($("#releases"),[["release","Release"],["events","Events"],["sessions","Sessions"]],r.releases);
    $("#incidents").replaceChildren();for(const item of r.incidents){const a=document.createElement("a");a.href="#lookup";a.onclick=()=>{$("#code").value=item.incident;$("#lookup").requestSubmit();};a.textContent=date(item.at)+" · "+item.incident;$("#incidents").append(a,document.createElement("br"));}
    if(!r.incidents.length)$("#incidents").textContent="No incident reports.";
  }catch{if(token===revision){$("#status").textContent="Collector unavailable. Check the local server and database.";$("#content").hidden=true;}}
}
for(const name of "boot welcome onboarding map handbook saved menu settings membership search directory trip-tools currency radio diagnostics worker".split(" "))$("select[name=screen]").add(new Option(name,name));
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
    table(target,[["at","Local time",date],["relativeMs","Relative to report (ms)"],["release","Release"],["screen","Screen"],["action","Action"],["result","Outcome"],["ms","Milliseconds"],["fault","Fault"]],report.timeline);
  }catch{if(revision===lookupRevision)target.textContent="Incident lookup unavailable.";}
};
