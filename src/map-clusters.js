import {record} from "./diagnostics.js";
import L from "leaflet";
import { islandAtLongitude } from "./guide-rules.js";

// Merge nearest neighbours in projected pixels so panning never reshuffles the groups.
function groupPins(map, pins) {
  const radius = map.getZoom() < 10 ? 66 : 44;
  const groups = pins.map(pin => ({
    pins: [pin],
    center: map.project(pin.location),
    island: islandAtLongitude(pin.location.lng),
  }));
  while (true) {
    let pair, nearest = radius;
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const a = groups[i], b = groups[j];
        if (a.island !== b.island) continue;
        const distance = a.center.distanceTo(b.center);
        if (distance < nearest) {
          nearest = distance;
          pair = [i, j];
        }
      }
    }
    if (!pair) return groups;
    const a = groups[pair[0]], [b] = groups.splice(pair[1], 1);
    a.center = a.center.multiplyBy(a.pins.length).add(b.center.multiplyBy(b.pins.length))
      .divideBy(a.pins.length + b.pins.length);
    a.pins.push(...b.pins);
  }
}

// Keep a pin at its true location wherever possible. Dense or coincident pins
// take the nearest available position on successively larger rings.
function freePosition(origin, occupied) {
  const spacing = 42;
  if (occupied.every(point => point.distanceTo(origin) >= spacing)) return origin;
  for (let ring = 1; ; ring++) {
    const slots = 6 * ring;
    for (let i = 0; i < slots; i++) {
      const angle = 2 * Math.PI * i / slots - Math.PI / 2;
      const point = origin.add([Math.cos(angle) * ring * spacing, Math.sin(angle) * ring * spacing]);
      if (occupied.every(other => other.distanceTo(point) >= spacing - 0.1)) return point;
    }
  }
}

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

export function mapClusters(map, waypoint, visibleSize, cameraCenter) {
  const displayed = L.layerGroup().addTo(map);
  const badges = L.layerGroup().addTo(map);
  const leaders = L.layerGroup().addTo(map);
  let pins = [], expanded, selected, pendingGroup;
  let zooming = false, revealed;

  function cancelPendingGroup() { pendingGroup = undefined; }
  const inputEvents = ["pointerdown", "wheel", "keydown"];
  for (const event of inputEvents) document.addEventListener(event, cancelPendingGroup, { capture: true, passive: true });
  map.once("unload", () => {
    for (const event of inputEvents) document.removeEventListener(event, cancelPendingGroup, true);
  });

  function select(marker) {
    selected = marker;
    if (revealed && revealed.marker !== marker) {
      revealed = undefined;
      render();
    } else updateBadges();
  }
  function updateBadges() {
    badges.eachLayer(badge => {
      badge.getElement().classList.toggle("chosen", badge.members.includes(selected));
    });
  }

  function openGroup(members, origin, fromKeyboard) {
    record("map","cluster","ok",{metric:"count",value:members.length});
    // Leaflet ignores a second animated setView until its current zoom finishes.
    if (zooming) {
      pendingGroup = () => openGroup(members, origin, fromKeyboard);
      return;
    }
    const bounds = L.latLngBounds(members.map(pin => pin.location));
    const size = visibleSize();
    const padding = L.point(Math.min(90, size.x / 3), Math.min(100, size.y / 3));
    padding.y += map.getSize().y - size.y;
    const current = map.getZoom();
    const zoom = Math.min(map.getMaxZoom(), Math.max(current + 1, map.getBoundsZoom(bounds, false, padding)));
    expanded = {
      members: new Set(members), origin, zoom,
      scatter: true, focus: fromKeyboard,
    };
    map.closePopup();
    map.setView(cameraCenter(bounds.getCenter(), zoom), zoom, { animate: !reducedMotion.matches });
    if (current === zoom) render();
  }

  function addBadge(group) {
    const count = group.pins.length;
    const label = `Zoom to ${count} places`;
    const badge = L.marker(map.unproject(group.center), {
      title: label,
      zIndexOffset: 260,
      icon: L.divIcon({
        className: "map-cluster", html: `<span class="pin-face cluster-face">${count}</span>`,
        iconSize: [38, 38], iconAnchor: [19, 19],
      }),
    }).addTo(badges);
    badge.members = group.pins.map(pin => pin.marker);
    const element = badge.getElement();
    element.dataset.count = count;
    element.setAttribute("aria-label", label);
    badge.on("click", () => openGroup(group.pins, badge.getLatLng(), false));
    badge.on("keydown", ({ originalEvent }) => {
      if (originalEvent.key !== "Enter" && originalEvent.key !== " ") return;
      L.DomEvent.stop(originalEvent);
      if (!originalEvent.repeat) openGroup(group.pins, badge.getLatLng(), true);
    });
  }

  function render() {
    if (!Number.isFinite(map.getZoom())) return;
    if (expanded && Math.abs(expanded.zoom - map.getZoom()) > 0.01) expanded = undefined;
    badges.clearLayers();
    leaders.clearLayers();
    const focused = revealed?.zoom === map.getZoom() && pins.find(pin => pin.marker === revealed.marker);
    const groups = groupPins(map, pins.filter(pin => pin !== focused && !expanded?.members.has(pin)));
    const occupied = groups.map(group => group.center);
    occupied.push(map.project(waypoint.getLatLng()));
    const singles = new Map();
    if (focused) {
      singles.set(focused, focused.location);
      occupied.push(map.project(focused.location));
    }
    for (const group of groups) {
      if (group.pins.length === 1) singles.set(group.pins[0], group.pins[0].location);
      else addBadge(group);
    }
    for (const pin of expanded?.members || []) {
      const origin = map.project(pin.location);
      const spot = freePosition(origin, occupied);
      const location = spot === origin ? pin.location : map.unproject(spot);
      occupied.push(spot);
      singles.set(pin, location);
      if (spot !== origin) {
        L.polyline([pin.location, location], {
          color: "#4e665a", weight: 1.5, opacity: 0.7, interactive: false,
        }).addTo(leaders);
      }
    }

    const wanted = new Set([...singles.keys()].map(pin => pin.marker));
    displayed.eachLayer(marker => { if (!wanted.has(marker)) displayed.removeLayer(marker); });
    for (const [pin, location] of singles) {
      const marker = pin.marker;
      if (!marker.getLatLng().equals(location)) marker.setLatLng(location);
      displayed.addLayer(marker);
      if (expanded?.scatter && expanded.members.has(pin) && !reducedMotion.matches) {
        const offset = map.project(expanded.origin).subtract(map.project(location));
        marker.getElement().firstElementChild.animate([
          { transform: `translate(${offset.x}px, ${offset.y}px) scale(.6)`, opacity: 0.45 },
          { transform: "none", opacity: 1 },
        ], { duration: 340, easing: "cubic-bezier(.2,.75,.25,1)" });
      }
    }
    if (expanded) {
      if (expanded.focus) expanded.members.values().next().value.marker.getElement().focus({ preventScroll: true });
      expanded.focus = expanded.scatter = false;
    }
    updateBadges();
  }

  function collapse() {
    cancelPendingGroup();
    if (!expanded && !revealed) return;
    expanded = undefined;
    revealed = undefined;
    render();
  }

  function setMarkers(markers) {
    cancelPendingGroup();
    revealed = undefined;
    // Expanded markers can be offset. Restore their geographic coordinates
    // before taking a snapshot of the next filtered set.
    for (const pin of pins) {
      if (!pin.marker.getLatLng().equals(pin.location)) pin.marker.setLatLng(pin.location);
    }
    expanded = undefined;
    pins = markers.map(marker => ({ marker, location: marker.getLatLng() }));
    render();
  }

  map.whenReady(() => {
    map.on("zoomstart", () => { zooming = true; });
    map.on("zoomend", () => {
      zooming = false;
      render();
    });
    map.on("moveend", () => {
      if (zooming || !pendingGroup) return;
      const open = pendingGroup;
      cancelPendingGroup();
      open();
    });
    render();
  });
  function reveal(marker, zoom) {
    revealed = { marker, zoom };
    if (map.getZoom() === zoom) render();
  }
  return { setMarkers, select, reveal, collapse, isExpanded: () => Boolean(expanded) };
}
