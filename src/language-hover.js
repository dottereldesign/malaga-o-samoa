import {readPreference, writePreference} from "./preferences.js";
import "./language-hover.css";

const treatments = ["Tint", "Side rail", "Inset frame", "Underline", "Flag halo", "Marker", "Sweep", "Bookends", "Dotted rule", "Reverse"];
const palettes = ["Lagoon", "Basalt", "Pacific", "Hibiscus", "Ochre"];

export function setupLanguageHover(section, popup) {
  const preview = section.querySelector(".language-hover-preview");
  const select = preview.querySelector("select");
  const key = "malaga-language-row-hover";
  let count = 0;
  for (const treatment of treatments) {
    const group = document.createElement("optgroup");
    group.label = treatment;
    for (const palette of palettes) {
      const option = new Option(`${++count}/50 · ${treatment} · ${palette}`, treatment + "/" + palette);
      group.append(option);
    }
    select.append(group);
  }
  const saved = readPreference(key);
  if ([...select.options].some(option => option.value === saved)) select.value = saved;
  function apply() {
    const [treatment, palette] = select.value.split("/");
    popup.dataset.treatment = treatment.replace(" ", "-").toLowerCase();
    popup.dataset.palette = palette.toLowerCase();
  }
  apply();
  select.onchange = () => { apply(); writePreference(key, select.value); };
  const mouse = matchMedia("(any-hover: hover) and (any-pointer: fine)");
  const update = () => { preview.hidden = !mouse.matches; };
  update();
  mouse.addEventListener("change", update);
  // A touchscreen and a mouse can share a device. Only the mouse paints a row.
  popup.addEventListener("pointerover", event => {
    const row = event.target.closest("button");
    if (event.pointerType === "mouse" && row) row.classList.add("mouse-over");
  });
  popup.addEventListener("pointerout", event => {
    const row = event.target.closest("button");
    if (row && !row.contains(event.relatedTarget)) row.classList.remove("mouse-over");
  });
  const clear = () => popup.querySelector(".mouse-over")?.classList.remove("mouse-over");
  popup.addEventListener("beforetoggle", clear);
  popup.addEventListener("pointerdown", event => { if (event.pointerType !== "mouse") clear(); });
}
