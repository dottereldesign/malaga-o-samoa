import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { places, notes } from "../src/content.js";
import { historyEvents } from "../src/history-events.js";

test("each offline language includes the complete place guide and handbook", () => {
  const dir = new URL("../src/locales/", import.meta.url);
  const source = [
    ...places.flatMap(place => [place.intro, place.story, place.visit, place.more.story, place.more.visit]),
    ...notes.flatMap(note => [note.title, note.body]),
    ...historyEvents.flatMap(event => [event.title, event.body, event.artCaption]),
  ].filter(Boolean);
  const fields = text => (text.match(/\{\d+\}/g) ?? []).sort();
  let reference;
  for (const file of readdirSync(dir)) {
    const catalog = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
    const keys = Object.keys(catalog).sort();
    reference ??= keys;
    expect(keys, file).toEqual(reference);
    expect(source.filter(text => !catalog[text]?.trim()), file).toEqual([]);
    expect(keys.filter(key => fields(key).join() !== fields(catalog[key]).join()), file).toEqual([]);
  }
});
