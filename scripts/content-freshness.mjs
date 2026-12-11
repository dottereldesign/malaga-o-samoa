import {readFile, writeFile} from "node:fs/promises";
import {places, notes} from "../src/content.js";
import {historyEvents} from "../src/history-events.js";
import {tripSources, weeklyEvents} from "../src/trip-directory.js";

const [output] = process.argv.slice(2);
const read = path => readFile(new URL(path,import.meta.url),"utf8");
const stays = JSON.parse(await read("../src/stays.json"));
const services = JSON.parse(await read("../src/service-points.json"));
const day = 86400000, now = Date.now();
// Use the same editorial date shown to readers. A file modification is not a source review.
const rateDate = (await read("../src/main.js")).match(/Prices checked (\d+ [A-Za-z]+ \d{4})\./)?.[1];
const report = {at:new Date(now).toISOString(), datasets:[], feeds:[], links:[]};
function dataset(name,count,date,intervalDays) {
  const ageDays = date ? Math.floor((now - Date.parse(date + " UTC"))/day) : null;
  const state = ageDays === null || !Number.isFinite(ageDays) || ageDays < 0 ? "review date unknown" :
    ageDays > intervalDays ? "review due" : "within review interval";
  report.datasets.push({name,count,reviewed:date || null,intervalDays,ageDays,state});
}
dataset("Published stay prices",stays.filter(s => s.rates?.length).length,rateDate,90);
dataset("Accommodation directory",stays.length,null,180);
dataset("Mapped visitor services",services.length,null,180);
dataset("Weekly events",weeklyEvents.length,null,30);
dataset("Guide places and handbook notes",places.length + notes.length,null,365);
const quote = {name:"NZD to WST exchange rate",kind:"live",state:"unavailable",updated:null};
try {
  const response = await fetch("https://open.er-api.com/v6/latest/NZD",{signal:AbortSignal.timeout(8000)});
  if (response.ok) {
    const data = await response.json(), updated = Number(data.time_last_update_unix)*1000;
    if (data.result === "success" && data.base_code === "NZD" && data.rates?.WST > 0 &&
        Number.isFinite(updated) && updated > 0 && updated <= now) {
      quote.updated = new Date(updated).toISOString();
      quote.state = now - updated > 3*day ? "stale" : "current";
    }
  }
} catch {}
report.feeds.push(quote);
for (const name of ["Flight status","Ferry schedules","Island weather","Local tides","Events calendar","Travel journal"]) {
  report.feeds.push({name,kind:"membership placeholder",state:"no live feed"});
}
const urls = new Set([
  ...stays.flatMap(s => [s.source,s.rateSource,s.website,s.booking]),
  ...places.flatMap(p => [p.url,p.storyLink]), ...notes.map(n => n.url),
  ...historyEvents.map(e => e.source), ...tripSources.map(t => t[1]),
].filter(url => /^https?:\/\//.test(url)));
const all = [...urls].sort();
const batch = 8, window = Math.floor(now/(4*3600000));
const sample = Array.from({length:Math.min(batch,all.length)},(_,i) => all[(window*batch+i)%all.length]);
report.sourceLinks = all.length;
for (const url of sample) {
  let status = null, state = "unreachable";
  try {
    const request = (method) => fetch(url,{method,signal:AbortSignal.timeout(5000)});
    let response = await request("HEAD");
    if (response.status === 405 || response.status === 501) {
      response = await request("GET");
      await response.body?.cancel();
    }
    status = response.status;
    state = response.ok ? "reachable" : [404,410].includes(status) ? "missing" : "unconfirmed";
  } catch {}
  report.links.push({url,status,state});
}
if (!output) throw Error("Pass an output JSON path.");
await writeFile(output,JSON.stringify(report,null,2) + "\n");
for (const d of report.datasets) console.log(d.name + ": " + d.state + " (" + d.count + " entries)");
for (const link of report.links.filter(l => l.state !== "reachable")) console.log(link.state + ": " + link.url);
