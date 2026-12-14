import L from "leaflet";
import bounds from "./bounds.json";
import {waveSettings,waveSliders} from "./wave-settings.js";
import {mapContext,record} from "./diagnostics.js";
import { ocean } from "./studio-ocean-catalog.js";
import "./studio-oceans.css";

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
    const el = this._image = L.DomUtil.create("div", "studio-surface studio-natural");
    if (ocean.waves) el.classList.add("studio-motion");
    if (this._zoomAnimated) el.classList.add("leaflet-zoom-animated");
    const image = L.DomUtil.create("img", "", el);
    el.style.setProperty("--spindrift",  'url("'+import.meta.env.BASE_URL+'assets/map-studio/ocean/light-spindrift.webp")');
    el.style.setProperty("--offshore", `url("${ocean.offshore}")`);
    image.alt = "";
    image.decoding = "async";
    image.draggable = false;
    image.onerror = () => {
      window.dispatchEvent(new CustomEvent("malaga:renderer-state",{detail:"fallback"}));
      this.fire("error");
      image.hidden = true;
      el.style.backgroundColor = ocean.color;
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
            window.dispatchEvent(new CustomEvent("malaga:renderer-state",{detail:"fallback"}));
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

export function studioOceanLayer() {
  const {values} = waveSettings(ocean.waves);
  mapContext({renderer:"still",waves:waveSliders.map(s=>values[s.key])});
  return new Seascape(ocean.url,bounds,{pane:"tilePane"});
}
