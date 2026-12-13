import L from "leaflet";
import bounds from "./bounds.json";
import {WaterTiles, WaterHighlights} from "./ocean.js";
import {waveSettings,waveSliders} from "./wave-settings.js";
import {mapContext,record} from "./diagnostics.js";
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

const Glints = WaterHighlights.extend({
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

// Register the water on exactly the same projected rectangle as the land.
// ImageOverlay now handles both transforms, including fractional pinch zoom.
// Only the artwork extends beyond that rectangle, never the camera offset.
const Seascape = L.ImageOverlay.extend({
  _reset() {
    L.ImageOverlay.prototype._reset.call(this);
    // Preserve the original geographic scale but paint only the area a
    // viewport can reach. At close zoom the full surround exceeds 20,000px.
    const {style} = this._image;
    style.setProperty("--offshore-size", parseFloat(style.width)*6.25+"px "+parseFloat(style.height)*15.625+"px");
  },
  _initImage() {
    const ocean = this.options.ocean;
    const el = this._image = L.DomUtil.create("div", "studio-surface studio-natural");
    if (ocean.waves) el.classList.add("studio-motion");
    if (this._zoomAnimated) el.classList.add("leaflet-zoom-animated");
    const image = L.DomUtil.create("img", "", el);
    el.style.setProperty("--offshore", `url("${ocean.offshore}")`);
    el.style.setProperty("--spindrift", `url("${highlightUrl("spindrift")}")`);
    image.alt = "";
    image.decoding = "async";
    image.draggable = false;
    image.onerror = () => {
      this.fire("error");
      if (image.getAttribute("src") !== STUDIO_OCEANS[0].url) {
        image.src = STUDIO_OCEANS[0].url;
      } else {
        image.hidden = true;
        el.style.backgroundColor = ocean.color;
        this.fire("load");
      }
    };
    image.onload = async () => {
      // Don't fade out the previous view until its successor can be painted.
      if (image.decode) await image.decode().catch(() => {});
      if (el !== this._image) return;
      el.classList.add("ready");
      this.fire("load");
      if (ocean.waves && el === this._image) {
        // The still is immediately usable even with reduced motion, no
        // graphics context or a partial offline pack.
        import("./animated-ocean.js").then(({animateSea})=>{
          if (el === this._image && document.getElementById("app").dataset.ocean===ocean.id)
            this.stopWaves = animateSea(this._map,el,ocean.waves);
        }).catch(()=>{
          if (el === this._image) {
            mapContext({renderer:"fallback"});
            record("map","wave-ready","failed",{fault:"asset"});
            waveSettings(ocean.waves).setUnavailable(true);
          }
        });
      }
    };
    image.src = this._url;
  },
  onRemove() {
    this.stopWaves?.();
    this.stopWaves = null;
    const image = this._image.firstElementChild;
    image.onload = image.onerror = null;
    image.removeAttribute("src");
    L.ImageOverlay.prototype.onRemove.call(this);
    this._image = null;
  },
});

export function studioOceanLayer(id, onReady) {
  const ocean = STUDIO_OCEANS.find(item => item.id === id) ?? STUDIO_OCEANS[0];
  if (ocean.natural) {
    const values=ocean.waves && waveSettings(ocean.waves).values;
    mapContext({renderer:"still",waves:values && waveSliders.map(s=>values[s.key])});
    const view = new Seascape(ocean.url, bounds, {pane:"tilePane", ocean});
    if (onReady) view.once("load", onReady);
    return view;
  }
  const surface = new WaterTiles(ocean.url, {
    errorTileUrl: STUDIO_OCEANS[0].url,
    tileSize: 1024, minNativeZoom: 9, maxNativeZoom: 9, maxZoom: 11,
    zIndex: 0, className: "studio-surface",
  });
  if (onReady) surface.once("load", onReady);
  const sparkle = new Glints({
    tileSize: 512, minZoom: 6, maxZoom: 11, zIndex: 1,
    light: light[ocean.id],
  });
  return L.layerGroup([surface, sparkle]);
}
