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
].map(([key, name, color, light]) => ({
  id: "sea-" + key, name, color, ink: light ? "#062f36" : "#fff8e9",
  url: directory + key + ".webp", thumb: directory + "thumbs/" + key + ".webp",
}));

export const highlightUrl = key => directory + "light-" + key + ".webp";
