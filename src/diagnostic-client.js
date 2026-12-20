import {diagnosticScreen, isRecording, localDiagnostics, record, recordingKey, setRecording} from "./diagnostics.js";
import {validEvent} from "../diagnostics/schema.js";
const day = 86400000;
const meta = document.querySelector('meta[name="guide-build"]');
const buildInfo = /^[a-f0-9]{16}$/.test(meta?.content)
  ? {build:meta.content,dirty:meta.dataset.dirty==="true"} : {};
const key = recordingKey;
const endpoint = new URL(import.meta.env.BASE_URL + "__diagnostics/v1/events", location.origin);
const engine = /Firefox\//.test(navigator.userAgent) ? "gecko"
  : /(?:Chromium|Chrome|Edg)\//.test(navigator.userAgent) ? "chromium"
  : /AppleWebKit\//.test(navigator.userAgent) ? "webkit" : "other";
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const session = crypto.randomUUID();
let enabled = isRecording();
let pending = [], recent = [], timer, activeFlush, controller, generation = 0;
let failures = 0, dropped = 0, lastSync = 0;
let database, budgetUnavailable = false;
let unreportedDrops = 0, dropNotice, nextDelivery = 0;
const priority = e => e.action === "incident" ? 2 : ["failed","timeout","denied","unavailable"].includes(e.result) ? 1 : 0;
function countDrops(count) { dropped += count; unreportedDrops += count; }
function bounded(events) {
  const valid = events.filter(e => e.at > Date.now()-day)
    .sort((a,b) => priority(b)-priority(a) || b.at-a.at).slice(0,200);
  countDrops(events.length-valid.length);
  return valid.sort((a,b) => priority(b)-priority(a) || a.at-b.at);
}
function encodeDelivery(events, remaining) {
  const body = JSON.stringify({events});
  if (body.length <= remaining || events.at(-1).action !== "drop" || events[0].action !== "incident") return body;
  // A full release SHA can squeeze the loss count out of the last batch
  // of the day. Omit optional device traits from the incident envelope
  // only. Keep its code, build and session, and every measured event intact.
  const compact = events.map(event => {
    if (event.action !== "incident") return event;
    const {engine, motion, ...report} = event;
    return report;
  });
  return JSON.stringify({events:compact});
}
function open() {
  database ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("malaga-diagnostics", 2);
    req.onupgradeneeded = () => {
      for (const name of ["queue","traffic"]) {
        if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name,{keyPath:"id"});
      }
    };
    let blocked = false;
    req.onblocked = () => { blocked = true; resolve(null); };
    req.onsuccess = () => {
      if (blocked) { req.result.close(); database = undefined; return; }
      req.result.onversionchange = () => { req.result.close(); database = undefined; };
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  }).catch(() => null);
  return database;
}
// The read and edits share a write transaction so simultaneous tabs preserve each other's entries.
async function transact(name, operation) {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, "readwrite");
    const store = tx.objectStore(name);
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error);
    result = operation(store);
  });
}
async function edit(change, name = "queue") {
  let result;
  let failure;
  await transact(name, store => {
    const request = store.getAll();
    request.onsuccess = () => {
      try { result = change(store, request.result); }
      catch (error) { failure = error; store.transaction.abort(); }
    };
  }).catch(error => { throw failure || error; });
  return result ?? null;
}
function schedule(delay = 2500) {
  if (enabled && !timer) timer = setTimeout(() => { timer = undefined; void flush(); }, delay);
}
export function receive(input) {
  if (!enabled || !localDiagnostics) return;
  const event = {id:crypto.randomUUID(), session, release:__GUIDE_RELEASE__, ...buildInfo, engine, motion:motion.matches ? "reduced" : "full", ...input};
  if (recent.length === 60) recent.shift();
  recent.push(event);
  pending.push(event);
  if (pending.length > 200) pending = bounded(pending);
  schedule();
}
export async function flush() {
  if (!enabled || !localDiagnostics) return;
  if (activeFlush) {
    await activeFlush;
    if (pending.length) await flush();
    return;
  }
  const version = generation;
  const run = () => enabled && generation === version ? deliver(version) : undefined;
  activeFlush = (navigator.locks ? navigator.locks.request("malaga-diagnostic-delivery", run) : Promise.resolve().then(run))
    .catch(() => { if (enabled && version === generation) { failures++; schedule(5000); } })
    .finally(() => { activeFlush = undefined; });
  await activeFlush;
}
async function deliver(version) {
  const current = pending.splice(0);
  let retry = current, outstanding = false, budgetDelay = 0;
  try {
    const batch = await edit((store, rows) => {
      if (!enabled || generation !== version) return [];
      // A stale client or malformed observation must not block the whole queue.
      const all=rows.concat(current);
      const valid=all.filter(e=>validEvent(e));
      countDrops(all.length-valid.length);
      const keep = bounded(valid);
      const ids = new Set(keep.map(e=>e.id));
      for (const row of rows) if (!ids.has(row.id)) store.delete(row.id);
      for (const row of current) if (ids.has(row.id)) store.put(row);
      outstanding = keep.length > 20;
      return keep.slice(0,20);
    });
    retry = batch === null ? bounded(current.filter(e=>validEvent(e))) : [];
    const candidates = [...(batch ?? retry.slice(0,20))];
    if (dropNotice && dropNotice.at <= Date.now()-day) dropNotice = undefined;
    if (!dropNotice && unreportedDrops) {
      const value = Math.min(unreportedDrops, 86400000);
      unreportedDrops -= value;
      // A queue may span multiple builds and motion settings. Keep its
      // aggregate notice small enough to accompany a priority incident.
      dropNotice = {id:crypto.randomUUID(), session, release:__GUIDE_RELEASE__,
        screen:"diagnostics", action:"drop", result:"dropped",
        metric:"count", value, at:Date.now()};
    }
    // Keep the same notice ID across retries. It consumes no space in the
    // event queue and therefore cannot evict another report about itself.
    if (dropNotice) candidates.splice(candidates.filter(e => priority(e) > 0).length, 0, dropNotice);
    if (!enabled || generation !== version || !candidates.length) return;
    let events, body;
    const allowance = (store, rows) => {
      const now = Date.now();
      const live = rows.filter(r => r.at > now-day).sort((a,b) => a.at-b.at);
      for (const row of rows) if (row.at <= now-day) store?.delete(row.id);
      const remaining = 8*1024*1024-live.reduce((sum,r) => sum+r.bytes, 0);
      // Reserve only the prefix that fits so a single urgent incident can
      // still be delivered near the end of the daily allowance.
      events = candidates.slice(0,20);
      while (events.length && (body = encodeDelivery(events, remaining)).length > remaining) events.pop();
      if (!events.length) {
        let needed = body.length - remaining;
        for (const row of live) {
          needed -= row.bytes;
          if (needed <= 0) return Math.max(1000, row.at + day-now+1);
        }
        return day;
      }
      outstanding ||= events.length < candidates.length;
      store?.put({id:crypto.randomUUID(),at:now,bytes:body.length});
      return 0;
    };
    // A failed transport still consumes the byte budget. The reservation is atomic across tabs.
    budgetDelay = await edit(allowance, "traffic");
    if (budgetDelay === null) {
      // The delivery Web Lock also serializes the fallback byte ledger.
      // Without a shared ledger, retain the device view and pause transport.
      try {
        if (!navigator.locks) throw new Error("no shared lock");
        const trafficKey = "malaga-diagnostic-traffic";
        const live = JSON.parse(localStorage.getItem(trafficKey) || "[]").filter(r => r.at > Date.now()-day);
        budgetDelay = allowance({put:r=>live.push(r)}, live);
        localStorage.setItem(trafficKey, JSON.stringify(live));
      } catch {
        budgetUnavailable = true; budgetDelay = 300000; return;
      }
    }
    budgetUnavailable = false;
    nextDelivery = budgetDelay ? Date.now()+budgetDelay : 0;
    if (budgetDelay || !enabled || generation !== version) return;
    controller = new AbortController();
    const timeout = setTimeout(() => controller?.abort(), 5000);
    let accepted;
    try {
      const response = await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
        body,credentials:"same-origin",redirect:"error",signal:controller.signal});
      if (!response.ok) throw new Error("delivery");
      ({accepted} = await response.json());
    } finally { clearTimeout(timeout); }
    if (!enabled || version !== generation) return;
    if (!Array.isArray(accepted) || !events.every(e=>accepted.includes(e.id))) throw new Error("ack");
    const ids = new Set(events.map(e=>e.id));
    if (dropNotice && ids.has(dropNotice.id)) dropNotice = undefined;
    await transact("queue", store => { for (const id of ids) store.delete(id); });
    retry = retry.filter(e=>!ids.has(e.id));
    if (enabled && generation === version) { failures = 0; lastSync = Date.now(); }
  } catch { if (enabled && version === generation) failures++; }
  finally {
    controller = undefined;
    if (enabled && generation === version) pending = bounded(retry.concat(pending));
    if (budgetDelay) schedule(budgetDelay);
    else if (pending.length || outstanding || failures) schedule(failures ? Math.min(300000,5000*2**Math.min(failures,6)) + Math.random()*2000 : 2500);
  }
}
export async function status() {
  const queued = await edit((_,rows)=>rows.filter(e=>e.at>Date.now()-day).length).catch(()=>null);
  return {enabled,queued:(queued || 0)+pending.length,dropped,lastSync,failures,budgetUnavailable,nextDelivery,recent:recent.filter(e=>e.at>Date.now()-day).reverse()};
}
async function applyEnabled(value) {
  generation++;
  enabled=value;
  setRecording(value);
  window.dispatchEvent(new Event("malaga:diagnostic-preference"));
  if (value) { startVitals(); schedule(); return; }
  controller?.abort();
  clearTimeout(timer); timer=undefined; pending=[]; recent=[]; failures=0; dropped=0; lastSync=0;
  dropNotice=undefined; unreportedDrops=0; nextDelivery=0; budgetUnavailable=false;
  await transact("queue", store => store.clear()).catch(()=>{});
}
export async function setEnabled(value) {
  try { localStorage.setItem(key,value?"on":"off"); } catch {}
  await applyEnabled(value);
}
let observing = false;
let vitalsStarted = false;
function startVitals() {
  if (vitalsStarted || !enabled) return;
  vitalsStarted = true;
  import("web-vitals").then(({onCLS, onINP, onLCP}) => {
    if (!enabled) { vitalsStarted = false; return; }
    const report = metric => {
      if (isRecording()) record("boot","vitals","ok",{metric:metric.name.toLowerCase(),value:metric.value});
    };
    onLCP(report); onINP(report); onCLS(report);
  }).catch(() => { vitalsStarted = false; });
}
export function observe() {
  if (observing) return;
  observing=true;
  enabled = isRecording();
  startVitals();
  // Never include event targets, control text, queries or resource URLs.
  // A page can be visible again by the time a suspended frame resumes.
  // Invalidate in-flight samples without cancelling any app animation.
  let epoch=0, since=performance.now();
  const invalidate=()=>{epoch++; since=performance.now();};
  for (const type of ["visibilitychange","freeze","resume"]) document.addEventListener(type,invalidate);
  for (const type of ["pagehide","pageshow","malaga:diagnostic-preference"]) window.addEventListener(type,invalidate);
  // Capture before the menu's document listener can dismiss the originating
  // screen. The timing still ends at the second frame after the interaction.
  window.addEventListener("click",event=>{
    if (!enabled || !event.isTrusted || document.hidden) return;
    const screen=diagnosticScreen(), start=performance.now(), version=epoch;
    const current=()=>enabled && version===epoch && !document.hidden;
    requestAnimationFrame(()=>{
      if (current()) requestAnimationFrame(()=>{
        if (current()) record(screen,"input","ok",{ms:Math.round(performance.now()-start)});
      });
    });
  },true);
  if (window.PerformanceObserver?.supportedEntryTypes?.includes("longtask")) {
    const observer = new PerformanceObserver(list=>{
      if (!enabled || document.hidden) return;
      const screen=diagnosticScreen();
      for (const entry of list.getEntries()) if(entry.startTime>=since) record(screen,"long-task","ok",{ms:Math.round(entry.duration)});
    });
    observer.observe({type:"longtask"});
  }
  if (window.PerformanceObserver?.supportedEntryTypes?.includes("resource")) {
    const observer = new PerformanceObserver(list=>{
      if (!enabled || document.hidden) return;
      for (const entry of list.getEntries()) {
        if(entry.startTime<since || entry.duration<500 || !entry.name.startsWith(location.origin+"/") ||
           !["script","css","link","img","audio"].includes(entry.initiatorType)) continue;
        record(diagnosticScreen(),"resource","ok",{ms:Math.round(entry.duration)});
      }
    });
    observer.observe({type:"resource"});
  }
  // index.html owns the capture listener even after boot.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void flush();
    else schedule();
  });
  window.addEventListener("online",()=>schedule());
  schedule();
}
window.addEventListener("storage", e=>{
  if(e.key===key || e.key===null) void applyEnabled(e.newValue!=="off");
});
