import { readPreference, writePreference } from "./preferences.js";
import { icon } from "./icons.js";
import { DEFAULT_OCEAN, GOLDEN_OCEAN, OCEANS, oceanUrl } from "./ocean-catalog.js";

export function setupMapAppearance(settings, onChange) {
  const app = document.getElementById("app");
  const choices = [...settings.querySelectorAll('[name="map-appearance"]')];
  const select = settings.querySelector("#ocean-choice");
  const picker = document.getElementById("ocean-picker");
  const tour = document.querySelector(".tour-map-camera img");
  const preference = "malaga-map-appearance";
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
    const choice = choices.find(input => input.checked);
    return {
      style: choice.value,
      artwork: choice.closest("label").querySelector("img").src,
      ocean: waters.get(choice.value),
    };
  }
  function render() {
    const next = appearance();
    app.dataset.mapStyle = next.style;
    if (tour.src !== next.artwork) tour.src = next.artwork;
    picker.hidden = !next.ocean;
    select.closest("label").hidden = !next.ocean;
    for (const input of choices) {
      const water = waters.get(input.value);
      if (water) input.closest("label").style.setProperty("--swatch-sea", `url("${oceanUrl(water)}")`);
    }
    if (next.ocean) {
      const index = OCEANS.findIndex(water => water.id === next.ocean);
      const water = OCEANS[index];
      app.style.setProperty("--ocean-texture", `url("${oceanUrl(water.id)}")`);
      app.style.setProperty("--ocean-colour", water.color);
      app.style.setProperty("--island-ink", water.ink);
      app.style.setProperty("--island-halo", water.ink === "#fff8e9" ? "#052d40" : "#bcf5e6");
      select.value = water.id;
      picker.querySelector(".ocean-count").textContent = `${index + 1} / ${OCEANS.length}`;
      picker.querySelector(".ocean-name").textContent = water.name;
    }
    onChange(next);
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
