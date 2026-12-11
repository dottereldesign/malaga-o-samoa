import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { places, notes } from "../src/content.js";
import { historyEvents } from "../src/history-events.js";
import { normalizeSearch, islandAtLongitude } from "../src/guide-rules.js";
test("place, phrase and stay searches match Samoan spelling variants", () => {
  for (const name of ["Savaiʻi", " SAVAI‘I ", "Savai’i", "Savai'i", "Savaiʼi", "Savaīi"]) {
    assert.equal(normalizeSearch(name), "savaii");
  }
  assert.equal(normalizeSearch("Mālō"), normalizeSearch("malo"));
  assert.equal(islandAtLongitude(-172.141), "Savaiʻi");
  assert.equal(islandAtLongitude(-172.14), "Upolu");
});
const bounds = JSON.parse(
  readFileSync(new URL("../src/bounds.json", import.meta.url), "utf8"),
);
test("each unique guide pin falls within the bundled map", () => {
  assert.equal(new Set(places.map((p) => p.id)).size, places.length);
  for (const { xy } of places)
    xy.forEach((n, i) => assert.ok(n >= bounds[0][i] && n <= bounds[1][i]));
});
test("every place and field note has a cited source", () => {
  for (const p of places)
    for (const key of ["visit", "story", "url", "storyLink"]) assert.ok(p[key]);
  for (const entry of [...places, ...notes])
    assert.equal(new URL(entry.url).protocol, "https:");
});

test("history is chronological, cited, and illustrated with bundled artwork", () => {
  const years = historyEvents.map(event => event.year);
  assert.deepEqual(years, [...years].sort((a, b) => a - b));
  for (const event of historyEvents) {
    assert.ok(event.date && event.title && event.body && event.sourceName && event.icon);
    assert.equal(new URL(event.source).protocol, "https:");
    if (!event.art) continue;
    assert.ok(event.artCaption);
    const image = readFileSync(new URL(`../public/assets/${event.art}.webp`, import.meta.url));
    assert.equal(image.toString("ascii", 8, 12), "WEBP");
  }
});

test("every guide place has a bundled card image and each photo adaptation has credits", () => {
  const credits = JSON.parse(readFileSync(new URL("../src/guide-art.json", import.meta.url), "utf8"));
  assert.deepEqual(Object.keys(credits).sort(), places.map(p => p.id).filter(id => id !== "lalomanu").sort());
  for (const { id } of places) {
    const image = readFileSync(new URL(`../public/assets/places/${id}.webp`, import.meta.url));
    assert.equal(image.toString("ascii", 8, 12), "WEBP", id);
    if (id === "lalomanu") continue;
    for (const field of ["title", "author", "source", "license", "licenseUrl"]) assert.ok(credits[id][field], id + " " + field);
  }
});
