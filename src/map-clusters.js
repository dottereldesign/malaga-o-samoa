import {record} from "./diagnostics.js";
import L from "leaflet";
import { groupPins } from "./group-pins.js";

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
const scatterLimit = 12;

export function mapClusters(map, waypoint, visibleSize, cameraCenter) {
  const displayed = L.layerGroup().addTo(map);
  const badges = L.layerGroup().addTo(map);
  const leaders = L.layerGroup().addTo(map);
  let pins = [], expanded, selected, pendingGroup;
  let activeBadges = new Map();
  let zooming = false, revealed;

  function cancelPendingGroup() { pendingGroup = undefined; }
  const inputEvents = ["pointerdown", "wheel", "keydown"];
  for (const event of inputEvents) document.addEventListener(event, cancelPendingGroup, { capture: true, passive: true });
  map.once("unload", () => {
    for (const event of inputEvents) document.removeEventListener(event, cancelPendingGroup, true);
  });

  function select(marker, focusing) {
    if (selected === marker && !revealed) return;
    selected = marker;
    if (revealed && revealed.marker !== marker) {
      revealed = undefined;
      // Direct focus immediately reveals the next marker. Avoid rebuilding
      // the intermediate cluster layout only to discard it on that same tap.
      if (!focusing) render();
    } else updateBadges();
  }
  function updateBadges() {
    badges.eachLayer(badge => {
      badge.getElement().classList.toggle("chosen", badge.pins.some(pin => pin.marker === selected));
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
    revealed = undefined;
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
    // The weighted centre of a crowded badge keeps the busiest part in
    // view even when the group's bounds include a distant outlier.
    const center = members.length > scatterLimit ? origin : bounds.getCenter();
    map.setView(cameraCenter(center, zoom), zoom, { animate: !reducedMotion.matches });
    if (current === zoom) render();
  }

  function scatter(marker, pin) {
    if (!expanded?.scatter || !expanded.members.has(pin) || reducedMotion.matches) return;
    const offset = map.project(expanded.origin).subtract(map.project(marker.getLatLng()));
    marker.getElement().firstElementChild.animate([
      { transform: `translate(${offset.x}px, ${offset.y}px) scale(.6)`, opacity: 0.45 },
      { transform: "none", opacity: 1 },
    ], { duration: 340, easing: "cubic-bezier(.2,.75,.25,1)" });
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
    badge.pins = group.pins;
    const element = badge.getElement();
    element.dataset.count = count;
    element.dataset.digits = String(count).length;
    element.setAttribute("aria-label", label);
    badge.on("click", () => openGroup(group.pins, badge.getLatLng(), false));
    badge.on("keydown", ({ originalEvent }) => {
      if (originalEvent.key !== "Enter" && originalEvent.key !== " ") return;
      L.DomEvent.stop(originalEvent);
      if (!originalEvent.repeat) openGroup(group.pins, badge.getLatLng(), true);
    });
    return badge;
  }

  function render() {
    if (!Number.isFinite(map.getZoom())) return;
    if (expanded && Math.abs(expanded.zoom - map.getZoom()) > 0.01) expanded = undefined;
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
    if (expanded) {
      // Apia alone can hold more than 80 stays in one badge. Spread the
      // nearest groups first, then fan out the chosen group on the next tap.
      const members = [...expanded.members];
      const spread = groupPins(map, members, members.length > scatterLimit ? scatterLimit : 1);
      for (const group of spread) {
        const origin = group.center;
        const spot = freePosition(origin, occupied);
        occupied.push(spot);
        if (spot !== origin) {
          L.polyline([map.unproject(origin), map.unproject(spot)], {
            color: "#4e665a", weight: 1.5, opacity: 0.7, interactive: false,
          }).addTo(leaders);
        }
        if (group.pins.length === 1) {
          const pin = group.pins[0];
          singles.set(pin, spot === origin ? pin.location : map.unproject(spot));
        } else {
          group.center = spot;
          groups.push(group);
        }
      }
    }
    const nextBadges = new Map();
    for (const group of groups) {
      const first = group.pins[0];
      if (group.pins.length === 1) {
        singles.set(first, first.location);
        continue;
      }
      let badge = activeBadges.get(first);
      // Preserve the marker, its keyboard focus and its listeners while
      // the same places remain together at neighbouring zoom levels.
      if (badge && badge.pins.length === group.pins.length && group.pins.every((pin, i) => pin === badge.pins[i])) {
        activeBadges.delete(first);
        const location = map.unproject(group.center);
        if (!badge.getLatLng().equals(location)) badge.setLatLng(location);
      } else {
        badge = addBadge(group);
      }
      scatter(badge, first);
      nextBadges.set(first, badge);
    }
    for (const badge of activeBadges.values()) badges.removeLayer(badge);
    activeBadges = nextBadges;

    const wanted = new Set([...singles.keys()].map(pin => pin.marker));
    displayed.eachLayer(marker => { if (!wanted.has(marker)) displayed.removeLayer(marker); });
    for (const [pin, location] of singles) {
      const marker = pin.marker;
      if (!marker.getLatLng().equals(location)) marker.setLatLng(location);
      displayed.addLayer(marker);
      scatter(marker, pin);
    }
    if (expanded) {
      if (expanded.focus) {
        const pin = expanded.members.values().next().value;
        const target = pin.marker.getElement() || activeBadges.get(pin)?.getElement();
        target?.focus({ preventScroll: true });
      }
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
    cancelPendingGroup();
    // A direct jump supersedes the current cluster expansion. Restore its
    // geographic point before asking the camera to centre on this marker.
    if (expanded) {
      const pin = pins.find(pin => pin.marker === marker);
      if (pin) marker.setLatLng(pin.location);
      expanded = undefined;
    }
    revealed = { marker, zoom };
    if (map.getZoom() === zoom) render();
  }
  const focusedElement = () => revealed?.marker.getElement();
  return { setMarkers, select, reveal, collapse, focusedElement, isExpanded: () => Boolean(expanded) };
}
