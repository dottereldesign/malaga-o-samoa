import {isRecording, localDiagnostics, record, span} from "./diagnostics.js";
import L from "leaflet";
import { stayDetail } from "./stays.js";
import "leaflet/dist/leaflet.css";
import bounds from "./bounds.json";
import { places } from "./content.js";
import { demoPoint } from "./guide-rules.js";
import { mapGlyph } from "./map-glyphs.js";
import { mapClusters } from "./map-clusters.js";
import { oceanLayer } from "./ocean.js";
import { studioOceanLayer } from "./studio-oceans.js";
import {setupWeather} from "./map-weather.js";
import { studioMarker } from "./studio-markers.js";
import { STUDIO_LANDS } from "./studio-lands.js";

export function atlas(onSelect, onVisibleIsland, onBackgroundTap, appearance) {
  const map = L.map("map", {
    trackResize: false,
    zoomControl: false,
    attributionControl: false,
    zoomSnap: 0.05,
    zoomDelta: 0.6,
    bounceAtZoomLimits: false,
    maxZoom: 11,
    maxBounds: bounds,
    maxBoundsViscosity: 1,
    scrollWheelZoom: true,
  });
  if (localDiagnostics) {
    let finishMove;
    map.on("movestart", () => { finishMove = span("map","pan"); });
    map.on("moveend", () => { finishMove?.(); finishMove = null; });
    map.on("zoomend", () => record("map","zoom"));
    map.on("movestart", () => sampleCameraFrames());
  }
  let sampling = false;
  function sampleCameraFrames() {
    if (!isRecording() || sampling || document.hidden || Math.random() >= .01) return;
    sampling = true;
    let previous = performance.now();
    const start = previous, gaps = [];
    const style = document.getElementById("app").dataset.mapStyle;
    function tick(now) {
      if (!isRecording() || document.hidden) { sampling = false; return; }
      gaps.push(now - previous);
      previous = now;
      if (now - start < 1200) { requestAnimationFrame(tick); return; }
      sampling = false;
      gaps.sort((a,b) => a-b);
      record("map","frame","ok",{style, sample:.01, metric:"frame_p95", value:Math.round(gaps[Math.ceil(.95*gaps.length)-1])});
    }
    requestAnimationFrame(tick);
  }
  const frame = document.getElementById("atlas");
  function visibleSize() {
    return L.point(frame.clientWidth, frame.clientHeight);
  }
  function cameraCenter(location, zoom) {
    // Leaflet centres on the whole canvas, including the area beneath the card.
    const offset = (map.getSize().y - visibleSize().y) / 2;
    return map.unproject(map.project(location, zoom).add([0, offset]), zoom);
  }
  const base = L.imageOverlay(appearance.artwork, bounds, { interactive: false }).addTo(map);
  const detail = L.tileLayer(import.meta.env.BASE_URL + "assets/watercolour/shore/{x}-{y}.webp", {
    bounds, minZoom: 10, maxZoom: 11, minNativeZoom: 11, maxNativeZoom: 11,
    pane: "overlayPane", zIndex: 2, noWrap: true, keepBuffer: 1,
  });
  // GridLayer rounds the zoom to request tiles but prunes them at the actual
  // minZoom. At 9.5 this produced a load event followed by an empty tile pane.
  let reliefEnabled, pinFamily = appearance.pins;
  let detailTimer, detailFailed = false;
  function showOverview() {
    clearTimeout(detailTimer);
    base.setOpacity(1);
  }
  function syncDetail() {
    if (reliefEnabled && map.getZoom() >= detail.options.minZoom) {
      detail.addTo(map);
    } else {
      showOverview();
      detail.remove();
    }
  }
  detail.on("loading remove", () => {
    detailFailed = false;
    showOverview();
  });
  detail.on("tileerror", () => { if (!detailFailed) record("map","resource","failed",{fault:"asset"}); detailFailed = true; });
  detail.on("load", () => {
    clearTimeout(detailTimer);
    if (detailFailed) return;
    detailTimer = setTimeout(() => {
      if (map.hasLayer(detail) && map.getZoom() >= detail.options.minZoom &&
          detail.getContainer()?.querySelector(".leaflet-tile-loaded")) base.setOpacity(0);
    }, 250);
  });
  map.on("zoomend", syncDetail);

  // Cloud banks use the terrain's projection and zoom animation. Only light
  // and falling rain are screen effects, underneath the labels and pins.
  const sky = map.createPane("atmosphere");
  sky.style.zIndex = "450";
  sky.style.pointerEvents = "none";
  sky.append(frame.querySelector(".map-atmosphere"));
  const weather = setupWeather(sky,frame);
  const banks = sky.querySelector(".sky-clouds");
  const CloudOverlay = L.ImageOverlay.extend({
    _initImage() {
      this._image = banks;
      if (this._zoomAnimated) banks.classList.add("leaflet-zoom-animated");
    },
  });
  new CloudOverlay(null,bounds,{pane:banks.parentElement}).addTo(map);
  // Pinch and flyTo emit fractional zooms. A wheel zoom supplies its
  // destination up front, then Leaflet interpolates the overlay in CSS.
  let islandZoom;
  function fadeClouds({zoom=map.getZoom()}) {
    if (islandZoom == null || zoom == null) return;
    const range=Math.min(1.9,map.getMaxZoom()-islandZoom);
    const t=Math.max(0,Math.min(1,(zoom-islandZoom)/range));
    banks.style.setProperty("--cloud-visibility",1-t*t*(3-2*t));
  }
  map.on("zoom zoomanim zoomend",fadeClouds);
  const screens = sky.querySelectorAll(".weather-screen,.map-atmosphere");
  function positionSky() {
    if (sky.hidden || map.getZoom() === undefined) return;
    const origin = map.containerPointToLayerPoint([0, 0]);
    for (const screen of screens) L.DomUtil.setPosition(screen,origin);
  }
  function sizeSky() {
    if (sky.hidden) return;
    sky.style.width = map.getContainer().clientWidth + "px";
    sky.style.height = map.getContainer().clientHeight + "px";
  }
  map.on("move viewreset", positionSky);
  let waterId, sea, incomingSea, seaFade;
  function changeWater(id) {
    clearTimeout(seaFade);
    incomingSea?.remove();
    incomingSea = null;
    waterId = id;
    const layer = id?.startsWith("sea-") ? studioOceanLayer : oceanLayer;
    if (!id || !sea) {
      sea?.remove();
      sea = id ? layer(id).addTo(map) : null;
      return;
    }
    // Leave the last surface visible while Leaflet loads and fades in its replacement.
    const next = layer(id, () => {
      if (incomingSea !== next) return;
      seaFade = setTimeout(() => {
        sea.remove();
        sea = next;
        incomingSea = null;
      }, 250);
    });
    incomingSea = next;
    next.addTo(map);
  }
  function setAppearance(next) {
    // Optional styles may still be downloading when a traveller goes offline.
    // The first land and sea are part of the verified core installation.
    base.options.errorOverlayUrl = next.style === "studio" ? STUDIO_LANDS[0].url : "";
    if (base.getElement()?.getAttribute("src") !== next.artwork) base.setUrl(next.artwork);
    if (next.ocean !== waterId) changeWater(next.ocean);
    if (pinFamily !== next.pins) {
      pinFamily = next.pins;
      restyleMarkers();
    }
    reliefEnabled = next.style === "watercolour" || next.style === "golden-hour";
    syncDetail();
    sky.hidden = !["studio","golden-hour"].includes(next.style);
    weather(next.style==="studio");
    sizeSky();
    positionSky();
  }
  setAppearance(appearance);
  for (const [name, point] of [["Upolu", [-13.765, -171.79]], ["Savaiʻi", [-13.415, -172.49]]]) {
    L.marker(point, {
      interactive: false,
      keyboard: false,
      icon: L.divIcon({
        className: "island-name",
        html: `<span>${name.replace("ʻ", '<b class="island-mark">ʻ</b>')}</span>`,
        iconSize: [150, 26],
        iconAnchor: [75, 26],
      }),
    }).addTo(map);
  }
  const waypointLabel = "You are here";
  const waypoint = L.marker(demoPoint, {
    title: waypointLabel,
    alt: waypointLabel,
    // Nearby selectable places take priority. The Locate control always opens this waypoint.
    zIndexOffset: -1000,
    icon: L.divIcon({ className: "demo-waypoint", iconSize: [44, 44], iconAnchor: [22, 22] }),
  }).addTo(map);
  function setWaypoint(point) {
    waypoint.setLatLng(point || demoPoint).closePopup().bindPopup(waypointLabel);
    const control = document.getElementById("locate");
    control.title = point ? "Show my location" : "Show demo location in Apia";
    control.setAttribute("aria-label", point ? "Show location · your location" : "Show location · demo in Apia");
  }
  function locate() {
    record("map","locate");
    beginExploring();
    if (zooming) {
      afterZoom = locate;
      return;
    }
    clusters.collapse();
    map.closePopup();
    map.stop();
    const target = waypoint.getLatLng();
    const closeZoom = map.getMaxZoom();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      map.setView(cameraCenter(target, closeZoom), closeZoom, { animate: false });
      waypoint.openPopup();
      return;
    }
    const travelZoom = Math.max(map.getMinZoom(), Math.min(map.getZoom() - 0.8,
      map.getBoundsZoom(L.latLngBounds(visibleCenter(), target), false,
        map.getSize().subtract(visibleSize()).add([48, 48]))));
    function glide(point, zoom, duration, next) {
      onArrival(next);
      locatingFlight = true;
      map.flyTo(cameraCenter(point, zoom), zoom, { duration });
    }
    function approach() {
      glide(target, closeZoom, 1.4 + 0.35 * (closeZoom - travelZoom), () => waypoint.openPopup());
    }
    function cross() {
      onArrival(approach);
      map.panTo(cameraCenter(target, travelZoom), {
        animate: true, duration: 0.9, easeLinearity: 0.5,
      });
    }
    if (map.getZoom() > travelZoom) {
      glide(visibleCenter(), travelZoom, 0.85 + 0.25 * (map.getZoom() - travelZoom), cross);
    } else {
      cross();
    }
  }
  const markers = new Map();
  const services = new Map();
  const clusters = mapClusters(map, waypoint, visibleSize, cameraCenter);
  let guideServiceIcon = "";
  function pinIcon(glyph, extraClass = "") {
    return L.divIcon({
      className: ("placepin " + extraClass).trim(),
      html: `<span class="pin-face">${pinFamily ? studioMarker(glyph, pinFamily) : mapGlyph(glyph)}</span>`,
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
    function pick() {
      onSelect(p);
      const height = frame.clientHeight;
      map.panInside(m.getLatLng(), {
        paddingTopLeft: [22, 44],
        paddingBottomRight: [22, map.getSize().y - height + Math.min(64, height / 4)],
        animate: !matchMedia("(prefers-reduced-motion: reduce)").matches,
      });
    }
    m.on("click", pick);
    m.on("keydown", ({ originalEvent }) => {
      if (originalEvent.key !== "Enter" && originalEvent.key !== " ") return;
      L.DomEvent.stop(originalEvent);
      if (!originalEvent.repeat) pick();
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
  let fittedSize, fittedFrameHeight, framedIsland, exploredCenter;
  let exploring = false;
  const wholeGuide = L.latLngBounds(extents.Upolu).extend(L.latLngBounds(extents.Savaiʻi));
  const projectedSize = map.project(wholeGuide.getSouthEast(),0)
    .subtract(map.project(wholeGuide.getNorthWest(),0));
  let overviewOffset = 0, overviewFrame;

  // Leaflet constrains the edges of the full canvas. Allow the centre of
  // the *visible* viewport to reach either coast, even with a sheet open.
  function updateLimits(zoom = map.getZoom()) {
    if (!Number.isFinite(zoom) || !fittedSize) return;
    const width = projectedSize.x*2**zoom;
    frame.toggleAttribute("data-wide",width<440);
    frame.toggleAttribute("data-compact",width<235);
    const offset = L.point(0,(fittedSize.y - fittedFrameHeight)/2);
    const half = fittedSize.divideBy(2).add([2,2]);
    const area = L.latLngBounds(bounds);
    const corner = point => map.project(point,zoom).add(offset);
    map.options.maxBounds = L.latLngBounds(
      map.unproject(corner(area.getNorthWest()).subtract(half),zoom),
      map.unproject(corner(area.getSouthEast()).add(half),zoom),
    );
  }
  function updateScale() {
    // Work from projected coordinates, independent of the previous minimum.
    const toolbar = frame.querySelector(".studio-toolbar")?.offsetHeight || 0;
    const top = (toolbar ? toolbar+18 : 0) + 36;
    const bottom = frame.querySelector(".island-controls").offsetHeight + 24;
    overviewOffset = (top-bottom)/2;
    const available = Math.max(fittedFrameHeight-top-bottom, fittedFrameHeight*.42);
    const sideSpace = fittedFrameHeight < 265 ? 72 : 48;
    const scale = Math.min((fittedSize.x-sideSpace)/projectedSize.x, available/projectedSize.y);
    const snap = map.options.zoomSnap;
    map.options.minZoom = Math.min(10,Math.floor(Math.log2(Math.max(1,scale))/snap)*snap);
    updateLimits();
  }
  function showBoth() {
    if (zooming || afterCrossing || locatingFlight || !frame.clientWidth) return;
    const zoom = map.getMinZoom();
    const mid = map.project(wholeGuide.getCenter(),zoom).subtract([0,overviewOffset]);
    map.setView(cameraCenter(map.unproject(mid,zoom),zoom),zoom,{
      animate:!matchMedia("(prefers-reduced-motion: reduce)").matches,
      pan:{duration:.34,easeLinearity:.4},
    });
  }
  function visibleCenter() {
    return map.containerPointToLatLng(visibleSize().divideBy(2));
  }
  function recordView() {
    if ((!exploring && !clusters.isExpanded()) || !frame.clientWidth) return;
    exploredCenter = visibleCenter();
    const longitude = exploredCenter.lng;
    // Keep the toggle steady while the centre hovers over the strait.
    const island = longitude < -172.16 ? "Savaiʻi" : longitude > -172.12 ? "Upolu" : framedIsland;
    if (island && island !== framedIsland) {
      framedIsland = island;
      onVisibleIsland(island);
    }
  }
  function beginExploring(event) {
    cancelAnimationFrame(overviewFrame);
    if (event && (afterZoom || afterCrossing || locatingFlight)) {
      const action = event.pointerType === "touch" ? "camera-touch"
        : event.type === "wheel" ? "camera-wheel"
        : event.type === "keydown" ? "camera-key" : "camera-input";
      record("map",action,"cancelled");
    }
    cancelQueuedPan();
    exploring = true;
    recordView();
  }
  map.on("dragstart boxzoomstart", beginExploring);
  map.on("drag moveend", recordView);
  let zooming = false, afterZoom, afterCrossing, arrivalFrame;
  let locatingFlight = false;
  map.on("zoomstart", () => { zooming = true; });
  map.on("zoomend", () => {
    zooming = false;
    updateLimits();
    const resume = afterZoom;
    afterZoom = undefined;
    if (resume) resume();
    else if (exploring && !locatingFlight && map.getZoom() <= map.getMinZoom()+.001) {
      overviewFrame = requestAnimationFrame(showBoth);
    }
  });
  function cancelArrival() {
    if (afterCrossing) map.off("moveend", afterCrossing);
    afterCrossing = undefined;
    cancelAnimationFrame(arrivalFrame);
    if (locatingFlight) {
      locatingFlight = false;
      map.setView(map.getCenter(), map.getZoom(), { reset: true, animate: false });
      // Leaflet stops an interrupted flight without ending its zoom lifecycle.
      if (zooming) map.fire("zoomend");
    }
  }
  function onArrival(next) {
    afterCrossing = () => {
      locatingFlight = false;
      cancelArrival();
      arrivalFrame = requestAnimationFrame(next);
    };
    map.on("moveend", afterCrossing);
  }
  function cancelQueuedPan() {
    afterZoom = undefined;
    cancelArrival();
  }
  const container = map.getContainer();
  let dismissTimer;
  const cancelDismiss = () => clearTimeout(dismissTimer);
  map.on("click", ({originalEvent}) => {
    if (originalEvent.target.closest(".leaflet-interactive, .leaflet-popup, .leaflet-control")) return;
    cancelDismiss();
    if (originalEvent.detail < 2) dismissTimer = setTimeout(onBackgroundTap, 300);
  });
  map.on("dblclick zoomstart dragstart", cancelDismiss);
  document.addEventListener("pointerdown", cancelDismiss, {capture: true, passive: true});
  document.addEventListener("keydown", cancelDismiss, true);
  for (const event of ["pointerdown", "wheel", "keydown"]) {
    container.addEventListener(event, beginExploring, { capture: true, passive: true });
  }
  function measureFrame() {
    map.invalidateSize({ pan: false });
    fittedSize = map.getSize();
    fittedFrameHeight = frame.clientHeight;
    updateScale();
    const overlap = fittedSize.y - fittedFrameHeight;
    return overlap;
  }
  function fit(island, switching = false) {
    cancelAnimationFrame(overviewFrame);
    if (switching) record("map","island");
    if (switching && (afterCrossing || locatingFlight)) record("map","camera-retarget","cancelled");
    cancelArrival();
    const departure = switching ? visibleCenter() : undefined;
    framedIsland = island;
    exploring = false;
    exploredCenter = undefined;
    onVisibleIsland(island);
    const overlap = measureFrame();
    if (zooming || afterZoom) {
      afterZoom = () => fit(island, switching);
      return;
    }
    clusters.collapse();
    // Both islands share the same overview scale for the crossing.
    const controlSpace = Math.min(100, fittedFrameHeight * .4);
    const overviewZoom = Math.min(...Object.values(extents).map(extent =>
      map.getBoundsZoom(extent, false, L.point(30, overlap + controlSpace))));
    islandZoom = Math.min(overviewZoom,map.getMaxZoom()-1);
    fadeClouds({});
    const animate = switching && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const zoom = animate ? Math.min(map.getZoom(), overviewZoom) : overviewZoom;
    updateLimits(zoom);
    const destination = L.latLngBounds(extents[island]).getCenter();
    function crossToIsland() {
      map.panTo(cameraCenter(destination, zoom), { animate, duration: 0.48, easeLinearity: 0.4 });
    }
    if (switching) map.closePopup();
    if (animate && map.getZoom() > zoom + .001) {
      afterZoom = crossToIsland;
      map.setView(cameraCenter(departure, zoom), zoom, { animate: true });
    } else if (animate) {
      if (zoom < overviewZoom - .001) {
        // Stop the previous pan before listening for this crossing's arrival.
        map.stop();
        afterCrossing = () => {
          cancelArrival();
          map.setView(cameraCenter(destination, overviewZoom), overviewZoom, { animate: true });
        };
        map.on("moveend", afterCrossing);
      }
      crossToIsland();
    } else {
      map.setView(cameraCenter(destination, zoom), zoom, { animate: false });
    }
  }
  function fitOnResize(island) {
    sizeSky();
    const { clientWidth, clientHeight } = map.getContainer();
    if (!clientWidth || !clientHeight) return;
    if (clientWidth === fittedSize?.x && clientHeight === fittedSize?.y) {
      if (fittedFrameHeight === frame.clientHeight) return;
      const wasWide = map.getZoom() <= map.getMinZoom()+.001;
      fittedFrameHeight = frame.clientHeight;
      updateScale();
      if (wasWide || map.getZoom() < map.getMinZoom()) showBoth();
      recordView();
      return;
    }
    if (exploredCenter || clusters.isExpanded()) {
      const center = exploredCenter, wasWide = map.getZoom() <= map.getMinZoom()+.001;
      measureFrame();
      if (wasWide || map.getZoom() < map.getMinZoom()) showBoth();
      else if (center) map.setView(cameraCenter(center, map.getZoom()), map.getZoom(), { animate: false });
      return;
    }
    fit(island);
  }
  let lastSelection, lastGlyph = "";
  function restyleMarkers() {
    // Keep Leaflet's marker objects, expanded groups, tooltips and open
    // visitor popups intact. Only the artwork inside the pins changes.
    for (const place of places) {
      markers.get(place.id).setIcon(pinIcon(guideServiceIcon || place.type, place === lastSelection ? "chosen" : ""));
    }
    for (const [marker,category] of services) marker.setIcon(pinIcon(category, "service-pin"));
  }
  function select(p) {
    const opening = p && !lastSelection;
    const changed = lastGlyph !== guideServiceIcon ? places
      : lastSelection === p ? [] : [lastSelection, p].filter(Boolean);
    lastSelection = p;
    lastGlyph = guideServiceIcon;
    for (const place of changed) {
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
    clusters.select(p && markers.get(p.id));
    if (opening && !zooming && !locatingFlight && map.getZoom() > map.getMinZoom()+.001) {
      // Keep the traveller's framing unless the new sheet covers the pin.
      const point = map.latLngToContainerPoint(p.xy);
      const height = visibleSize().y;
      if (point.y > height-58 && point.y <= map.getSize().y) {
        updateLimits();
        map.panBy([0,Math.round(point.y-height/2)], {
          animate:!matchMedia("(prefers-reduced-motion: reduce)").matches, duration:.42,
        });
      }
    }
  }
  function focusPlace(place) {
    record("map","saved-focus");
    beginExploring();
    if (zooming) {
      afterZoom = () => focusPlace(place);
      return;
    }
    map.closePopup();
    clusters.collapse();
    const zoom = map.getMaxZoom();
    const marker = markers.get(place.id);
    clusters.reveal(marker, zoom);
    marker.setZIndexOffset(1000);
    map.setView(cameraCenter(place.xy, zoom), zoom, {
      animate: !matchMedia("(prefers-reduced-motion: reduce)").matches,
      pan: { duration: 0.55 },
    });
  }
  function filter(matches, points = [], serviceGlyph = "") {
    guideServiceIcon = serviceGlyph;
    services.clear();
    const filtered = places.filter(matches).map(place => markers.get(place.id));
    for (const [id, category, name, lat, lon, stay] of points) {
      const popup = () => {
        const detail = stay ? stayDetail(stay) : document.createElement("div");
        if (!stay) {
          const title = document.createElement("strong");
          title.textContent = name;
          const source = document.createElement("a");
          source.textContent = "Open map record";
          source.href = "https://www.openstreetmap.org/" + (id.startsWith("n") ? "node/" : "way/") + id.slice(1);
          source.target = "_blank";
          source.rel = "noopener";
          detail.append(title, document.createElement("br"), source);
        }
        return detail;
      };
      const marker = L.marker([lat, lon], {
        title: name, alt: name,
        icon: pinIcon(category, "service-pin"),
      }).bindPopup(popup);
      services.set(marker,category);
      filtered.push(marker);
    }
    clusters.setMarkers(filtered);
  }
  return { fit, fitOnResize, select, focusPlace, filter, locate, setWaypoint, setAppearance };
}
