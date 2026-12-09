// Cache only this Pages application's build. An incomplete download never activates.
import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const files = (await readdir("dist", { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile())
  .map((f) =>
    (
      (f.parentPath || f.path)
        .replaceAll("\\", "/")
        .replace(/^.*?dist\/?/, "") +
      "/" +
      f.name
    ).replace(/^\//, ""),
  )
  .filter((f) => f !== "sw.js")
  .sort();
const hash = createHash("sha256");
for (const file of files) hash.update(await readFile("dist/" + file));
await writeFile(
  "dist/sw.js",
  `const prefix='malaga-atlas-v1-';
const name=prefix+'${hash.digest("hex").slice(0, 12)}';
const files=${JSON.stringify(files)};
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==name).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
 e.respondWith(caches.open(name).then(async c=>await c.match(e.request.mode==='navigate'?'index.html':e.request,{ignoreVary:true})||fetch(e.request)));
});`,
);
