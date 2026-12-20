import {readPreference,writePreference} from "./preferences.js";

export const towns = {
  "Upolu": {name:"Apia",lat:-13.83,lon:-171.75},
  "Savaiʻi": {name:"Salelologa",lat:-13.735,lon:-172.22},
};
const hour=3600000;
const memory=new Map();
const pending=new Map();

function sample(entry) {
  const {instant,next_1_hours:next}=entry.data;
  if (!next) return null;
  const {cloud_area_fraction:cloud,wind_speed:wind,air_temperature:temp}=instant.details;
  const rain=next.details.precipitation_amount;
  const time=Date.parse(entry.time);
  const code=next.summary.symbol_code;
  if (![time,cloud,wind,temp,rain].every(Number.isFinite) || typeof code!=="string") return null;
  return {time,cloud,wind,temp,rain,code};
}

// Use the hour covering the current instant, never an expired observation.
function current(rows,now) {
  return rows?.find(r=>r && r.time<=now && now<r.time+hour && typeof r.code==="string"
    && [r.time,r.temp,r.rain,r.wind,r.cloud].every(Number.isFinite));
}

export async function forecast(town) {
  const key="malaga-weather-v1-"+town.name;
  let saved=memory.get(key);
  if (!saved) {
    try { saved=JSON.parse(readPreference(key)); } catch { /* Ignore corrupt storage. */ }
  }
  const now=Date.now();
  const cached=Array.isArray(saved?.rows) && current(saved.rows,now);
  if (cached && saved.until>now && navigator.onLine) return {...cached,cached:false,reused:true};
  if (pending.has(key)) return pending.get(key);
  const task=(async()=>{
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),9000);
    try {
      if (!navigator.onLine) throw Error("Offline");
      // Simple GET. The browser supplies Origin and honours HTTP freshness.
      const response=await fetch("https://api.met.no/weatherapi/locationforecast/2.0/compact?lat="+town.lat+"&lon="+town.lon,
        {signal:controller.signal,credentials:"omit"});
      if (!response.ok) throw Error("Weather unavailable");
      const data=await response.json();
      const rows=data.properties.timeseries.slice(0,25).map(sample).filter(Boolean);
      const point=current(rows,Date.now());
      if (!point) throw Error("Missing forecast hour");
      const until=Math.max(now+hour,Date.parse(response.headers.get("Expires"))||0);
      memory.set(key,{until,rows});
      writePreference(key,JSON.stringify({until,rows}));
      return {...point,cached:false};
    } catch {
      return cached ? {...cached,cached:true} : null;
    } finally {
      clearTimeout(timeout);
    }
  })();
  pending.set(key,task);
  try {return await task;} finally {pending.delete(key);}
}
