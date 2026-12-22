import {DomUtil} from "leaflet";

// Reserve touch space only where a control actually sits. In particular a
// full strip of side padding would shrink the islands on short screens.
function overlaps(box, x, y, w, h) {
  return x + w > box.left && x - w < box.right &&
    y + h > box.top && y - h < box.bottom;
}

function placeSign(pin, dx, dy) {
  const offset = dx || dy;
  const {style, classList} = pin;
  if (!offset && !style.translate) return;
  style.translate = offset ? dx + "px " + dy + "px" : "";
  classList.toggle("pin-offset", Boolean(offset));
  if (offset) {
    style.setProperty("--leader-length", Math.hypot(dx, dy) + "px");
    style.setProperty("--leader-angle", Math.atan2(-dy, -dx) + "rad");
  } else {
    style.removeProperty("--leader-length");
    style.removeProperty("--leader-angle");
  }
}

// Keep a sign at its real geographic location when possible. If covered,
// move it the shortest distance to a clear spot, leaving nearby pins alone.
function freeOffset({x, y}, boxes, occupied, width, height) {
  let fallback = [0, 0], best = 30 ** 2;
  for (let radius = 4; radius <= 120; radius += 4) {
    const samples = Math.max(16, radius);
    for (let n = 0; n < samples; n++) {
      const angle = n * 2 * Math.PI / samples;
      const dx = Math.round(radius * Math.cos(angle));
      const dy = Math.round(radius * Math.sin(angle));
      const left = x + dx, top = y + dy;
      if (left < 20 || left > width - 20 || top < 20 || top > height - 20) continue;
      if (boxes.some(b => overlaps(b, left, top, 21, 21))) continue;
      let clearance = Infinity;
      for (const p of occupied) {
        clearance = Math.min(clearance, (left - p.x) ** 2 + (top - p.y) ** 2);
        if (clearance <= best) break;
      }
      if (clearance >= 39 ** 2) return [dx, dy];
      // Extremely dense landscape views can run out of full-width slots.
      // Prefer the widest remaining gap to a button covering the target.
      if (clearance > best) {
        best = clearance;
        fallback = [dx, dy];
      }
    }
  }
  return fallback;
}

export function setupSignLayout(map, frame, focusedElement) {
  const controls = [...frame.querySelectorAll(".map-actions,.island-controls,.map-forecast,.weather-open,.wave-open,.land-open")];
  const markerPane = map.getPane("markerPane");
  let width, height, boxes, forecast, actions, job;
  function measure() {
    width = frame.clientWidth;
    height = frame.clientHeight;
    if (!width || !height) return;
    boxes = [];
    forecast = actions = null;
    for (const control of controls) {
      const w = control.offsetWidth, h = control.offsetHeight;
      if (!w || !h || getComputedStyle(control).visibility === "hidden") continue;
      // Use final positions even while the buttons are sliding with the card.
      const left = control.classList.contains("island-controls") ? (width - w) / 2 : control.offsetLeft;
      const top = control.offsetTop;
      const box = {left, top, right: left + w, bottom: top + h};
      if (control.classList.contains("map-forecast")) forecast = box;
      if (control.classList.contains("map-actions")) actions = box;
      boxes.push(box);
    }
    // ResizeObserver runs after layout but before paint. Position newly
    // unmasked signs in this paint, without waiting for another frame.
    cancelAnimationFrame(job);
    layout();
  }
  function layout() {
    job = null;
    if (!width || !height || frame.hasAttribute("data-map-busy")) return;
    const origin = DomUtil.getPosition(map.getPane("mapPane"));
    const focused = focusedElement();
    const focus = focused && DomUtil.getPosition(focused);
    const occupied = [], blocked = [], obstacles = [...boxes];
    let labelX = 0, labelY = 0;
    for (const el of markerPane.children) {
      // Leaflet already cached both translations. No reflow or per-frame
      // layout reads are needed during the camera flight.
      const point = DomUtil.getPosition(el);
      if (!point) continue;
      const x = origin.x + point.x, y = origin.y + point.y;
      const visible = x >= 0 && x < width && y >= 0 && y < height;
      if (el.classList.contains("island-name")) {
        let dx = 0;
        if (visible && forecast && overlaps(forecast, x, y - 13, 50, 20))
          dx = Math.min(54, Math.ceil(forecast.right + 50 - x));
        if (visible && actions && overlaps(actions, x, y - 13, 50, 20))
          dx = Math.max(-72, Math.floor(actions.left - 50 - x));
        el.style.translate = dx ? dx + "px" : "";
        if (visible) obstacles.push({left:x + dx - 42, right:x + dx + 42, top:y - 26, bottom:y});
      } else if (el.classList.contains("demo-waypoint")) {
        occupied.push({x, y});
      } else if (visible && (obstacles.some(b => overlaps(b, x, y, 21, 21)) ||
          (focus && el !== focused && focus.distanceTo(point) < 38))) {
        blocked.push({el, x, y});
      } else {
        occupied.push({x, y});
        placeSign(el, 0, 0);
      }
    }
    for (const pin of blocked) {
      const [dx, dy] = freeOffset(pin, obstacles, occupied, width, height);
      placeSign(pin.el, dx, dy);
      occupied.push({x: pin.x + dx, y: pin.y + dy});
      if (pin.el.classList.contains("chosen")) {
        labelX = dx;
        labelY = dy;
      }
    }
    const label = frame.querySelector(".map-label");
    if (label) {
      label.style.setProperty("--label-x", labelX + "px");
      label.style.setProperty("--label-y", labelY + "px");
    }
  }
  function schedule() {
    if (job == null) job = requestAnimationFrame(layout);
  }
  const resize = new ResizeObserver(measure);
  for (const el of [frame, ...controls]) resize.observe(el);
  const modes = new MutationObserver(measure);
  modes.observe(frame, {attributes: true, attributeFilter: ["data-preview"]});
  modes.observe(frame.parentElement, {attributes: true, attributeFilter: ["data-tuning"]});
  modes.observe(document.documentElement, {attributes: true, attributeFilter: ["data-visitor"]});
  const signs = new MutationObserver(schedule);
  signs.observe(markerPane, {childList: true});
  map.on("moveend tooltipopen", schedule);
  map.once("unload", () => {
    resize.disconnect();
    modes.disconnect();
    signs.disconnect();
    cancelAnimationFrame(job);
  });
}
