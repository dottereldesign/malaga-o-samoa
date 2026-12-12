import L from "leaflet";
import { STUDIO_OCEANS, highlightUrl } from "./studio-ocean-catalog.js";
import "./studio-oceans.css";

// Texture, peak opacity, period (seconds), drift in pixels. The surface moves
// with geography. A second, smaller wave band resolves detail at close range.
const light = {
  "sea-sunwake": ["sparkle", .75, 8, 2, -.7],
  "sea-pearl": ["pools", .43, 16, -5, 4],
  "sea-bloom": ["fire", .92, 9, -2, -4],
  "sea-woodblock": ["ink", .45, 20, 4, 1],
  "sea-chart": ["ink", .34, 24, -4, 1],
  "sea-guava": ["gold", .75, 11, 4, 0],
  "sea-glass": ["facets", .38, 15, 1, 1],
  "sea-drift": ["ink", .56, 18, 5, -1],
  "sea-cloud": ["sparkle", .42, 12, 2, -1],
  "sea-stars": ["stars", .94, 8, 0, 0],
};

const Glints = L.GridLayer.extend({
  createTile() {
    const [key, opacity, period, dx, dy] = this.options.light;
    const tile = L.DomUtil.create("div", "studio-glints");
    const field = L.DomUtil.create("i", "", tile);
    field.style.backgroundImage = `url("${highlightUrl(key)}")`;
    field.style.setProperty("--peak", opacity);
    field.style.setProperty("--drift", `translate(${dx}px,${dy}px)`);
    field.style.animationDuration = period + "s";
    field.style.animationDelay = -(performance.now() % (period * 1000)) + "ms";
    return tile;
  },
});

export function studioOceanLayer(id, onReady) {
  const ocean = STUDIO_OCEANS.find(item => item.id === id) ?? STUDIO_OCEANS[0];
  const surface = L.tileLayer(ocean.url, {
    errorTileUrl: STUDIO_OCEANS[0].url,
    tileSize: 1024, minNativeZoom: 9, maxNativeZoom: 9, maxZoom: 11,
    zIndex: 0, keepBuffer: 0, className: "studio-surface",
  });
  if (onReady) surface.once("load", onReady);
  const sparkle = new Glints({
    tileSize: 512, minZoom: 7, maxZoom: 11, zIndex: 1, keepBuffer: 0,
    light: light[ocean.id],
  });
  return L.layerGroup([surface, sparkle]);
}
