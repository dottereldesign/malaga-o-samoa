import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { places, notes } from "../src/content.js";
import { historyEvents } from "../src/history-events.js";
import { normalizeSearch, islandAtLongitude, directionsUrl } from "../src/guide-rules.js";
test("directions go from the Apia waypoint to each guide pin", () => {
  for (const {xy} of places) {
    const url=new URL(directionsUrl(xy));
    assert.equal(url.origin+url.pathname,"https://www.google.com/maps/dir/");
    assert.deepEqual(Object.fromEntries(url.searchParams),{
      api:"1",origin:"-13.829,-171.752",destination:xy.join(","),travelmode:"driving",
    });
  }
});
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
  assert.equal(new Set(historyEvents.map(event => event.art)).size, historyEvents.length);
  for (const event of historyEvents) {
    assert.ok(event.date && event.title && event.body && event.sourceName && event.icon);
    assert.equal(new URL(event.source).protocol, "https:");
    assert.ok(event.art && event.artCaption, event.title);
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

test("the incremental flag painter matches a full redraw when frames are skipped", async () => {
  const {prepareField, updateAlpha} = await import("../src/flag-field.js");
  const field = prepareField(120,60);
  const drawn = new Uint8ClampedArray(field.arrivals.length * 4).fill(255);
  const expected = drawn.slice();
  let previous = 0;
  for (const progress of [.04,.063,.301,.305,.88,1]) {
    updateAlpha(field, drawn, previous, progress);
    for (let i = 0; i < field.arrivals.length; i++) {
      expected[i*4+3] = (field.arrivals[i] - progress) * 10000;
    }
    assert.deepEqual(drawn, expected);
    previous = progress;
  }
});

test("cluster ties, radius boundaries and island separation retain their original order", async () => {
  const {groupPins} = await import("../src/group-pins.js");
  const point = x => ({
    x, multiplyBy: n => point(x*n), divideBy: n => point(x/n),
    add: p => point(x+p.x), distanceTo: p => Math.abs(x-p.x),
  });
  const map = {getZoom: () => 8, project: location => point(location.x)};
  const pins = [0,50,25,91,91].map((x,i) => ({id:i, location:{x, lng:i === 4 ? -172.2 : -171.8}}));
  const grouped = groupPins(map, pins);
  assert.deepEqual(grouped.map(g => g.pins.map(p => p.id)), [[0,2,1],[3],[4]]);
  assert.deepEqual(grouped.map(g => g.center.x), [25,91,91]);
});
import {exchangeState, observationState} from "../src/observation-state.js";

test("provider timestamps distinguish expired data from a lost connection", () => {
  const issuedAt = Date.UTC(2026, 0, 1);
  const validUntil = issuedAt + 3600000;
  for (const online of [false, true]) {
    assert.deepEqual(observationState({issuedAt, validUntil, now:issuedAt, online}), {freshness:"current", online});
    assert.equal(observationState({issuedAt, validUntil, now:validUntil, online}).freshness, "stale");
    assert.equal(observationState({issuedAt, validUntil, now:issuedAt-1, online}).freshness, "unavailable");
  }
  assert.equal(exchangeState(null).freshness, "unavailable");
  assert.equal(exchangeState(issuedAt, {now:issuedAt + 48*3600000}).freshness, "stale");
});

test("each published price has a dated review and attributable rate source", () => {
  const stays = JSON.parse(readFileSync(new URL("../src/stays.json", import.meta.url)));
  for (const stay of stays.filter(stay => stay.rates?.length)) {
    assert.ok(/^https?:$/.test(new URL(stay.rateSource).protocol), stay.name);
    assert.match(stay.ratesReviewed, /^\d{4}-\d{2}-\d{2}$/, stay.name);
    assert.equal(new Date(stay.ratesReviewed).toISOString().slice(0,10), stay.ratesReviewed);
  }
});

test("stay contacts have valid routes and source-only entries remain traceable", () => {
  const stays = JSON.parse(readFileSync(new URL("../src/stays.json", import.meta.url)));
  for (const stay of stays) {
    assert.ok(stay.name && stay.source);
    if (stay.phone) assert.match(stay.phone, /^\+685 \d{5,7}$/, stay.name);
    if (stay.email) assert.match(stay.email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/, stay.name);
    for (const key of ["source", "listing", "booking", "website"]) {
      if (stay[key]) assert.ok(/^https?:$/.test(new URL(stay[key]).protocol), stay.name);
    }
    if (!stay.phone && !stay.email && !stay.booking && !stay.website) {
      assert.equal(stay.xy?.length, 2, stay.name);
      assert.ok(stay.xy.every(Number.isFinite), stay.name);
    }
  }
});
