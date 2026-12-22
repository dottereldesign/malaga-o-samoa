import {icon} from "./icons.js";

const storageKey = "malaga-land-colour-v1";
const controls = [
  ["hue", "Hue", -45, 75, "°"],
  ["saturation", "Saturation", 0, 200, "%"],
  ["brightness", "Brightness", 55, 150, "%"],
  ["contrast", "Contrast", 50, 150, "%"],
];
const presets = [
  ["Original", 0, 100, 100, 100],
  ["Fog & Fern", 34, 60, 92, 83],
  ["Cloud forest", 53, 39, 103, 68],
  ["Emerald ridges", 20, 117, 92, 112],
  ["Sunlit canopy", -4, 116, 106, 109],
];

export function setupLandEditor(atlas) {
  const explore = atlas.parentElement;
  const open = document.createElement("button");
  open.className = "land-open";
  open.innerHTML = icon("palm",20) + "<span>Land</span>";
  open.setAttribute("aria-controls","land-editor");
  open.setAttribute("aria-expanded","false");
  atlas.append(open);

  const editor = document.createElement("section");
  editor.id = "land-editor";
  editor.hidden = true;
  editor.setAttribute("aria-labelledby","land-title");
  editor.innerHTML = `<div class="wave-heading">
      <h2 id="land-title">${icon("palm",21)}Greenery</h2>
      <button class="land-reset">Reset</button><button class="land-done">Done</button>
    </div>
    <div class="land-looks">
      <select aria-label="Greenery preset">
        ${presets.map(([name],i)=>`<option value="${i}">${name}</option>`).join("")}
        <option value="-1" disabled>Custom</option>
      </select>
      <button>Show original</button>
    </div>
    ${controls.map(([key,label,min,max])=>`<div class="wave-row">
      <label for="land-${key}">${label}</label>
      <input id="land-${key}" type="range" min="${min}" max="${max}">
      <span aria-hidden="true" translate="no"></span>
    </div>`).join("")}`;
  explore.append(editor);
  const inputs = [...editor.querySelectorAll("input")];
  const preset = editor.querySelector("select");
  const compare = editor.querySelector(".land-looks button");
  const reset = editor.querySelector(".land-reset");
  let comparing = false;

  const values = () => inputs.map(input => input.valueAsNumber);
  function render() {
    const settings = values();
    const index = presets.findIndex(row => settings.every((v,i)=>row[i+1] === v));
    preset.value = String(index);
    compare.disabled = reset.disabled = index === 0;
    compare.textContent = comparing ? "Show edits" : "Show original";
    open.toggleAttribute("data-custom", index !== 0);
    inputs.forEach((input,i) => {
      const [,,min,max,unit] = controls[i];
      input.style.setProperty("--filled", (settings[i]-min)*100/(max-min)+"%");
      input.nextElementSibling.textContent = settings[i]+unit;
      input.setAttribute("aria-valuetext",settings[i]+unit);
    });
    const [hue,saturation,brightness,contrast] = settings;
    if (comparing || index === 0) atlas.style.removeProperty("--land-filter");
    else atlas.style.setProperty("--land-filter",
      `hue-rotate(${hue}deg) saturate(${saturation}%) brightness(${brightness}%) contrast(${contrast}%)`);
  }
  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(values())); } catch { /* Session only. */ }
  }
  function apply(settings) {
    inputs.forEach((input,i) => input.value = settings[i]);
    comparing = false;
    render();
  }
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Use the original. */ }
  apply(Array.isArray(saved) && controls.every(([,,min,max],i) =>
    Number.isInteger(saved[i]) && saved[i]>=min && saved[i]<=max) ? saved : presets[0].slice(1));
  for (const input of inputs) {
    input.oninput = () => { comparing = false; render(); };
    input.onchange = save;
  }
  preset.onchange = () => { apply(presets[preset.value].slice(1)); save(); };
  reset.onclick = () => { apply(presets[0].slice(1)); save(); preset.focus({preventScroll:true}); };
  compare.onclick = () => { comparing = !comparing; render(); };

  function close(restoreFocus=false) {
    if (editor.hidden) return;
    comparing = false;
    render();
    editor.hidden = true;
    explore.removeAttribute("data-tuning");
    open.setAttribute("aria-expanded","false");
    if (restoreFocus) open.focus({preventScroll:true});
  }
  open.onclick = () => {
    editor.hidden = false;
    explore.setAttribute("data-tuning","land");
    open.setAttribute("aria-expanded","true");
    editor.scrollTop = 0;
    preset.focus({preventScroll:true});
  };
  editor.querySelector(".land-done").onclick = () => close(true);
  explore.addEventListener("keydown",event=>{
    if (editor.hidden || event.key!=="Escape") return;
    event.stopPropagation();
    close(true);
  },true);
  document.addEventListener("click",event=>{
    if (!editor.hidden && event.target.closest("#map .leaflet-interactive, #nav button, header button, #activity-filter")) close();
  },true);
}
