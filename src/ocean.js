import L from "leaflet";
import "./ocean.css";

import {DEFAULT_OCEAN, directory, oceanUrl} from "./ocean-catalog.js";
const sunColours = { gold: "#ffd59b", silver: "#e6f1ed", moon: "#cfddf5" };

// Tiny highlights float over the large swell, beneath the same georeferenced
// coastline as the sea. All visible tiles share a phase, even after a drag.
const FineWater = L.GridLayer.extend({
  createTile(coords) {
    const tile = document.createElement("div");
    tile.className = "ocean-facets";
    const light = document.createElement("i");
    light.style.maskImage = `url("${directory}facets.webp")`;
    const sunlight = sunColours[this.options.surface];
    light.style.backgroundColor = sunlight || "#e3f4ed";
    if (sunlight) {
      const period = 512 * 2 ** (coords.z - 8);
      tile.style.maskImage = `url("${directory}sun-path.webp")`;
      tile.style.maskSize = `${period}px ${period}px`;
      tile.style.maskPosition = `${-(coords.x * 256 % period)}px ${-(coords.y * 256 % period)}px`;
    }
    light.style.animationDelay = -(performance.now() % 26000) + "ms";
    tile.append(light);
    return tile;
  },
});

export function oceanLayer(id = DEFAULT_OCEAN, onReady) {
  // The large surface spans roughly 300 km. The smaller field adds a second
  // band of highlights at close zoom without enlarging single glitter pixels.
  const surface = L.tileLayer(oceanUrl(id), {
    tileSize: 512, minNativeZoom: 8, maxNativeZoom: 8, maxZoom: 11, keepBuffer: 0, zIndex: 0,
    className: "ocean-surface",
  });
  if (onReady) surface.once("load", onReady);
  const detail = new FineWater({
    surface: id, minZoom: 7, maxZoom: 11, keepBuffer: 0, zIndex: 1,
    opacity: sunColours[id] ? 0.87 : id === "glass" || id === "reef" ? 0.07 : 0.14,
  });
  return L.layerGroup([surface, detail]);
}
