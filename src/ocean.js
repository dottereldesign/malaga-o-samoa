import L from "leaflet";
import "./ocean.css";

import {DEFAULT_OCEAN, directory, oceanUrl} from "./ocean-catalog.js";
const sunlit = new Set(["gold", "silver", "moon"]);

// Tiny highlights float over the large swell, beneath the same georeferenced
// coastline as the sea. All visible tiles share a phase, even after a drag.
const FineWater = L.GridLayer.extend({
  createTile(coords) {
    const tile = document.createElement("div");
    tile.className = "ocean-facets";
    const light = document.createElement("i");
    const surface = this.options.surface;
    const masked = sunlit.has(surface);
    // Apply the same combined alpha to the highlights so the browser can skip
    // compositing a second translucent layer the size of the whole tile grid.
    const strength = masked ? 0.87 : ["glass", "reef"].includes(surface) ? 0.07 : 0.14;
    light.style.setProperty("--glint-bright", strength);
    light.style.setProperty("--glint-dim", strength * 0.8);
    const texture = masked ? "facets-" + surface : "facets";
    light.style.backgroundImage = `url("${directory}${texture}.webp")`;
    if (masked) {
      const period = 512 * 2 ** (coords.z - 8);
      tile.style.maskImage = `url("${directory}sun-path.webp")`;
      tile.style.maskSize = `${period}px ${period}px`;
      tile.style.maskPosition = `${-(coords.x * this.options.tileSize % period)}px ${-(coords.y * this.options.tileSize % period)}px`;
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
    surface: id, tileSize: 512, minZoom: 7, maxZoom: 11, keepBuffer: 0, zIndex: 1,
  });
  return L.layerGroup([surface, detail]);
}
