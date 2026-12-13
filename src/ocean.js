import L from "leaflet";
import "./ocean.css";

import {DEFAULT_OCEAN, directory, oceanUrl} from "./ocean-catalog.js";
const sunlit = new Set(["gold", "silver", "moon"]);

// Leaflet's keepBuffer retains previously visited tiles, but doesn't prepare
// the water ahead of a finger. Draw an apron of the same local texture, and
// update it throughout a mobile drag instead of waiting for touchend.
const waterBuffer = {
  _getTiledPixelBounds(center) {
    const area = L.GridLayer.prototype._getTiledPixelBounds.call(this,center);
    const size = area.getSize();
    const margin = L.point(Math.min(size.x*.65,768),Math.min(size.y*.5,768));
    return L.bounds(area.min.subtract(margin),area.max.add(margin));
  },
  options:{updateWhenIdle:false,updateInterval:100,keepBuffer:1},
};
export const WaterTiles = L.TileLayer.extend(waterBuffer);
export const WaterHighlights = L.GridLayer.extend(waterBuffer);

// Tiny highlights float over the large swell, beneath the same georeferenced
// coastline as the sea. All visible tiles share a phase, even after a drag.
const FineWater = WaterHighlights.extend({
  createTile(coords) {
    const tile = document.createElement("div");
    tile.className = "ocean-facets";
    const light = document.createElement("i");
    const surface = this.options.surface;
    const texture = sunlit.has(surface) ? "facets-" + surface : "facets";
    light.style.backgroundImage = `url("${directory}${texture}.webp")`;
    if (sunlit.has(surface)) {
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
  const surface = new WaterTiles(oceanUrl(id), {
    tileSize: 512, minNativeZoom: 8, maxNativeZoom: 8, maxZoom: 11, zIndex: 0,
    className: "ocean-surface",
  });
  if (onReady) surface.once("load", onReady);
  const detail = new FineWater({
    surface: id, tileSize: 512, minZoom: 6, maxZoom: 11, zIndex: 1,
    opacity: sunlit.has(id) ? 0.87 : id === "glass" || id === "reef" ? 0.07 : 0.14,
  });
  return L.layerGroup([surface, detail]);
}
