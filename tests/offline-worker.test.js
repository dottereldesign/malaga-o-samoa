import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium, webkit } from "playwright";

test("offline core survives pack failure, repair, eviction and open-tab upgrades", {timeout:60000}, async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "malaga-offline-test-"));
  const cloud = "assets/atmosphere/bank.webp";
  const study = "assets/character/breeze.webp";
  const film = "assets/character/previews/gold-smile.mp4";
  const song = "assets/radio/song.m4a";
  const anthem = "assets/radio/anthem.mp3";
  const portrait = "assets/character/master.svg";
  const studioChunk = "assets/character-sheet-abc123.js";
  const requests = [];
  let broken = cloud, holdFailure, workerSource, rejectedWorker, portraitAttempts = 0;
  const server = createServer(async (req, res) => {
    const relative = new URL(req.url, "http://localhost").pathname.slice(1) || "index.html";
    requests.push(relative);
    if (relative === portrait && ++portraitAttempts === 1) {
      res.writeHead(503).end();
      return;
    }
    if (relative === broken) {
      const fail = () => { res.writeHead(503); res.end(); };
      if (holdFailure) holdFailure(fail);
      else fail();
      return;
    }
    try {
      // Chromium can check for updates after a fetch in either tab. Offer a
      // rejected build just once, then serve the incumbent until the next
      // explicit attempt. A background retry cannot pick up the old fault
      // after the fixture has already moved to the next one.
      let data;
      if (relative === "sw.js") {
        data = rejectedWorker ?? workerSource;
        rejectedWorker = undefined;
      } else data = await readFile(path.join(dir, relative));
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Content-Type", relative.endsWith(".html") ? "text/html" : relative.endsWith(".js") ? "text/javascript" : "application/octet-stream");
      res.end(data);
    } catch { res.writeHead(404); res.end(); }
  });
  let browser;
  async function release(label, fault) {
    await writeFile(path.join(dir, "index.html"), `<title>${label}</title><script>
      navigator.serviceWorker.addEventListener("message", ({data}) => {
        if (data?.type === "offline-lifecycle") window.events.push(data);
      });
      window.events = [];
      window.workerRegistration = navigator.serviceWorker.register("sw.js");
    </script>`);
    await writeFile(path.join(dir, "app.js"), label);
    execFileSync(process.execPath, ["scripts/offline.mjs", dir]);
    const source = await readFile(path.join(dir,"sw.js"), "utf8");
    if (!fault) workerSource = source;
    else rejectedWorker = fault === "quota" ? `
        const put = Cache.prototype.put;
        Cache.prototype.put = function(key,response) {
          if (String(key).includes("app.js?")) throw new DOMException("Test quota","QuotaExceededError");
          return put.call(this,key,response);
        };
      ` + source : source;
  }
  try {
    await mkdir(path.dirname(path.join(dir,cloud)),{recursive:true});
    await writeFile(path.join(dir,cloud), "cloud");
    await mkdir(path.dirname(path.join(dir,study)),{recursive:true});
    await writeFile(path.join(dir,study), "breeze");
    await mkdir(path.dirname(path.join(dir,film)),{recursive:true});
    await writeFile(path.join(dir,film), "123456789");
    await mkdir(path.dirname(path.join(dir,song)),{recursive:true});
    await writeFile(path.join(dir,song), "abcdefghij");
    await writeFile(path.join(dir,anthem), "0123456789");
    await writeFile(path.join(dir,portrait), "<svg/>");
    await writeFile(path.join(dir,studioChunk), "export {};");
    await release("one");
    await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
    const url = "http://127.0.0.1:" + server.address().port + "/";
    browser = await chromium.launch();
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(url);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.waitForFunction(() => window.events.length >= 2);
    assert.deepEqual(await page.evaluate(() => window.events.map(e => [e.action,e.result])),
      [["install","ok"],["activate","ok"]]);
    const query = (p, type) => p.evaluate(type => new Promise(resolve => {
      const channel = new MessageChannel();
      channel.port1.onmessage = e => { channel.port1.close(); resolve(e.data); };
      navigator.serviceWorker.controller.postMessage({type},[channel.port2]);
    }),type);
    const partial = await query(page, "offline-retry");
    assert.match(partial.release,/^[a-f0-9]{16}$/);
    assert.equal(typeof partial.dirty,"boolean");
    assert.equal(await page.evaluate(() => window.events.every(e =>
      e.build === window.events[0].build && e.release === window.events[0].release)),true);
    assert.equal(await page.evaluate(() => window.events[0].build),partial.release);
    assert.equal(partial.coreReady,true);
    assert.equal(partial.state,"partial");
    assert.deepEqual(partial.packs.atmosphere,{cached:0,total:1,bytes:5,cachedBytes:0});
    assert.deepEqual(partial.packs.radio,{cached:2,total:2,bytes:20,cachedBytes:20});
    await context.setOffline(true);
    await page.reload();
    assert.equal(await page.title(),"one");
    await context.setOffline(false);
    // An online event can arrive while a previous request is still failing.
    // The second retry must run after that failure, with no extra user tap.
    const failedResponse = new Promise(resolve => { holdFailure = resolve; });
    const interrupted = query(page,"offline-retry");
    const fail = await failedResponse;
    const reconnected = query(page,"offline-retry");
    assert.equal((await query(page,"offline-health")).state,"partial");
    broken = null;
    holdFailure = null;
    fail();
    for (const health of await Promise.all([interrupted,reconnected])) assert.equal(health.state,"ready");
    assert.equal(portraitAttempts, 2, "a transient core failure retries only the missing portrait");
    assert.equal(requests.filter(file => file === "app.js").length, 1);
    assert.ok(!requests.includes(study));
    assert.ok(!requests.includes(studioChunk));
    assert.ok(!requests.includes(film));
    const readRange = range => page.evaluate(async ([url, range]) => {
      const result = await fetch(url,{headers:{Range:range}});
      return [result.status,result.headers.get("Content-Range"),await result.text()];
    },[film,range]);
    assert.deepEqual(await readRange("bytes=0-1"),[206,"bytes 0-1/9","12"]);
    assert.equal(await page.evaluate(url => fetch(url).then(r => r.text()), study), "breeze");
    await context.setOffline(true);
    assert.deepEqual(await readRange("bytes=4-"),[206,"bytes 4-8/9","56789"]);
    assert.deepEqual(await readRange("bytes=-3"),[206,"bytes 6-8/9","789"]);
    assert.deepEqual(await readRange("bytes=20-"),[416,"bytes */9",""]);
    const audioRanges = await page.evaluate(files => Promise.all(files.map(async file => {
      const res = await fetch(file,{headers:{Range:"bytes=2-5"}});
      return [res.status,res.headers.get("Content-Type"),res.headers.get("Content-Range"),await res.text()];
    })),[song,anthem]);
    assert.deepEqual(audioRanges,[[206,"audio/mp4","bytes 2-5/10","cdef"],[206,"audio/mpeg","bytes 2-5/10","2345"]]);
    assert.equal(await page.evaluate(url => fetch(url).then(r => r.text()), study), "breeze");
    await context.setOffline(false);
    await page.evaluate(async () => {
      const cache = await caches.open((await caches.keys())[0]);
      for (const key of await cache.keys()) if (key.url.includes("app.js?")) await cache.delete(key);
    });
    assert.equal((await query(page, "offline-health")).coreReady,false);
    assert.equal((await query(page, "offline-retry")).coreReady,true);
    await page.evaluate(() => localStorage.setItem("malaga-saved",'["lalomanu"]'));
    const other = await context.newPage();
    await other.goto(url);
    // Complete the navigation-triggered check against version one. A second
    // check mid-test could otherwise install an unmodified copy of version two
    // between the simulated network and quota failures.
    await other.evaluate(async () => { await (await window.workerRegistration).update(); });
    const attempts = async () => (await Promise.all([page,other].map(p => p.evaluate(() =>
      window.events.map(e => [e.action,e.result,e.fault ?? null]))))).flat();
    broken = "app.js";
    await release("two","asset");
    const updateState = (target = page) => target.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      const result = new Promise(resolve => reg.addEventListener("updatefound", () => {
        const worker = reg.installing;
        worker.addEventListener("statechange",()=> {
          if (["installed","redundant"].includes(worker.state)) resolve(worker.state);
        });
      }, {once:true}));
      await reg.update();
      return result;
    });
    assert.equal(await updateState(),"redundant");
    assert.equal(await page.evaluate(()=>fetch("app.js").then(r=>r.text())),"one");
    await release("two","quota");
    broken = null;
    assert.equal(await updateState(),"redundant");
    assert.equal((await query(other,"offline-health")).coreReady,true);
    assert.equal(await other.evaluate(()=>fetch("app.js").then(r=>r.text())),"one");
    assert.equal(await other.evaluate(() => localStorage.getItem("malaga-saved")),'["lalomanu"]');
    assert.equal((await page.evaluate(() => caches.keys())).length,1);
    await release("two");
    assert.equal(await updateState(),"installed");
    assert.equal((await query(page,"offline-health")).release,partial.release);
    assert.deepEqual(await attempts(),[
      ["install","failed","asset"],["install","failed","quota"],["install","ok",null],
    ]);
    assert.equal(await other.title(),"one");
    await other.close();
    await page.close();
    const fresh = await context.newPage();
    await fresh.goto(url);
    await fresh.waitForFunction(async () => (await fetch("app.js")).text().then(x=>x==="two"));
    await fresh.reload();
    assert.equal(await fresh.title(),"two");
    const newer = (await query(fresh,"offline-health")).release;
    assert.notEqual(newer,partial.release);
    assert.equal(await fresh.evaluate(() => localStorage.getItem("malaga-saved")),'["lalomanu"]');
    await release("one");
    assert.equal(await updateState(fresh),"installed");
    await fresh.close();
    const restored = await context.newPage();
    await restored.goto(url);
    await restored.waitForFunction(async () => (await fetch("app.js")).text().then(x=>x==="one"));
    await restored.reload();
    assert.equal(await restored.title(),"one");
    assert.equal(await restored.evaluate(() => localStorage.getItem("malaga-saved")),'["lalomanu"]');
    await release("three");
    assert.equal(await updateState(restored),"installed");
    await restored.close();
    const latest = await context.newPage();
    await latest.goto(url);
    await latest.waitForFunction(async () => (await fetch("app.js")).text().then(x=>x==="three"));
    const cachedReleases = await latest.evaluate(() => caches.keys());
    assert.ok(cachedReleases.some(name => name.endsWith(partial.release)));
    assert.ok(!cachedReleases.some(name => name.endsWith(newer)));
  } finally {
    await browser?.close();
    server.closeAllConnections();
    if (server.listening) await new Promise(resolve => server.close(resolve));
    await rm(dir,{recursive:true,force:true});
  }
});

test("WebKit serves the guide shell when the origin connection is lost", {skip:process.env.GUIDE_PROBE_ENGINE !== "webkit",timeout:45000}, async () => {
  const dir = await mkdtemp(path.join(tmpdir(),"malaga-webkit-offline-"));
  let disconnected = false, browser, attempts = 0;
  const server = createServer(async (request,response) => {
    if (disconnected) return response.destroy();
    const file = new URL(request.url,"http://localhost").pathname.slice(1) || "index.html";
    if (file === "guide.json" && ++attempts === 1) {
      response.writeHead(503).end();
      return;
    }
    try {
      response.setHeader("Content-Type",file.endsWith(".js") ? "text/javascript" : file.endsWith(".html") ? "text/html" : "application/json");
      response.end(await readFile(path.join(dir,file)));
    } catch { response.writeHead(404); response.end(); }
  });
  try {
    await writeFile(path.join(dir,"index.html"),'<title>Offline guide</title><script>navigator.serviceWorker.register("sw.js")</script>');
    await writeFile(path.join(dir,"guide.json"),'{"ready":true}');
    execFileSync(process.execPath,["scripts/offline.mjs",dir]);
    await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
    browser = await webkit.launch();
    const page = await browser.newPage();
    await page.goto("http://127.0.0.1:" + server.address().port + "/");
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    assert.equal(attempts, 2);
    disconnected = true;
    const response = await page.reload();
    assert.equal(response.fromServiceWorker(),true);
    assert.equal(await page.title(),"Offline guide");
  } finally {
    await browser?.close();
    server.closeAllConnections();
    if (server.listening) await new Promise(resolve => server.close(resolve));
    await rm(dir,{recursive:true,force:true});
  }
});
