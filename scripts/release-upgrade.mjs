import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile, writeFile} from "node:fs/promises";
import {createServer} from "node:http";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {chromium, expect} from "@playwright/test";
import {chooseLanguage, enterGuide, findPlace, startWelcome} from "../tests/support/guide.js";

const scope = "/malaga-o-samoa/";
const published = "https://dottereldesign.github.io" + scope;
const dist = process.argv[2] || "dist";
const reportPath = process.argv[3];
const manifestOf = body => JSON.parse(body.toString().match(/^const manifest = (.+);$/m)[1]);
const report = {source:"synthetic", scenario:"release-upgrade", at:new Date().toISOString(), phases:{}};
const oldFiles = new Map();
// The Pages edge can briefly return 503 in the middle of a healthy
// release. Retry individual transfers only. Digest mismatches and missing
// files still fail the upgrade gate, and the simulated outage below is real.
const backoff = [1000,3000,9000];
report.baselineRetries = [];
async function publishedFile(file) {
  for (let attempt = 0; ; attempt++) {
    let response, problem;
    try {
      response = await fetch(new URL(file,published), {signal:AbortSignal.timeout(30000)});
      if (response.ok) return Buffer.from(await response.arrayBuffer());
      await response.body?.cancel();
    } catch (error) {
      if (!["TimeoutError","TypeError"].includes(error.name)) throw error;
      problem = error;
    }
    const status = problem?.name ?? response.status;
    const after = response?.headers.get("retry-after");
    const wait = after == null ? 0 : /^\d+$/.test(after) ? Number(after)*1000 : Date.parse(after)-Date.now();
    const transient = problem || [408,429,500,502,503,504].includes(status);
    if (!transient || attempt >= backoff.length || !Number.isFinite(wait) || wait > 60000) {
      throw Error("Published baseline unavailable: " + file + " " + status, {cause:problem});
    }
    const ms = Math.max(wait,backoff[attempt]);
    report.baselineRetries.push({file,status,ms});
    console.warn("Retrying published file", file, status, ms, "ms");
    await delay(ms);
  }
}
const oldWorker = await publishedFile("sw.js");
oldFiles.set("sw.js",oldWorker);
const old = manifestOf(oldWorker);
const next = manifestOf(await readFile(join(dist,"sw.js")));
report.previousManifest = old.release;
report.candidateManifest = next.release;
const groupsOf = manifest => new Map(Object.entries(manifest.groups)
  .flatMap(([pack, files]) => files.map(file => [file,pack])));
const previousGroups = groupsOf(old);
const candidateGroups = groupsOf(next);
const pending = Object.entries(old.files);
await Promise.all(Array.from({length:3}, async () => {
  while (pending.length) {
    const [file,digest] = pending.pop();
    const bytes = await publishedFile(file);
    assert.equal("sha256-" + createHash("sha256").update(bytes).digest("base64"),digest,file);
    oldFiles.set(file,bytes);
  }
}));
report.previous = JSON.parse(oldFiles.get("guide-release.json")).commit;
report.candidate = JSON.parse(await readFile(join(dist,"guide-release.json"),"utf8")).commit;
if (old.release === next.release) {
  console.log("This exact offline release is already deployed. No upgrade path to exercise.");
  report.result = "already-published";
  if (reportPath) await writeFile(reportPath,JSON.stringify(report,null,2));
  process.exit(0);
}
const failPath = next.groups.core.find(file => next.files[file] !== old.files[file] && file.endsWith(".js")) ||
  next.groups.core.find(file => next.files[file] !== old.files[file]);
assert.ok(failPath, "The candidate needs a changed core resource to interrupt");
let phase, servingCandidate = false, disconnect = false, blockCore = false;
function startPhase(label) {
  const bodyBytesByPack = Object.fromEntries(Object.keys(next.groups).map(pack => [pack,0]));
  phase = report.phases[label] = {responseBodyBytes:0,bodyBytesByPack:{...bodyBytesByPack,worker:0},responses:0,interrupted:0};
}
startPhase("install");
const server = createServer(async (req,res) => {
  const url = new URL(req.url,"http://localhost");
  if (!url.pathname.startsWith(scope)) { res.writeHead(404).end(); return; }
  const file = url.pathname.slice(scope.length) || "index.html";
  const tally = phase;
  if (disconnect || (blockCore && file === failPath)) { tally.interrupted++; res.destroy(); return; }
  try {
    const knownCandidateFile = file === "sw.js" || Object.hasOwn(next.files,file);
    const bytes = servingCandidate
      ? knownCandidateFile && await readFile(join(dist,file))
      : oldFiles.get(file);
    if (!bytes) { res.writeHead(404).end(); return; }
    const ext = file.split(".").pop();
    const mime = {html:"text/html",js:"text/javascript",css:"text/css",json:"application/json",svg:"image/svg+xml",webp:"image/webp",woff2:"font/woff2",m4a:"audio/mp4",mp3:"audio/mpeg"};
    res.setHeader("Content-Type",mime[ext] || "application/octet-stream");
    res.setHeader("Cache-Control","no-store");
    const pack = file === "sw.js" ? "worker" : (servingCandidate ? candidateGroups : previousGroups).get(file) ?? "onDemand";
    res.once("finish",() => {
      tally.responseBodyBytes += bytes.length;
      tally.bodyBytesByPack[pack] = (tally.bodyBytesByPack[pack] ?? 0) + bytes.length;
      tally.responses++;
    });
    res.end(bytes);
  } catch {res.writeHead(404).end();}
});
await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
const url = "http://127.0.0.1:" + server.address().port + scope;
let browser;
async function update(page) {
  return page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const state = new Promise((resolve,reject) => {
      const timer = setTimeout(() => reject(Error("Timed out awaiting worker update")),45000);
      reg.addEventListener("updatefound", () => {
        const worker = reg.installing;
        worker.addEventListener("statechange", () => {
          if (["installed","redundant"].includes(worker.state)) { clearTimeout(timer); resolve(worker.state); }
        });
      },{once:true});
    });
    await reg.update();
    return state;
  });
}
const snapshot = page => page.evaluate(async () => {
  const db = await new Promise((resolve,reject) => {
    const req = indexedDB.open("malaga-trip-tools"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
  const stores = Array.from(db.objectStoreNames);
  const tx = db.transaction(stores);
  try {
    const tools = Object.fromEntries(await Promise.all(stores.map(name => new Promise((resolve,reject) => {
      const req = tx.objectStore(name).getAll(); req.onsuccess = () => resolve([name,req.result]); req.onerror = () => reject(req.error);
    }))));
    return {saved:JSON.parse(localStorage.getItem("malaga-saved")),language:localStorage.getItem("malaga-preferred-language"),tools};
  } finally {db.close();}
});
try {
  browser = await chromium.launch();
  const context = await browser.newContext({reducedMotion:"reduce"});
  await context.addInitScript(() => {
    localStorage.setItem("sou-radio-enabled","off");
    localStorage.setItem("malaga-local-diagnostics","off");
  });
  const page = await context.newPage();
  const start = performance.now();
  await page.goto(url);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  phase.coreReadyMs = Math.round(performance.now()-start);
  await enterGuide(page);
  for (const place of ["Lalomanu","To Sua Ocean Trench"]) {
    await findPlace(page,place);
    await page.locator("[data-save]").click();
    await expect(page.locator("[data-save]")).toHaveAttribute("aria-pressed","true");
  }
  await page.locator('nav [data-tab="Saved"]').click();
  const rows = page.locator(".saved-list li");
  await rows.nth(1).locator(".saved-grip").click();
  await page.locator('[data-move="up"]').click();
  await expect(rows.first()).toHaveAttribute("data-id","tosua");
  async function openTool(name) {
    await page.getByRole("button",{name:"Menu",exact:true}).click();
    await page.locator("#menu-sheet").getByRole("button",{name,exact:true}).click();
  }
  await openTool("Trip Planner");
  await page.getByLabel("Date",{exact:true}).fill("2027-01-06");
  await page.getByLabel("Saved place").selectOption("lalomanu");
  await page.getByRole("button",{name:"Add stop"}).click();
  await expect(page.locator(".trip-records article")).toHaveCount(1);
  await openTool("Trip Budget");
  await page.getByLabel("Expense",{exact:true}).fill("Taxi");
  await page.getByLabel(/Planned \((?:SAT|WST)\)/).fill("68.50");
  await page.getByLabel(/Spent \((?:SAT|WST)\)/).fill("65");
  // Abort one genuine IndexedDB transaction between queueing the write and commit.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(...args) {
      const req = put.apply(this,args);
      if (this.name === "Trip Budget") { IDBObjectStore.prototype.put = put; this.transaction.abort(); }
      return req;
    };
  });
  await page.getByRole("button",{name:"Add expense"}).click();
  await expect(page.locator(".trip-tool")).toHaveJSProperty("inert",false);
  assert.equal((await snapshot(page)).tools["Trip Budget"].length,0);
  await page.getByRole("button",{name:"Add expense"}).click();
  await expect(page.locator(".budget-totals")).toContainText(/(?:SAT|WST) 68\.50/);
  const other = await context.newPage();
  await other.goto(url);
  await startWelcome(other,false);
  await chooseLanguage(other,"sm");
  const trip = await snapshot(page);
  assert.equal(trip.language,"sm");
  assert.deepEqual(trip.saved,["tosua","lalomanu"]);
  assert.equal(trip.tools["Trip Budget"].length,1);
  assert.equal(trip.tools["Trip Budget"][0].actual,6500);
  assert.equal(trip.tools["Trip Planner"][0].date,"2027-01-06");
  servingCandidate = blockCore = true;
  startPhase("interruptedUpgrade");
  assert.equal(await update(page),"redundant");
  assert.ok(phase.interrupted);
  disconnect = true;
  startPhase("offlineRecovery");
  await other.reload();
  assert.equal(await other.evaluate(() => fetch("guide-release.json").then(r=>r.json()).then(r=>r.commit)),report.previous);
  assert.deepEqual(await snapshot(other),trip);
  disconnect = blockCore = false;
  startPhase("retry");
  const retry = performance.now();
  assert.equal(await update(page),"installed");
  phase.coreReadyMs = Math.round(performance.now()-retry);
  await other.close();
  await page.close();
  const fresh = await context.newPage();
  await fresh.goto(url);
  await fresh.waitForFunction(async release => (await fetch("guide-release.json")).json().then(r=>r.commit === release),report.candidate);
  await fresh.waitForFunction(async release => {
    if (!navigator.serviceWorker.controller) return false;
    const channel = new MessageChannel();
    return new Promise(resolve => {
      channel.port1.onmessage = e => { channel.port1.close(); resolve(e.data.coreReady && e.data.release === release); };
      navigator.serviceWorker.controller.postMessage({type:"offline-health"},[channel.port2]);
    });
  },next.release);
  startPhase("candidateOffline");
  disconnect = true;
  await fresh.reload();
  await startWelcome(fresh,false);
  await expect(fresh.locator("#preferred-language")).toHaveValue("sm");
  await expect(fresh.locator("html")).toHaveAttribute("lang","sm");
  await fresh.locator("#intro-next").click();
  await fresh.locator("#intro-next").click();
  await fresh.locator("#tour-locate").click();
  for (let i = 0; i < 3; i++) await fresh.locator("#intro-next").click();
  await fresh.locator('nav [data-tab="Saved"]').click();
  await expect(fresh.locator(".saved-list li")).toHaveCount(2);
  assert.deepEqual(await fresh.locator(".saved-list li").evaluateAll(rows => rows.map(row => row.dataset.id)),trip.saved);
  assert.deepEqual(await snapshot(fresh),trip);
  report.result = "passed";
} catch (error) {
  report.result = "failed";
  throw error;
} finally {
  console.log(JSON.stringify(report,null,2));
  if (reportPath) await writeFile(reportPath,JSON.stringify(report,null,2));
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
