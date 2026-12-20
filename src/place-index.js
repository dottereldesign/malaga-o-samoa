import {islandAtLongitude, normalizeSearch} from "./guide-rules.js";
import {activityTypes} from "./field-content.js";

// Keep catalogue IDs, never map coordinates or a copy of a traveller's query.
// Build this only when someone starts typing. Most visits never open search.
export function buildPlaceIndex(places, stays, services, translate) {
  const index = [];
  const phrases = new Map();
  function phrase(term) {
    if (!phrases.has(term)) {
      const local = translate(term);
      phrases.set(term, normalizeSearch(local === term ? term : term + " " + local));
    }
    return phrases.get(term);
  }
  function add(item, keywords) {
    const name = normalizeSearch(item.name);
    const terms = [item.island, item.category, ...keywords].filter(Boolean);
    index.push({ item, name, lookup: [name, ...terms.map(phrase)].join(" ") });
  }
  for (const place of places) {
    const categories = Object.keys(activityTypes).filter(key => activityTypes[key].includes(place.type));
    if (place.id === "tiavi") categories.push("Waterfall");
    add({name:place.name, category:place.type, island:place.island, place}, [place.region, ...categories]);
  }
  stays.forEach((stay, id) => add({name:stay.name, island:stay.island, category:"Accommodation", stay:id},
    [stay.address, "stays"]));
  services.forEach(([, category, name, , lng], id) =>
    add({name, category, island:islandAtLongitude(lng), service:id}, []));

  return query => {
    const words = query.split(/\s+/);
    const results = [];
    for (const {item, name, lookup} of index) {
      if (words.every(word => lookup.includes(word))) {
        const score = name === query ? 0 : name.startsWith(query) ? 1 : name.includes(query) ? 2 : item.place ? 3 : 4;
        results.push({item, score});
      }
    }
    return results.sort((a,b) => a.score - b.score).map(result => result.item);
  };
}
