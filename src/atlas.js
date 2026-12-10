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
    scrollWheelZoom: true,
  });
  const frame = document.getElementById("atlas");
  function visibleSize() {
    return L.point(frame.clientWidth, frame.clientHeight);
  }
  function cameraCenter(location, zoom) {
    // Leaflet centres on the whole canvas, including the area beneath the card.
    const offset = (map.getSize().y - visibleSize().y) / 2;
    return map.unproject(map.project(location, zoom).add([0, offset]), zoom);
  }
  let styleIndex = 0;
  try {
    const savedStyle = localStorage.getItem("malaga-map-style");
    styleIndex = Math.max(0, styles.findIndex(({ file }) => file === savedStyle));
  } catch {}
  function imageUrl() {
    const { file, format = "webp" } = styles[styleIndex];
    return `${import.meta.env.BASE_URL}assets/${file}.${format}`;
  }
  const terrain = L.imageOverlay(imageUrl(), bounds, { interactive: false }).addTo(map);
  function showStyle() {
    const { name } = styles[styleIndex];
    document.querySelector("#map-style-name").textContent = `${styleIndex + 1}/${styles.length} · ${name}`;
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
  for (const [name, point] of [["Upolu", [-13.765, -171.79]], ["Savaiʻi", [-13.415, -172.49]]]) {
    L.marker(point, {
      interactive: false,
      keyboard: false,
      icon: L.divIcon({
        className: "island-name",
        html: `<span>${name}</span>`,
        iconSize: [150, 26],
        iconAnchor: [75, 26],
      }),
    }).addTo(map);
  }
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
    cancelQueuedPan();
    clusters.collapse();
    map.setView(cameraCenter(waypoint.getLatLng(), 11), 11, { animate: false });
    waypoint.openPopup();
  }
  const markers = new Map();
  const clusters = mapClusters(map, waypoint, visibleSize, cameraCenter);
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
  let fittedSize, fittedFrameHeight, overviewZoom, framedIsland;
  let zooming = false, afterZoom;
  map.on("zoomstart", () => { zooming = true; });
  map.on("zoomend", () => {
    zooming = false;
    const resume = afterZoom;
    afterZoom = undefined;
    resume?.();
  });
  function cancelQueuedPan() { afterZoom = undefined; }
  for (const event of ["pointerdown", "wheel", "keydown"]) {
    map.getContainer().addEventListener(event, cancelQueuedPan, { capture: true, passive: true });
  }
  function measureFrame() {
    map.invalidateSize({ pan: false });
    fittedSize = map.getSize();
    fittedFrameHeight = frame.clientHeight;
    const overlap = fittedSize.y - fittedFrameHeight;
    map.getContainer().style.setProperty("--card-overlap", overlap + "px");
    return overlap;
  }
  function fit(island, switching = false) {
    const overlap = measureFrame();
    if (zooming || afterZoom) {
      afterZoom = () => fit(island, switching);
      return;
    }
    clusters.collapse();
    // Both islands share the same overview scale for the crossing.
    const controlSpace = Math.min(100, fittedFrameHeight * .4);
    if (!switching) {
      overviewZoom = Math.min(...Object.values(extents).map(extent =>
        map.getBoundsZoom(extent, false, L.point(30, overlap + controlSpace))));
    }
    const zoom = switching ? Math.min(map.getZoom(), overviewZoom) : overviewZoom;
    // A tall card can put the camera centre south of the artwork. Include the
    // whole canvas at each island stop so Leaflet cannot clamp the pan early.
    const panBounds = L.latLngBounds(bounds);
    const halfSize = fittedSize.divideBy(2).add([2, 2]);
    const centers = {};
    for (const [name, extent] of Object.entries(extents)) {
      const islandBounds = L.latLngBounds(extent);
      const midpoint = map.project(islandBounds.getNorthWest(), zoom)
        .add(map.project(islandBounds.getSouthEast(), zoom)).divideBy(2);
      const target = midpoint.add([0, overlap / 2]);
      panBounds.extend(map.unproject(target.subtract(halfSize), zoom));
      panBounds.extend(map.unproject(target.add(halfSize), zoom));
      centers[name] = map.unproject(target, zoom);
    }
    // The bounds handler is installed at construction. Update its limits before
    // the requested move so setMaxBounds cannot start a competing correction pan.
    map.options.maxBounds = panBounds;
    const animate = switching && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    function crossToIsland() {
      framedIsland = island;
      map.panTo(centers[island], { animate, duration: 0.48, easeLinearity: 0.4 });
    }
    if (switching) map.closePopup();
    if (animate && map.getZoom() > zoom + .001) {
      afterZoom = crossToIsland;
      map.setView(centers[framedIsland], zoom, { animate: true });
    } else if (animate) {
      crossToIsland();
    } else {
      framedIsland = island;
      map.setView(centers[island], zoom, { animate: false });
    }
  }
  function fitOnResize(island) {
    const { clientWidth, clientHeight } = map.getContainer();
    if (!clientWidth || !clientHeight) return;
    if (clientWidth === fittedSize?.x && clientHeight === fittedSize?.y && frame.clientHeight === fittedFrameHeight) return;
    if (clusters.isExpanded()) {
      measureFrame();
      return;
    }
    fit(island);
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
  function zoomBy(step) {
    cancelQueuedPan();
    const zoom = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), map.getZoom() + step));
    map.setZoomAround(visibleSize().divideBy(2), zoom);
  }
  document.querySelector("#plus").onclick = () => zoomBy(map.options.zoomDelta);
  document.querySelector("#minus").onclick = () => zoomBy(-map.options.zoomDelta);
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
