import L from "leaflet";
import "leaflet/dist/leaflet.css";
import bounds from "./bounds.json";
import { places } from "./content.js";
import { icon } from "./icons.js";
import { serviceIcon } from "./visitor-services.js";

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
  const styles = [
    ["Island relief", "samoa-relief", "#99c0b6"],
    ["Lagoon", "map-lagoon", "#a2e6e7"],
    ["Contour lines", "map-contours", "#f1f7fb"],
    ["Volcanic ember", "map-volcanic", "#252d38", true],
    ["Blueprint", "map-blueprint", "#113054", true],
    ["Rainforest", "map-forest", "#dcf1ed"],
    ["Cut paper", "map-cut-paper", "#86b4d4"],
    ["Graphite", "map-graphite", "#ffffff"],
    ["Coastal rings", "map-depth-rings", "#2d689f"],
    ["Night atlas", "map-night", "#101c33", true],
  ];
  let styleIndex = 0;
  try {
    const savedStyle = localStorage.getItem("malaga-map-style");
    styleIndex = Math.max(0, styles.findIndex(([, file]) => file === savedStyle));
  } catch {}
  const imageUrl = () => import.meta.env.BASE_URL + "assets/" + styles[styleIndex][1] + ".webp";
  const terrain = L.imageOverlay(imageUrl(), bounds, { interactive: false }).addTo(map);
  function showStyle() {
    const [name, , ocean, dark] = styles[styleIndex];
    document.querySelector("#map-style-name").textContent = `${styleIndex + 1}/10 · ${name}`;
    map.getContainer().style.backgroundColor = ocean;
    document.querySelector("#atlas").classList.toggle("dark-map", Boolean(dark));
  }
  for (const [id, direction, step] of [["previous-style", "prev", -1], ["next-style", "next", 1]]) {
    const button = document.getElementById(id);
    button.innerHTML = icon(direction, 17);
    button.onclick = () => {
      styleIndex = (styleIndex + step + styles.length) % styles.length;
      terrain.setUrl(imageUrl());
      showStyle();
      try { localStorage.setItem("malaga-map-style", styles[styleIndex][1]); } catch {}
    };
  }
  showStyle();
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
  let guideServiceIcon = "";
  function markerIcon(p, active) {
    return L.divIcon({
      className: "placepin" + (active ? " chosen" : ""),
      html: guideServiceIcon ? serviceIcon(guideServiceIcon, 17) : icon(p.icon, 15),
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
  let fittedSize;
  function fit(island, fly = false) {
    map.invalidateSize({ pan: false });
    fittedSize = map.getSize();
    const padding = [15, 28];
    if (fly && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      map.flyToBounds(extents[island], { padding, duration: 1 });
    } else {
      map.fitBounds(extents[island], { padding, animate: false });
    }
  }
  function fitOnResize(island) {
    const { clientWidth, clientHeight } = map.getContainer();
    if (clientWidth && clientHeight && (clientWidth !== fittedSize?.x || clientHeight !== fittedSize?.y)) {
      fit(island);
    }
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
  const services = L.layerGroup().addTo(map);
  function filter(matches, points = [], serviceGlyph = "") {
    guideServiceIcon = serviceGlyph;
    services.clearLayers();
    for (const [id, category, name, lat, lon] of points) {
      const detail = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = name;
      const source = document.createElement("a");
      source.textContent = "Open map record";
      source.href = "https://www.openstreetmap.org/" + (id.startsWith("n") ? "node/" : "way/") + id.slice(1);
      source.target = "_blank";
      source.rel = "noopener";
      detail.append(title, document.createElement("br"), source);
      L.marker([lat, lon], {
        title: name, alt: name,
        icon: L.divIcon({ className: "placepin service-pin", html: serviceIcon(category, 17), iconSize: [28, 28] }),
      }).bindPopup(detail).addTo(services);
    }
    for (const place of places) {
      const marker = markers.get(place.id);
      if (matches(place)) marker.addTo(map);
      else marker.remove();
    }
  }
  return { fit, fitOnResize, select, filter, locate };
}
