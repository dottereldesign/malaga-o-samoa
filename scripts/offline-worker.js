// This template is compiled with the fingerprint of every bundled response.
const manifest = /* BUILD_MANIFEST */ null;
const scope = self.registration.scope;
const prefix = "malaga-offline-v2-" + new URL(scope).pathname + ":";
const name = prefix + manifest.release;
const activatedKey = new URL(".offline-activation", scope).href;
const key = file => new URL(file, scope).href + "?content=" + encodeURIComponent(manifest.files[file]);
let filling;
let retryPending = false;
let lastAttempt = 0;

// A new worker may be observed by many tabs. Report from the worker that
// actually ran the task, to one local client, rather than counting each tab's
// state transitions (including normal retirement) as separate attempts.
async function lifecycle(action, operation) {
  let fault;
  try {
    await operation();
  } catch (error) {
    fault = error.name === "QuotaExceededError" ? "quota" :
      error.name === "TypeError" || error.message === "asset_http_error" ? "asset" : "worker";
    throw error;
  } finally {
    if (["localhost","127.0.0.1","[::1]"].includes(self.location.hostname)) {
      try {
        const tabs = await self.clients.matchAll({type:"window",includeUncontrolled:true});
        tabs.find(tab => tab.url.startsWith(scope))?.postMessage({
          type:"offline-lifecycle", action, result:fault ? "failed" : "ok", fault,
          build:manifest.release, release:manifest.commit, dirty:manifest.dirty,
        });
      } catch { /* Diagnostics never decide whether an installation succeeds. */ }
    }
  }
}

async function reusable(previous, file) {
  if (!previous) return;
  const response = await previous.match(key(file));
  if (!response) return;
  const digest = await crypto.subtle.digest("SHA-256", await response.clone().arrayBuffer());
  const signature = "sha256-" + btoa(String.fromCharCode(...new Uint8Array(digest)));
  return signature === manifest.files[file] ? response : undefined;
}

async function download(cache, file, previous, required) {
  const cacheKey = key(file);
  if (await cache.match(cacheKey)) return;
  const existing = await reusable(previous, file);
  if (existing) return cache.put(cacheKey, existing);
  const request = url => fetch(new Request(url, {
    integrity: manifest.files[file], cache: "reload", credentials: "same-origin",
  }));
  let response;
  try {
    response = await request(new URL(file, scope));
  } catch (error) {
    if (!required || error.name !== "TypeError") throw error;
  }
  // A single interrupted fetch otherwise discards the entire installation
  // even when the browser stays online. Retry only this required file once,
  // using its versioned URL and the same integrity check on both requests.
  const retryable = !response || (response.status >= 500 && !response.headers.has("Retry-After"));
  if (required && retryable && self.navigator.onLine !== false) {
    await new Promise(resolve => setTimeout(resolve, 400));
    if (self.navigator.onLine !== false) response = await request(cacheKey);
  }
  if (!response?.ok) throw new Error("asset_http_error");
  await cache.put(cacheKey, response);
}

async function olderCaches(activatedOnly = false) {
  const names = (await caches.keys()).filter(k => k.startsWith(prefix) && k !== name);
  // A rollback can reuse a cache created before the version it replaces.
  // Order by actual activation, keeping the most recent working copy.
  const ranked = await Promise.all(names.map(async candidate => {
    const marker = await (await caches.open(candidate)).match(activatedKey);
    return {candidate, activated:marker ? Number(await marker.text()) : 0};
  }));
  return ranked.filter(item => !activatedOnly || item.activated)
    .sort((a,b) => a.activated - b.activated).map(item => item.candidate);
}

async function missingFiles(cache, files) {
  const stored = new Set((await cache.keys()).map(request => request.url));
  return files.filter(file => !stored.has(key(file)));
}

async function fill(cache, queue, required) {
  if (!queue.length) return;
  const older = await olderCaches();
  const previous = older.length ? await caches.open(older.at(-1)) : null;
  let failure;
  async function run() {
    while (queue.length && !failure) {
      if (!required && self.navigator.onLine === false) return;
      try { await download(cache, queue.shift(), previous, required); }
      catch (error) { if (required) failure = error; }
    }
  }
  await Promise.all(Array.from({length: Math.min(queue.length, required ? 6 : 2)}, run));
  if (failure) throw failure;
}

async function ensureCore(cache) {
  const missing = await missingFiles(cache, manifest.groups.core);
  if (missing.length && self.navigator.onLine === false) throw new Error("Incomplete guide");
  await fill(cache, missing, true);
}

self.addEventListener("install", event => {
  // Stay on the working guide until the visitor requests the update or
  // the last tab closes. Never skip waiting on a background install.
  event.waitUntil(lifecycle("install", async () => {
    const cache = await caches.open(name);
    try {
      await ensureCore(cache);
    } catch (error) {
      // Rollbacks can share a previously activated cache. Never remove that
      // working copy just because repairing a missing item failed.
      if (!await cache.match(activatedKey)) await caches.delete(name);
      throw error;
    }
  }));
});

self.addEventListener("activate", event => {
  event.waitUntil(lifecycle("activate", async () => {
    const older = await olderCaches();
    await Promise.all(older.slice(0, -1).map(k => caches.delete(k)));
    // An incumbent v1 worker has released all tabs at this point.
    for (const k of await caches.keys()) {
      if (k.startsWith("malaga-atlas-v1-") && await (await caches.open(k)).match(scope + "index.html")) await caches.delete(k);
    }
    await (await caches.open(name)).put(activatedKey,new Response(String(Date.now())));
    await self.clients.claim();
  }));
});

function recover(force = false) {
  if (filling) {
    // Reconnection can race a failing fetch. Coalesce retries into a single
    // scan after the outstanding batch drains.
    if (force) retryPending = true;
    return filling;
  }
  if (!force && Date.now() - lastAttempt < 60000) return Promise.resolve();
  lastAttempt = Date.now();
  filling = (async () => {
    const cache = await caches.open(name);
    const missing = new Set(await missingFiles(cache, Object.values(manifest.groups).flat()));
    if (!missing.size) return;
    await fill(cache, manifest.groups.core.filter(file => missing.has(file)), true);
    const extras = [...manifest.groups.radio, ...manifest.groups.atmosphere, ...manifest.groups.art];
    await fill(cache, extras.filter(file => missing.has(file)), false);
  })().catch(() => {}).finally(() => {
    filling = undefined;
    if (retryPending) {
      retryPending = false;
      return recover(true);
    }
  });
  return filling;
}

async function health() {
  const cached = new Set((await (await caches.open(name)).keys()).map(k => k.url));
  const packs = {};
  for (const [group, files] of Object.entries(manifest.groups)) {
    const present = files.filter(file => cached.has(key(file)));
    const bytes = list => list.reduce((sum, file) => sum + manifest.sizes[file], 0);
    packs[group] = {total:files.length, cached:present.length, bytes:bytes(files), cachedBytes:bytes(present)};
  }
  const coreReady = packs.core.cached === packs.core.total;
  const complete = Object.values(packs).every(p => p.cached === p.total);
  return {release:manifest.release, commit:manifest.commit, dirty:manifest.dirty,
    state:complete ? "ready" : "partial", coreReady, packs};
}

self.addEventListener("message", event => {
  const op = event.data?.type;
  if (op === "offline-activate") {
    // Consent is for one specific, complete guide. A newer installation
    // or an eviction between the prompt and the tap must not bypass it.
    if (!event.source?.url?.startsWith(scope) || event.data.release !== manifest.release) return;
    event.waitUntil((async () => {
      await ensureCore(await caches.open(name));
      await self.skipWaiting();
    })().catch(() => event.ports[0]?.postMessage({state:"unavailable"})));
    return;
  }
  if (!["offline-health", "offline-retry", "offline-prepare"].includes(op)) return;
  event.waitUntil((async () => {
    if (op !== "offline-health") await recover(op === "offline-retry");
    if (event.ports[0]) event.ports[0].postMessage(await health());
  })().catch(() => event.ports[0]?.postMessage({state:"unavailable",coreReady:false,packs:{},release:manifest.release})));
});

// Media decoders probe the file header and seek to byte ranges. The cache
// stores one verified copy of each track or film, even when the first request
// is just for bytes 0–1.
async function mediaRange(response, range, type) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
  if (!response.ok || !match || (!match[1] && !match[2])) return response;
  const data = await response.blob();
  const start = match[1] ? Number(match[1]) : Math.max(0, data.size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), data.size - 1) : data.size - 1;
  if (start > end) {
    return new Response(null, {status:416, headers:{"Content-Range":"bytes */" + data.size}});
  }
  return new Response(data.slice(start, end+1, type), {
    status:206,
    headers:{"Accept-Ranges":"bytes", "Content-Length":String(end+1-start),
      "Content-Range":`bytes ${start}-${end}/${data.size}`},
  });
}

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET" || !req.url.startsWith(scope)) return;
  const nav = req.mode === "navigate";
  const url = new URL(req.url);
  let file = url.pathname.slice(new URL(scope).pathname.length);
  if (nav && (file === "" || file === "index.html")) file = "index.html";
  if (!Object.hasOwn(manifest.files, file)) {
    // A tab which chose Later can still lazy-load its own map, language
    // and tools after another tab updates. Only use fingerprinted assets
    // from a previously activated guide, never an older HTML document.
    if (!nav && /^assets\/[\w.-]+-[\w-]{8}\.(?:js|css|webp)$/.test(file)) {
      event.respondWith((async () => {
        try {
          const previous = (await olderCaches(true)).at(-1);
          const hit = previous && await (await caches.open(previous)).match(req, {ignoreSearch:true});
          if (hit) return hit;
        } catch { /* Fall back to the origin. */ }
        return fetch(req);
      })());
    }
    return;
  }
  if (nav) event.waitUntil(recover());
  const type = file.endsWith(".m4a") ? "audio/mp4" : file.endsWith(".mp3") ? "audio/mpeg" :
    file.endsWith(".mp4") ? "video/mp4" : null;
  const range = type && req.headers.get("Range");
  const serve = response => range ? mediaRange(response,range,type) : response;
  event.respondWith((async () => {
    let cache;
    try {
      cache = await caches.open(name);
      const hit = await cache.match(key(file));
      if (hit) return serve(hit);
      const older = await olderCaches();
      if (older.length) {
        const previous = await reusable(await caches.open(older.at(-1)), file);
        if (previous) {
          await cache.put(key(file), previous.clone()).catch(() => {});
          return serve(previous);
        }
      }
    } catch { /* A cache storage fault can still be served over the network. */ }
    // Fill evicted or interrupted optional assets when they are used.
    const response = await fetch(new Request(new URL(file, scope), {integrity:manifest.files[file], cache:"reload"}));
    if (response.ok && cache) {
      try { await cache.put(key(file), response.clone()); } catch { /* Storage pressure still permits online use. */ }
    }
    return serve(response);
  })());
});
