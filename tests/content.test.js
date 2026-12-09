import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { places, notes } from "../src/content.js";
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
