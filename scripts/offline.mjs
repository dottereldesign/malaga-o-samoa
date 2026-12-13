import { createHash } from "node:crypto";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import {guideRelease} from "./guide-release.mjs";

const dist = path.resolve(process.argv[2] || "dist");
const template = await readFile(new URL("./offline-worker.js", import.meta.url), "utf8");
const commit = guideRelease();
await writeFile(path.join(dist, "guide-release.json"), JSON.stringify({commit}));
const hash = createHash("sha256").update(template);
const files = {};
const sizes = {};
const groups = {core: [], art: [], water: [], atmosphere: [], radio: [], studio: []};
// Include the default map, its offshore water and shimmer, plus the
// original fallback artwork for interrupted optional style downloads.
const coreStudio = new Set([
  "ocean/surf.webp", "ocean/offshore-surf.webp", "ocean/light-spindrift.webp",
  "ocean/spectrum.png", "ocean/water-detail.png", "ocean/coast-distance.png",
  "land/rainforest.webp", "land/thumbs/rainforest.webp", "ocean/thumbs/surf.webp",
  "land/canopy.webp", "ocean/sunwake.webp", "ocean/light-sparkle.webp",
]);
for (const name of (await readdir(dist, {recursive: true})).sort()) {
  const file = name.replaceAll("\\", "/");
  if (file === "sw.js") continue;
  const info = await stat(path.join(dist, name));
  if (!info.isFile()) continue;
  const bytes = await readFile(path.join(dist, name));
  sizes[file] = bytes.length;
  files[file] = "sha256-" + createHash("sha256").update(bytes).digest("base64");
  hash.update(file).update(files[file]);
  // Studio sheets remain in the integrity manifest so the worker can cache
  // them on first use. Only the welcome portrait belongs to the guide pack.
  if ((file.startsWith("assets/character/") && file !== "assets/character/master.svg") ||
      /^assets\/character-sheet-[\w-]+\.(?:css|js)(?:\.map)?$/.test(file)) continue;
  let group = "core";
  if (file.startsWith("assets/map-studio/") && !coreStudio.has(file.slice("assets/map-studio/".length))) group = "studio";
  else if (file.startsWith("assets/radio/")) group = "radio";
  else if (file.startsWith("assets/atmosphere/")) group = "atmosphere";
  else if (/^assets\/(places\/|history[/-])/.test(file)) group = "art";
  else if (file.startsWith("assets/watercolour/") && !["shore/overview.webp", "ocean/lagoon.webp", "ocean/facets.webp"].some(end => file.endsWith("/" + end))) group = "water";
  groups[group].push(file);
}
// Cache the small gallery previews before the optional full-resolution
// maps. The active look can still be fetched directly during preparation.
groups.studio.sort((a,b) => Number(b.includes("/thumbs/")) - Number(a.includes("/thumbs/")));
const manifest = {release:hash.digest("hex").slice(0, 16), files, sizes, groups};
await writeFile(path.join(dist, "sw.js"), template.replace("/* BUILD_MANIFEST */ null", () => JSON.stringify(manifest)));
