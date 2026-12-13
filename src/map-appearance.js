import { readPreference, writePreference } from "./preferences.js";
import { icon } from "./icons.js";
import {mapContext,record} from "./diagnostics.js";
import { DEFAULT_OCEAN, GOLDEN_OCEAN, OCEANS, oceanUrl } from "./ocean-catalog.js";
import { setupMapIcons } from "./map-action-icons.js";
import { setupStudio } from "./map-studio.js";

export function setupMapAppearance(settings, onChange) {
  const app = document.getElementById("app");
  const choices = [...settings.querySelectorAll('[name="map-appearance"]')];
  const select = settings.querySelector("#ocean-choice");
  const picker = document.getElementById("ocean-picker");
  const atlas = document.getElementById("atlas");
  const tools = document.getElementById("toggle-map-tools");
  function setPreview(preview) {
    mapContext({preview});
    atlas.toggleAttribute("data-preview",preview);
    tools.innerHTML = icon(preview ? "eyeOff" : "eye",22);
    tools.title = preview ? "Show map design controls" : "Hide map design controls";
    tools.setAttribute("aria-label",tools.title);
  }
  setPreview(false);
  tools.onclick = () => {
    setPreview(!atlas.hasAttribute("data-preview"));
    record("map","preview");
  };
  const tour = document.querySelector(".tour-map-camera img");
  const preference = "malaga-map-appearance";
  const collectionKey = "malaga-map-collection";
  const modes = settings.querySelectorAll("[data-collection]");
  let studioEnabled = readPreference(collectionKey) !== "original";
  const studio = setupStudio(settings, render);
  const renderActions = setupMapIcons(document.getElementById("map-icon-picker"));
  const stored = readPreference(preference);
  const initial = choices.find(choice => choice.value === stored);
  if (initial) initial.checked = true;

  const waters = new Map();
  for (const style of ["watercolour", "golden-hour"]) {
    const id = readPreference("malaga-ocean-" + style);
    waters.set(style, OCEANS.find(water => water.id === id)?.id
      ?? (style === "golden-hour" ? GOLDEN_OCEAN : DEFAULT_OCEAN));
  }
  for (const water of OCEANS) select.append(new Option(water.name, water.id));

  function appearance() {
    if (studioEnabled) {
      const {ocean,land,pins} = studio.chosen;
      return {style:"studio", artwork:land.url, ocean:ocean.id, pins:pins.id};
    }
    const choice = choices.find(input => input.checked);
    return {
      style: choice.value,
      artwork: choice.closest("label").querySelector("img").src,
      ocean: waters.get(choice.value),
      pins: null,
    };
  }
  function render() {
    const next = appearance();
    mapContext({style:next.style,...(studioEnabled?{}:{mix:undefined,sky:undefined,mood:undefined,live:undefined})});
    const {pins,land} = studio.chosen;
    for (const mode of modes) mode.setAttribute("aria-pressed",
      (mode.dataset.collection === "studio") === studioEnabled);
    settings.querySelector(".map-appearance").hidden = studioEnabled;
    app.dataset.mapStyle = next.style;
    app.dataset.ocean = next.ocean ?? "";
    app.toggleAttribute("data-natural-ocean", studioEnabled && studio.chosen.ocean.natural);
    app.toggleAttribute("data-wave-ocean", studioEnabled && !!studio.chosen.ocean.waves);
    app.dataset.land = studioEnabled ? land.id : "";
    app.dataset.pins = next.pins || "";
    app.style.setProperty("--pin-ink", pins.ink);
    app.style.setProperty("--pin-paper", pins.paper);
    studio.render(studioEnabled);
    renderActions(next.pins);
    if (tour.getAttribute("src") !== next.artwork) tour.src = next.artwork;
    picker.hidden = studioEnabled || !next.ocean;
    select.closest("label").hidden = studioEnabled || !next.ocean;
    for (const input of choices) {
      const water = waters.get(input.value);
      if (water) input.closest("label").style.setProperty("--swatch-sea", `url("${oceanUrl(water)}")`);
    }
    if (next.ocean) {
      const index = OCEANS.findIndex(water => water.id === next.ocean);
      const water = studioEnabled ? studio.chosen.ocean : OCEANS[index];
      app.style.setProperty("--ocean-texture", `url("${water.url ?? oceanUrl(water.id)}")`);
      app.style.setProperty("--ocean-colour", water.color);
      app.style.setProperty("--island-ink", water.ink);
      app.style.setProperty("--island-halo", water.ink === "#fff8e9" ? "#052d40" : "#bcf5e6");
      if (!studioEnabled) {
        select.value = water.id;
        picker.querySelector(".ocean-count").textContent = `${index + 1} / ${OCEANS.length}`;
        picker.querySelector(".ocean-name").textContent = water.name;
      }
    }
    onChange(next);
  }
  for (const mode of modes) {
    mode.onclick = () => {
      studioEnabled = mode.dataset.collection === "studio";
      writePreference(collectionKey,mode.dataset.collection);
      render();
    };
  }
  function setWater(id) {
    const { style } = appearance();
    waters.set(style, id);
    writePreference("malaga-ocean-" + style, id);
    render();
  }
  for (const input of choices) {
    input.addEventListener("change", () => {
      writePreference(preference, input.value);
      render();
    });
  }
  select.addEventListener("change", () => setWater(select.value));
  for (const button of picker.querySelectorAll("button")) {
    const step = Number(button.dataset.oceanStep);
    button.innerHTML = icon(step < 0 ? "prev" : "next", 16);
    button.addEventListener("click", () => {
      const index = (select.selectedIndex + step + OCEANS.length) % OCEANS.length;
      setWater(OCEANS[index].id);
    });
  }
  render();
  return appearance;
}
