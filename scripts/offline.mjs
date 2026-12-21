import { createHash } from "node:crypto";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import {guideRelease} from "./guide-release.mjs";
import {execFileSync} from "node:child_process";

const dist = path.resolve(process.argv[2] || "dist");
const template = await readFile(new URL("./offline-worker.js", import.meta.url), "utf8");
const commit = guideRelease();
let dirty = false;
if (!process.env.GITHUB_SHA) {
  try { dirty = !!execFileSync("git",["status","--porcelain","--","src","public","index.html","scripts","diagnostics","vite.config.js","package*.json"],{encoding:"utf8"}).trim(); }
  catch { dirty = true; }
}
await writeFile(path.join(dist, "guide-release.json"), JSON.stringify({commit,dirty}));
const hash = createHash("sha256").update(template);
const files = {};
const sizes = {};
const groups = {core: [], art: [], atmosphere: [], radio: []};
for (const name of (await readdir(dist, {recursive: true})).sort()) {
  const file = name.replaceAll("\\", "/");
  if (file === "sw.js") continue;
  const info = await stat(path.join(dist, name));
  if (!info.isFile()) continue;
  const bytes = await readFile(path.join(dist, name));
  sizes[file] = bytes.length;
  files[file] = "sha256-" + createHash("sha256").update(bytes).digest("base64");
  hash.update(file).update(files[file]);
  // The current picker uses language-flags/circle-flags. Leave the legacy
  // rectangular flag pack available on demand only.
  if (file.startsWith("assets/languages/")) continue;
  // The food list includes offline thumbnails. Cache large photos, decorative art and the display font on first use.
  if (file.startsWith("assets/handbook/food/")) continue;
  // The optional Handbook designs are cached as the reader tries each one.
  if (file.startsWith("assets/handbook/editions/")) continue;
  // The live logo uses character/master.svg. Keep the unused raster out of the offline pack.
  if (file === "assets/sunglasses-portrait.webp") continue;
  let group = "core";
  if (file.startsWith("assets/radio/")) group = "radio";
  else if (file.startsWith("assets/atmosphere/")) group = "atmosphere";
  else if (/^assets\/(places\/|handbook\/|history[/-])/.test(file)) group = "art";
  groups[group].push(file);
}
// Hash before stamping the HTML to avoid a circular dependency. Cache
// integrity always describes the bytes that will actually be served.
const release = hash.digest("hex").slice(0,16);
const index = path.join(dist,"index.html");
const html = (await readFile(index,"utf8")).replace("__GUIDE_BUILD__",release).replace("__GUIDE_DIRTY__",String(dirty));
await writeFile(index,html);
sizes["index.html"] = Buffer.byteLength(html);
files["index.html"] = "sha256-" + createHash("sha256").update(html).digest("base64");
const manifest = {release, commit, dirty, files, sizes, groups};
await writeFile(path.join(dist, "sw.js"), template.replace("/* BUILD_MANIFEST */ null", () => JSON.stringify(manifest)));
