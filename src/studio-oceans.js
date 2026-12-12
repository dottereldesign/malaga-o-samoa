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

// One overscanned aerial image covers the entire viewport. The camera crops
// within its margins, so neither a tall phone nor a long pan reveals a repeat.
const Seascape = L.Layer.extend({
  initialize(ocean) { this._ocean = ocean; },
  getEvents() {
    return {move:this._place, zoomanim:this._place, resize:this._size};
  },
  onAdd() {
    const el = this._el = L.DomUtil.create("div", "studio-surface studio-natural leaflet-zoom-animated", this.getPane("tilePane"));
    const image = this._image = L.DomUtil.create("img", "", el);
    el.style.setProperty("--spindrift", `url("${highlightUrl("spindrift")}")`);
    image.alt = "";
    image.decoding = "async";
    image.draggable = false;
    this._size();
    image.onerror = () => {
      if (image.getAttribute("src") !== STUDIO_OCEANS[0].url) {
        image.src = STUDIO_OCEANS[0].url;
      } else {
        image.hidden = true;
        el.style.backgroundColor = this._ocean.color;
        this.fire("load");
      }
    };
    image.onload = async () => {
      // Don't fade out the previous view until its successor can be painted.
      if (image.decode) await image.decode().catch(() => {});
      if (image !== this._image) return;
      el.classList.add("ready");
      this.fire("load");
    };
    image.src = this._ocean.url;
  },
  _size() {
    const {x, y} = this._map.getSize();
    this._width = Math.ceil(Math.max(x * 1.4, y * .76));
    this._el.style.width = this._width + "px";
    this._el.style.height = this._width * 1.5 + "px";
    this._place();
  },
  _place(event) {
    const center = event?.center ?? this._map.getCenter();
    const zoom = event?.zoom ?? this._map.getZoom();
    const scale = 1 + (zoom - 7) * .055;
    const width = this._width * scale;
    const size = this._map.getSize();
    // Normalised travel about the midpoint of the Samoan islands. Reserve
    // a margin even during overscroll and the widest zoom-out transitions.
    const x = (size.x - width) * (.5 + .42 * Math.tanh((center.lng + 172.11) * 1.5));
    const y = (size.y - width * 1.5) * (.5 - .42 * Math.tanh((center.lat + 13.79) * 2));
    const point = this._map.containerPointToLayerPoint([x,y]);
    L.DomUtil.setTransform(this._el, point, scale);
  },
  onRemove() {
    this._image.onload = this._image.onerror = null;
    this._image.removeAttribute("src");
    this._el.remove();
    this._el = this._image = null;
  },
});

export function studioOceanLayer(id, onReady) {
  const ocean = STUDIO_OCEANS.find(item => item.id === id) ?? STUDIO_OCEANS[0];
  if (ocean.natural) {
    const view = new Seascape(ocean);
    if (onReady) view.once("load", onReady);
    return view;
  }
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
