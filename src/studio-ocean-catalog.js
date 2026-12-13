import {waveLooks} from "./wave-looks.js";

const directory = import.meta.env.BASE_URL + "assets/map-studio/ocean/";

// The ink follows the luminance of the water at the two island labels.
export const STUDIO_OCEANS = [
  ["sunwake", "Sunwake", "#08548b"],
  ["pearl", "Pearl pools", "#75d7d1", true],
  ["bloom", "Blue fire", "#091938"],
  ["woodblock", "Woodblock", "#214875"],
  ["chart", "Soundings", "#e1eadf", true],
  ["guava", "Guava skies", "#ffac88", true],
  ["glass", "Cut glass", "#007a73"],
  ["drift", "Drift lines", "#1c525c"],
  ["cloud", "Cloud sea", "#2287bc"],
  ["stars", "Star atlas", "#222136"],
].map(entry => ocean(entry, false)).concat([
  ["pacific", "Open Pacific", "#064776"],
  ["lagoon", "Sand lagoon", "#74dacf", true],
  ["reef", "Reef shelf", "#03658a"],
  ["trades", "Trade winds", "#0c5869"],
  ["azure", "Clearwater", "#038cca"],
  ["mist", "Silver dawn", "#a7c8d1", true],
  ["emerald", "Rain squall", "#144e53"],
  ["copper", "Copper dusk", "#573e41"],
  ["twilight", "Afterglow", "#655881"],
  ["midnight", "Moon passage", "#081d3f"],
].map(entry => ocean(entry, true)), waveLooks.map(waves => ({
  ...ocean([waves.key,waves.name,waves.color,waves.effects[0] > 0.5],true),
  waves,
})));

function ocean([key, name, color, light], natural) {
  return {
    id: "sea-" + key, name, color, ink: light ? "#062f36" : "#fff8e9", natural,
    offshore: natural ? directory + "offshore-" + key + ".webp" : null,
    url: directory + key + ".webp", thumb: directory + "thumbs/" + key + ".webp",
  };
}

export const highlightUrl = key => directory + "light-" + key + ".webp";
