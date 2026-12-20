import {mapContext,record} from "./diagnostics.js";
import {monitorCamera,monitorSurface} from "./map-metrics.js";
import L from "leaflet";
import { stayDetail } from "./stays.js";
import "leaflet/dist/leaflet.css";
import bounds from "./bounds.json";
import { places } from "./content.js";
import { demoPoint } from "./guide-rules.js";
import { mapClusters } from "./map-clusters.js";
import { setupSignLayout } from "./map-sign-layout.js";
import { studioOceanLayer } from "./studio-oceans.js";
import {ProjectedImage} from "./projected-image.js";
import {setupWeather} from "./map-weather.js";
import {setupCamera,flyToWaypoint} from "./map-camera.js";
import { studioMarker } from "./studio-markers.js";

export function atlas(onSelect, onVisibleIsland, onBackgroundTap, appearance, onPopupChange) {
  let measuring = false;
  // Leaflet checks the destination against maxBounds before it emits any
  // zoom events. Use the destination scale for the canvas padding too.
  const GuideMap = L.Map.extend({
    // Adjust only the distance ratio supplied by Leaflet's pinch handler.
    // Its midpoint tracking and two-finger panning remain native.
    getScaleZoom(scale, fromZoom) {
      if (this.touchZoom?._zooming && fromZoom===this.touchZoom._startZoom)
        scale **= this.options.pinchGain ?? 1;
      return L.Map.prototype.getScaleZoom.call(this,scale,fromZoom);
    },
    setZoomAround(anchor, zoom, options) {
      updateLimits(Math.max(this.getMinZoom(),Math.min(zoom,this.getMaxZoom())));
      return L.Map.prototype.setZoomAround.call(this,anchor,zoom,options);
    },
    panInsideBounds(bounds, options) {
      if (measuring) return this;
      return L.Map.prototype.panInsideBounds.call(this, bounds, options);
    },
  });
  const map = new GuideMap("map", {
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
  monitorCamera(map);
  const frame = document.getElementById("atlas");
  const card = document.getElementById("card");
  function visibleSize() {
    return L.point(frame.clientWidth, frame.clientHeight);
  }
  function cameraCenter(location, zoom, height=visibleSize().y) {
    // Leaflet centres on the whole canvas, including the area beneath the card.
    const offset = (map.getSize().y - height) / 2;
    return map.unproject(map.project(location, zoom).add([0, offset]), zoom);
  }
  const base = new ProjectedImage(appearance.artwork, bounds, { interactive: false }).addTo(map);
  monitorSurface(base,"land-load");
  // Keep a full-resolution copy for the Saved zoom. Android can composite a
  // bitmaprenderer as opaque black over the sea even when the bitmap has
  // alpha. Draw the decoded WebP once into a transparent 2D layer instead.
  let texture, preparing;
  function releaseTerrain() {
    preparing=null;
    if (!texture) return;
    base.setOpacity(1);
    const canvas=texture.getElement();
    texture.remove();
    canvas.width=canvas.height=0;
    texture=null;
  }
  async function prepareTerrain() {
    if (texture || preparing ||
        matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const source=base.getElement();
    if (!source.naturalWidth) return;
    const canvas=document.createElement("canvas");
    preparing=canvas;
    try {
      await source.decode();
      if (preparing!==canvas || !frame.parentElement.hidden) return;
      canvas.width=source.naturalWidth;
      canvas.height=source.naturalHeight;
      const surface=canvas.getContext("2d", {alpha:true});
      if (!surface) return;
      surface.drawImage(source,0,0);
      if (surface.isContextLost?.()) return;
      canvas.addEventListener("contextlost",()=>{
        if (texture?.getElement()===canvas) releaseTerrain();
      },{once:true});
      const CachedTerrain=ProjectedImage.extend({
        _initImage() {
          this._image=canvas;
          canvas.className="land-texture"+(this._zoomAnimated?" leaflet-zoom-animated":"");
        },
      });
      texture=new CachedTerrain(null,bounds).addTo(map);
      base.setOpacity(0);
    } catch {
      // A superseded decode must not tear down a newer Saved visit.
      if (preparing===canvas) releaseTerrain();
    } finally {
      if (preparing===canvas) preparing=null;
    }
  }
  const moving=()=>{frame.dataset.mapBusy="";};
  const settled=()=>{delete frame.dataset.mapBusy;};
  map.on("movestart",moving);
  map.on("moveend",settled);
  // Cloud banks use the terrain's projection and zoom animation. Only light
  // and falling rain are screen effects, underneath the labels and pins.
  const sky = map.createPane("atmosphere");
  sky.style.zIndex = "450";
  sky.style.pointerEvents = "none";
  sky.append(frame.querySelector(".map-atmosphere"));
  const weather = setupWeather(sky,frame,syncWeather);
  setupCamera(map,frame,updateLimits);
  const banks = sky.querySelector(".sky-clouds");
  const CloudOverlay = ProjectedImage.extend({
    _initImage() {
      this._image = banks;
      if (this._zoomAnimated) banks.classList.add("leaflet-zoom-animated");
    },
  });
  const skyLayer = banks.parentElement;
  const overlay = new CloudOverlay(null,bounds,{pane:skyLayer});
  // Pinch and flyTo emit fractional zooms. A wheel zoom supplies its
  // destination up front, then Leaflet interpolates the overlay in CSS.
  let islandZoom;
  function fadeClouds({zoom=map.getZoom()}) {
    if (!weather.enabled || islandZoom == null || zoom == null) return;
    weather.updateZoom(zoom-islandZoom,map.getMaxZoom()-islandZoom);
  }
  const screen = sky.querySelector(".weather-screen");
  function positionSky() {
    if (map.getZoom() === undefined) return;
    const origin = map.containerPointToLayerPoint([0,0]);
    if (!origin.equals(L.DomUtil.getPosition(screen))) L.DomUtil.setPosition(screen,origin);
  }
  function sizeSky() {
    if (sky.hidden) return;
    const {x,y} = map.getSize();
    sky.style.width = x + "px";
    sky.style.height = y + "px";
  }
  function syncWeather({enabled,clouds,screen}) {
    // Hidden overlays still get Leaflet's per-frame projection and layout
    // work. Unsubscribe the whole path unless its output can be seen.
    if (clouds && !map.hasLayer(overlay)) {
      overlay.addTo(map);
    } else if (!clouds && map.hasLayer(overlay)) {
      overlay.remove();
      skyLayer.append(banks);
    }
    map.off("zoom zoomanim zoomend",fadeClouds);
    if(enabled) {
      map.on("zoom zoomanim zoomend",fadeClouds);
      fadeClouds({});
    }
    map.off("move viewreset",positionSky);
    map.off("resize",sizeSky);
    if (clouds || screen) {
      map.on("resize",sizeSky);
      sizeSky();
    }
    if (screen) {
      map.on("move viewreset",positionSky);
      positionSky();
    }
  }
  const sea = studioOceanLayer();
  monitorSurface(sea,"ocean-load");
  sea.addTo(map);
  weather.setActive(true);
  for (const [name, point] of [["Upolu", [-13.765, -171.79]], ["Savaiʻi", [-13.415, -172.49]]]) {
    L.marker(point, {
      interactive: false,
      keyboard: false,
      // Labels have reserved space. Draw them over any connecting lines.
      zIndexOffset: 1500,
      icon: L.divIcon({
        className: "island-name",
        html: `<span>${name.replace("ʻ", '<b class="island-mark">ʻ</b>')}</span>`,
        iconSize: [150, 26],
        iconAnchor: [75, 26],
      }),
    }).addTo(map);
  }
  const waypointLabel = "Apia preview";
  const waypoint = L.marker(demoPoint, {
    title: waypointLabel,
    alt: waypointLabel,
    // Nearby selectable places take priority. The Locate control always opens this waypoint.
    zIndexOffset: -1000,
    icon: L.divIcon({ className: "demo-waypoint", iconSize: [44, 44], iconAnchor: [22, 22] }),
  }).addTo(map);
  function setWaypoint(point) {
    const label = point ? "You are here" : waypointLabel;
    waypoint.options.title = waypoint.options.alt = label;
    const icon = waypoint.getElement();
    if (icon) icon.title = label;
    waypoint.setLatLng(point || demoPoint).closePopup().bindPopup(label);
    const control = document.getElementById("locate");
    control.title = point ? "Show my location" : "Preview Apia";
    control.setAttribute("aria-label", point ? "Show location · your location" : "Preview Apia");
  }
  function locate() {
    if (locatingFlight || afterZoom === locate) return;
    beginExploring();
    if (zooming) {
      requestPopup("waypoint");
      afterZoom = locate;
      return;
    }
    record("map","locate");
    map._stop();
    const target = waypoint.getLatLng(), closeZoom = map.getMaxZoom();
    const size = visibleSize();
    if (!size.x || !size.y) return;
    if (map.getZoom() === closeZoom && map.latLngToContainerPoint(target).distanceTo(size.divideBy(2)) <= 2) {
      if (!waypoint.isPopupOpen()) waypoint.openPopup();
      return;
    }
    clusters.collapse();
    map.closePopup();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      map.setView(cameraCenter(target, closeZoom, size.y), closeZoom, { animate: false });
      waypoint.openPopup();
      return;
    }
    requestPopup("waypoint");
    locatingFlight = flyToWaypoint(map, target, size.y, () => {
      locatingFlight = undefined;
      waypoint.openPopup();
    });
  }
  const markers = new Map();
  const services = new Map();
  const clusters = mapClusters(map, waypoint, visibleSize, cameraCenter);
  setupSignLayout(map, frame, clusters.focusedElement);
  // A tall property listing can overlap the forecast on a small phone.
  // Put it above the controls while keeping the marker at its true point.
  const popupPane = map.createPane("servicePopup", map.getContainer());
  popupPane.classList.add("leaflet-popup-pane");
  let servicePopup, pendingPopup = "";
  // Search and Locate resolve after a camera flight. Keep the intended
  // popup on the same history step as the action that requested it.
  const popupId = () => pendingPopup || servicePopup?.options.serviceId || (waypoint.isPopupOpen() ? "waypoint" : "");
  function requestPopup(id) {
    if (pendingPopup === id) return;
    pendingPopup = id;
    onPopupChange();
  }
  function dismissPopup() {
    if (pendingPopup) cancelQueuedPan();
    map.closePopup();
  }
  const positionPopup = () =>
    L.DomUtil.setPosition(popupPane, L.DomUtil.getPosition(map.getPane("mapPane")));
  map.on("popupopen", ({popup}) => {
    pendingPopup = "";
    onPopupChange();
    if (popup.options.pane !== "servicePopup") return;
    servicePopup = popup;
    positionPopup();
    map.on("move", positionPopup);
  });
  map.on("popupclose", () => {
    servicePopup = undefined;
    map.off("move", positionPopup);
    onPopupChange();
  });
  let guideServiceIcon = "";
  function pinIcon(glyph, extraClass = "") {
    return L.divIcon({
      className: ("placepin " + extraClass).trim(),
      html: `<span class="pin-face">${studioMarker(glyph)}</span>`,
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
  let fittedSize, fittedFrameHeight, fittedCardHeight, framedIsland, exploredCenter;
  let exploring = false;
  const wholeGuide = L.latLngBounds(extents.Upolu).extend(L.latLngBounds(extents.Savaiʻi));
  const projectedSize = map.project(wholeGuide.getSouthEast(),0)
    .subtract(map.project(wholeGuide.getNorthWest(),0));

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
    const top = 36;
    const bottom = frame.querySelector(".island-controls").offsetHeight + 24;
    const available = Math.max(fittedFrameHeight-top-bottom, fittedFrameHeight*.42);
    const sideSpace = fittedFrameHeight < 265 ? 72 : 48;
    const scale = Math.min((fittedSize.x-sideSpace)/projectedSize.x, available/projectedSize.y);
    const snap = map.options.zoomSnap;
    map.options.minZoom = Math.min(10,Math.floor(Math.log2(Math.max(1,scale))/snap)*snap);
    updateLimits();
  }
  function visibleCenter() {
    return map.containerPointToLatLng(visibleSize().divideBy(2));
  }
  function recordView() {
    if (measuring || (!exploring && !clusters.isExpanded()) || !fittedSize || frame.parentElement.hidden) return;
    // ResizeObserver keeps the fitted viewport up to date. Reading the DOM
    // here would force layout while Leaflet is still positioning the pins.
    exploredCenter = map.containerPointToLatLng([fittedSize.x/2,fittedFrameHeight/2]);
    const longitude = exploredCenter.lng;
    // Keep the toggle steady while the centre hovers over the strait.
    const island = longitude < -172.16 ? "Savaiʻi" : longitude > -172.12 ? "Upolu" : framedIsland;
    if (island && island !== framedIsland) {
      framedIsland = island;
      onVisibleIsland(island);
    }
  }
  function beginExploring(event) {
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
  let zooming = false, afterZoom, afterCrossing, locatingFlight;
  map.on("zoomstart", () => { zooming = true; });
  map.on("zoomend", () => {
    zooming = false;
    updateLimits();
    const resume = afterZoom;
    afterZoom = undefined;
    // Leaflet fires moveend immediately after zoomend. Wait for that last
    // event so the previous trip cannot mark the new camera motion idle.
    if (resume) map.once("moveend",resume);
  });
  function cancelArrival() {
    if (afterCrossing) map.off("moveend", afterCrossing);
    afterCrossing = undefined;
    cancelLocation();
    requestPopup("");
  }
  function cancelLocation() {
    if (pendingPopup === "waypoint") requestPopup("");
    if (afterZoom === locate) afterZoom = undefined;
    if (locatingFlight) {
      const cancel = locatingFlight;
      locatingFlight = undefined;
      cancel();
    }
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
    // invalidateSize emits moveend with the new canvas but the old camera.
    // Applying the previous bounds at that moment starts an asynchronous
    // correction that can drag the newly fitted island back under the card.
    measuring = true;
    try {
      map.invalidateSize({ pan: false });
    } finally {
      measuring = false;
    }
    fittedSize = map.getSize();
    fittedFrameHeight = frame.clientHeight;
    fittedCardHeight = card.offsetHeight;
    updateScale();
    const overlap = fittedSize.y - fittedFrameHeight;
    return overlap;
  }
  function fit(island, switching = false) {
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
  // Revealing a hidden tab invalidates style for the whole map. Reuse the
  // last measured viewport for the immediate Saved/search flight unless the
  // window changed. ResizeObserver still checks the rendered size on return.
  let resized = false;
  const markResized = () => { resized = true; };
  window.addEventListener("resize", markResized);
  map.once("unload", () => window.removeEventListener("resize", markResized));
  function resume(island) {
    if (resized || !fittedSize) fitOnResize(island);
  }
  function fitOnResize(island) {
    const { clientWidth, clientHeight } = map.getContainer();
    if (!clientWidth || !clientHeight) return;
    resized = false;
    if (clientWidth === fittedSize?.x && clientHeight === fittedSize?.y) {
      if (fittedFrameHeight === frame.clientHeight) return;
      fittedFrameHeight = frame.clientHeight;
      updateScale();
      if (map.getZoom() < map.getMinZoom()) map.setZoom(map.getMinZoom(),{animate:false});
      recordView();
      return;
    }
    if (exploredCenter || clusters.isExpanded()) {
      const center = exploredCenter || visibleCenter();
      measureFrame();
      const zoom = Math.max(map.getZoom(),map.getMinZoom());
      map.setView(cameraCenter(center, zoom), zoom, { animate: false, reset: true });
      // Preserve the geographic anchor across repeated odd-pixel rotations.
      exploredCenter = center;
      // Width and available reading space changed. Re-check the close
      // button against the new viewport, not the old portrait dimensions.
      servicePopup?.update();
      return;
    }
    fit(island);
  }
  // The label is always centred above the pin. CSS can anchor it without
  // Leaflet measuring offsetWidth/Height on every zoom and position update.
  const PlaceLabel = L.Tooltip.extend({
    _setPosition(pos) {
      L.DomUtil.setPosition(this._container,pos.add(this.options.offset).add(this._getAnchor()));
    },
  });
  let lastSelection, lastGlyph = "";
  function select(p, focusing = false) {
    const opening = p && !lastSelection;
    const iconChanged = lastGlyph !== guideServiceIcon;
    const changed = iconChanged ? places
      : lastSelection === p ? [] : [lastSelection, p].filter(Boolean);
    lastSelection = p;
    lastGlyph = guideServiceIcon;
    for (const place of changed) {
      const m = markers.get(place.id);
      m.unbindTooltip();
      if (iconChanged) {
        m.setIcon(pinIcon(guideServiceIcon || place.type, place === p ? "chosen" : ""));
      } else {
        // A selection changes the gold rim, not the artwork. Keep the
        // existing image and keyboard focus, including on clustered pins.
        m.options.icon.options.className = place === p ? "placepin chosen" : "placepin";
        m.getElement()?.classList.toggle("chosen", place === p);
      }
      m.setZIndexOffset(place === p ? (focusing ? 1000 : 100) : 0);
      if (place === p)
        m.bindTooltip(new PlaceLabel({
          permanent: true,
          direction: "top",
          offset: [0, -12],
          className: "leaflet-tooltip-top map-label",
        },m).setContent(place.id === "apia" ? "Apia" : place.name)).openTooltip();
    }
    clusters.select(p && markers.get(p.id), focusing);
    if (opening && !focusing && !zooming && !locatingFlight && map.getZoom() > map.getMinZoom()+.001) {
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
  function focusMarker(marker, fitted, popup) {
    beginExploring();
    if (popup) requestPopup(popup);
    if (zooming) {
      afterZoom = () => focusMarker(marker, false, popup);
      return;
    }
    map._stop();
    map.closePopup();
    const zoom = map.getMaxZoom();
    clusters.reveal(marker, zoom);
    if (marker.options.zIndexOffset !== 1000) marker.setZIndexOffset(1000);
    if (popup) {
      afterCrossing = () => {
        cancelArrival();
        if (map.hasLayer(marker) && !frame.parentElement.hidden) marker.openPopup();
      };
      map.on("moveend", afterCrossing);
    }
    // A newly opened card occupies one fixed grid track. Its height was
    // measured with the viewport, before revealing a hidden map invalidated
    // layout. Don't force a full layout just to centre the first flight.
    const height = fitted ? fittedFrameHeight : fittedSize?.y - fittedCardHeight;
    map.setView(cameraCenter(marker.getLatLng(), zoom, height || undefined), zoom, {
      animate: !matchMedia("(prefers-reduced-motion: reduce)").matches,
      pan: { duration: 0.55 },
    });
  }
  function focusPlace(place, fitted = false, source = "saved") {
    if (source === "saved") record("map","saved-focus");
    focusMarker(markers.get(place.id), fitted, false);
  }
  function focusService(id) {
    const marker = services.get(id);
    if (marker) focusMarker(marker, false, id);
  }
  function filter(matches, points = [], serviceGlyph = "") {
    guideServiceIcon = serviceGlyph;
    services.clear();
    const filtered = places.filter(matches).map(place => markers.get(place.id));
    for (const [id, category, name, lat, lon, stay] of points) {
      const popup = pin => {
        pin.getPopup().options.autoPanPaddingBottomRight = [8, map.getSize().y - frame.clientHeight + 58];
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
      }).bindPopup(popup, { className: "service-popup", pane: "servicePopup", serviceId: id });
      services.set(id, marker);
      filtered.push(marker);
    }
    clusters.setMarkers(filtered);
  }
  return { fit, resume, fitOnResize, select, focusPlace, focusService, filter, locate, cancelLocation, setWaypoint, popupId, dismissPopup, prepareTerrain, releaseTerrain };
}
