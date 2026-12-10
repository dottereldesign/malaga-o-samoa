import L from "leaflet";
import "leaflet/dist/leaflet.css";
import styles from "./map-styles.json";
import bounds from "./bounds.json";
import { places } from "./content.js";
import { icon } from "./icons.js";
import { mapGlyph } from "./map-glyphs.js";
import { mapClusters } from "./map-clusters.js";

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
  let styleIndex = 0;
  try {
    const savedStyle = localStorage.getItem("malaga-map-style");
    styleIndex = Math.max(0, styles.findIndex(({ file }) => file === savedStyle));
  } catch {}
  const imageUrl = () => import.meta.env.BASE_URL + "assets/" + styles[styleIndex].file + ".webp";
  const terrain = L.imageOverlay(imageUrl(), bounds, { interactive: false }).addTo(map);
  function showStyle() {
    const { name, ocean, dark, darkWater } = styles[styleIndex];
    document.querySelector("#map-style-name").textContent = `${styleIndex + 1}/${styles.length} · ${name}`;
    map.getContainer().style.backgroundColor = ocean;
    const atlas = document.querySelector("#atlas");
    atlas.classList.toggle("dark-map", Boolean(dark));
    atlas.classList.toggle("dark-water", Boolean(darkWater));
  }
  for (const [id, direction, step] of [["previous-style", "prev", -1], ["next-style", "next", 1]]) {
    const button = document.getElementById(id);
    button.innerHTML = icon(direction, 17);
    button.onclick = () => {
      styleIndex = (styleIndex + step + styles.length) % styles.length;
      terrain.setUrl(imageUrl());
      showStyle();
      try { localStorage.setItem("malaga-map-style", styles[styleIndex].file); } catch {}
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
  }).addTo(map);
  function setWaypoint(point) {
    const label = point ? "Your location" : "Demo location in Apia";
    waypoint.options.title = waypoint.options.alt = label;
    waypoint.getElement().title = label;
    waypoint.setLatLng(point || demoPoint).closePopup().bindPopup(point
      ? "Your approximate location" : "Demo location · Apia waterfront<br>Sample waypoint.");
    const control = document.getElementById("locate");
    control.title = point ? "Show my location" : "Show demo location in Apia";
    control.setAttribute("aria-label", control.title);
  }
  function locate() {
    clusters.collapse();
    map.setView(waypoint.getLatLng(), 11, { animate: false });
    waypoint.openPopup();
  }
  const markers = new Map();
  const clusters = mapClusters(map, waypoint);
  let guideServiceIcon = "";
  function pinIcon(glyph, extraClass = "") {
    return L.divIcon({
      className: ("placepin " + extraClass).trim(),
      html: `<span class="pin-face">${mapGlyph(glyph)}</span>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });
  }
  for (const p of places) {
    const m = L.marker(p.xy, {
      title: p.name,
      alt: p.name,
      icon: pinIcon(p.type),
    });
    m.on("click", () => onSelect(p));
    m.on("keydown", ({ originalEvent }) => {
      if (originalEvent.key !== "Enter" && originalEvent.key !== " ") return;
      L.DomEvent.stop(originalEvent);
      if (!originalEvent.repeat) onSelect(p);
    });
    markers.set(p.id, m);
  }
  clusters.setMarkers([...markers.values()]);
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
  function fit(island, switching = false) {
    clusters.collapse();
    map.invalidateSize({ pan: false });
    fittedSize = map.getSize();
    const center = L.latLngBounds(extents[island]).getCenter();
    if (switching) {
      map.closePopup();
      map.panTo(center, {
        animate: !matchMedia("(prefers-reduced-motion: reduce)").matches,
        duration: 0.48,
        easeLinearity: 0.4,
      });
      return;
    }
    // A shared overview scale fits either island throughout a lateral pan.
    const zoom = Math.min(...Object.values(extents).map(extent =>
      map.getBoundsZoom(extent, false, L.point(30, 56))));
    map.setView(center, zoom, { animate: false });
  }
  function fitOnResize(island) {
    const { clientWidth, clientHeight } = map.getContainer();
    if (clientWidth && clientHeight && (clientWidth !== fittedSize?.x || clientHeight !== fittedSize?.y)) {
      if (clusters.isExpanded()) {
        // A different place card can change the map height while browsing a group.
        map.invalidateSize({ pan: false });
        fittedSize = map.getSize();
        return;
      }
      fit(island);
    }
  }
  function select(p) {
    for (const place of places) {
      const m = markers.get(place.id);
      m.unbindTooltip()
        .setIcon(pinIcon(guideServiceIcon || place.type, place === p ? "chosen" : ""))
        .setZIndexOffset(place === p ? 100 : 0);
      if (place === p)
        m.bindTooltip(place.id === "apia" ? "Apia" : place.name, {
          permanent: true,
          direction: "top",
          offset: [0, -12],
          className: "map-label",
        }).openTooltip();
    }
    clusters.select(markers.get(p.id));
  }
  document.querySelector("#plus").onclick = () => map.zoomIn();
  document.querySelector("#minus").onclick = () => map.zoomOut();
  function filter(matches, points = [], serviceGlyph = "") {
    guideServiceIcon = serviceGlyph;
    const filtered = places.filter(matches).map(place => markers.get(place.id));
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
      const marker = L.marker([lat, lon], {
        title: name, alt: name,
        icon: pinIcon(category, "service-pin"),
      }).bindPopup(detail);
      filtered.push(marker);
    }
    clusters.setMarkers(filtered);
  }
  return { fit, fitOnResize, select, filter, locate, setWaypoint };
}
