import L from "leaflet";
import "leaflet/dist/leaflet.css";
import bounds from "./bounds.json";
import { places } from "./content.js";
import { icon } from "./icons.js";

export function atlas(onSelect) {
  const map = L.map("map", {
    zoomControl: false,
    attributionControl: false,
    zoomSnap: 0.05,
    zoomDelta: 0.6,
    minZoom: 7,
    maxZoom: 11,
    maxBounds: bounds,
    maxBoundsViscosity: 1,
    scrollWheelZoom: false,
  });
  L.imageOverlay(
    import.meta.env.BASE_URL + "assets/samoa-relief.webp",
    bounds,
    { interactive: false },
  ).addTo(map);
  L.control
    .scale({ imperial: false, maxWidth: 65, position: "bottomleft" })
    .addTo(map);
  for (const [text, point, style] of [
    ["UPOLU", [-13.945, -171.8], "land"],
    ["SAVAIʻI", [-13.61, -172.49], "land"],
    ["South Pacific Ocean", [-13.72, -171.74], "water"],
    ["Apolima Strait", [-13.85, -172.13], "water"],
  ])
    L.marker(point, {
      interactive: false,
      keyboard: false,
      icon: L.divIcon({
        className: "carto " + style,
        html: text,
        iconSize: [150, 18],
        iconAnchor: [75, 9],
      }),
    }).addTo(map);
  const demoPoint = [-13.829, -171.752];
  const waypoint = L.marker(demoPoint, {
    title: "Demo location in Apia",
    alt: "Demo location in Apia",
    zIndexOffset: 150,
    icon: L.divIcon({ className: "demo-waypoint", iconSize: [14, 14], iconAnchor: [7, 7] }),
  }).addTo(map).bindPopup("Demo location · Apia waterfront<br>Sample waypoint for a future GPS fix.");
  function locate() {
    map.setView(demoPoint, 11, { animate: false });
    waypoint.openPopup();
  }
  const markers = new Map();
  function markerIcon(p, active) {
    return L.divIcon({
      className: "placepin" + (active ? " chosen" : ""),
      html: icon(p.icon, 15),
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });
  }
  for (const p of places) {
    const m = L.marker(p.xy, {
      title: p.name,
      alt: p.name,
      icon: markerIcon(p, false),
    }).addTo(map);
    m.on("click", () => onSelect(p));
    markers.set(p.id, m);
  }
  const extents = {
    Upolu: [
      [-14.08, -172.08],
      [-13.78, -171.39],
    ],
    Savaiʻi: [
      [-13.82, -172.82],
      [-13.425, -172.17],
    ],
  };
  function fit(island) {
    map.invalidateSize();
    map.fitBounds(extents[island], { padding: [15, 28], animate: false });
  }
  function select(p) {
    for (const place of places) {
      const m = markers.get(place.id);
      m.unbindTooltip()
        .setIcon(markerIcon(place, place === p))
        .setZIndexOffset(place === p ? 100 : 0);
      if (place === p)
        m.bindTooltip(place.id === "apia" ? "Apia" : place.name, {
          permanent: true,
          direction: "top",
          offset: [0, -12],
          className: "map-label",
        }).openTooltip();
    }
  }
  document.querySelector("#plus").onclick = () => map.zoomIn();
  document.querySelector("#minus").onclick = () => map.zoomOut();
  function filter(matches) {
    for (const place of places) {
      const marker = markers.get(place.id);
      if (matches(place)) marker.addTo(map);
      else marker.remove();
    }
  }
  return { fit, select, filter, locate };
}
