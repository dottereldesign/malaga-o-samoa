import { icon } from "./icons.js";
import { studioMarker } from "./studio-markers.js";
import { readPreference, writePreference } from "./preferences.js";

// Each pair is drawn on the same 32-unit grid as the illustrated navigation.
const sets = [
  // Field atlas: folded enamel and a faceted bearing arrow.
  ["#234748", "#c5dfd3", "#f5f2e7",
    "M4 6h24l-9 12v7l-6 3V18Z", "M4 6l12 5 12-5M16 11l-3 7m6 0-3-7",
    "M5 15 27 5l-9 23-3-10Z", "M15 18 27 5l-9 23Z"],
  // Brass instrument: elliptical rim, turned barrel and survey sight.
  ["#594d32", "#cfb582", "#fff9e9",
    "M4 9q12-8 24 0l-10 11v5l-4 2v-7Z", "M4 9q12 7 24 0M14 21h4",
    "M16 4a12 12 0 1 1 0 24 12 12 0 1 1 0-24Z", "M16 7v3m9 6h-3m-6 9v-3m-9-6h3m3 3 2-6 5-3-2 6Z"],
  // Blueprint: open construction marks and a precise crosshair.
  ["#255575", "none", "#255575",
    "M5 6h22L18 17v8l-4 2V17Z", "M3 11V4h7m12 0h7v7M9 9h14",
    "M16 7a9 9 0 1 1 0 18 9 9 0 1 1 0-18Z", "M16 2v8m0 12v8M2 16h8m12 0h8m-15 0a1 1 0 1 0 2 0 1 1 0 1 0-2 0Z"],
  // Folded steel: bevels and a split pin.
  ["#354451", "#aebbc4", "#edf1f3",
    "m3 8 19-5 7 4-10 13v5l-5 3-2-10Z", "M3 8l18 1 8-2M21 9l-6 10-3-1m3 1-1 9",
    "M16 3a10 10 0 0 1 10 10c0 6-6 12-10 16C12 24 6 18 6 13A10 10 0 0 1 16 3Z", "M16 8a5 5 0 1 1 0 10 5 5 0 1 1 0-10Zm0 10v9"],
  // Ink cut: bold negative space and a silhouette navigation arrow.
  ["#25292a", "#25292a", "#fff",
    "M3 5h26l-10 13v6l-7 4V18Z", "M8 8h16M14 17l2 3",
    "m4 15 24-12-10 26-4-10Z", "m11 15 12-7-8 10"],
  // Tide chart: a curved funnel lip and a position beacon over waves.
  ["#205756", "#b0d4c8", "#f3fbf5",
    "M4 7q6-3 12 0t12 0l-9 12v5l-6 3v-8Z", "M7 10q4-2 9 0t9 0M12 15q4-1 8 0",
    "M9 11a7 7 0 1 1 14 0c0 5-7 12-7 12S9 16 9 11Z", "M14 11a2 2 0 1 1 4 0 2 2 0 1 1-4 0ZM3 24q3-2 6 0t6 0m4 0q3-2 6 0t4 0M7 28q3-2 6 0t6 0"],
  // Signal flag: navy bodies with a red enamel inset.
  ["#173865", "#eaf0f5", "#b51938",
    "M4 6h24v4l-9 9v6l-6 3v-9l-9-9Z", "M5 7h22v3H5Z",
    "M16 3 28 27l-12-6-12 6Z", "M16 6v13l-8 4Z", "#b51938"],
  // Survey mesh: a wire screen and a triangulated fix.
  ["#4e5749", "#e4e7d9", "#74866a",
    "M3 6h26L18 20v5l-4 2v-7Z", "M7 10h18m-15 4h12M10 7l7 11m4-11-7 11",
    "m16 3 13 23H3Z", "m16 4 1 13 11 8m-11-8L4 25m10-9a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z"],
  // Stacked contours: separated layers and a location fix on nesting rings.
  ["#413e36", "#d2c1a2", "#81725c",
    "M3 5h26l-4 5H7Zm6 8h14l-4 5h-6Zm5 8h4v5l-4 2Z", "M8 7h16",
    "M3 22c0-5 7-8 13-8s13 3 13 8-8 7-13 7-13-2-13-7Z", "M10 22q6 4 12 0M16 3a5 5 0 0 1 5 5c0 4-5 12-5 12S11 12 11 8a5 5 0 0 1 5-5Z"],
  // Technical pen: a side-profile funnel and a four-point compass rose.
  ["#333e43", "none", "#566e79",
    "M4 6h24v3l-9 10v6l-5 3v-9L4 9Z", "M4 9h24m-6 4-4 5m0 4v2",
    "m16 2 3 11 10 3-10 3-3 11-3-11-10-3 10-3Z", "m16 3 0 13 3-3Zm0 13-3 3 3 9Zm0 0 11 0-8 3Z"],
];

function draw(set, action) {
  const [ink, fill, accent, filter, filterDetail, locate, locateDetail, detailFill = "none"] = set;
  const isFilter = action === "filter";
  return `<svg class="guide-icon" viewBox="0 0 32 32" width="27" height="27" aria-hidden="true" focusable="false" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round" style="--detail-motion:${isFilter ? "translateY(1.5px)" : "scale(1.09)"}">
    <path d="${isFilter ? filter : locate}" fill="${fill}" stroke-width="1.65"/>
    <g class="guide-icon-detail"><path d="${isFilter ? filterDetail : locateDetail}" fill="${detailFill}" stroke="${fill === "none" || fill === ink ? accent : ink}" stroke-width="1.4"/></g></svg>`;
}

export function setupMapIcons(picker) {
  const key = "malaga-map-icon-style";
  let index = Number(readPreference(key));
  if (!Number.isInteger(index) || !sets[index]) index = 0;
  const controls = document.querySelectorAll("[data-map-icon]");
  for (const button of picker.querySelectorAll("button")) {
    button.innerHTML = icon(button.dataset.cycle === "-1" ? "prev" : "next", 16);
  }
  let family;
  function render() {
    for (const control of controls) {
      const action = control.dataset.mapIcon;
      control.innerHTML = family ? studioMarker("studio-" + action, family) : draw(sets[index], action);
    }
    picker.querySelector("output").textContent = (index + 1) + " / " + sets.length;
  }
  picker.addEventListener("click", event => {
    const button = event.target.closest("[data-cycle]");
    if (!button) return;
    index = (index + Number(button.dataset.cycle) + sets.length) % sets.length;
    render();
    writePreference(key, String(index));
  });
  return id => {
    if (family === id) return;
    family = id;
    picker.hidden = !!id;
    render();
  };
}
