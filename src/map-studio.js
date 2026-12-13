import {icon} from "./icons.js";
import {readPreference, writePreference} from "./preferences.js";
import {STUDIO_LANDS} from "./studio-lands.js";
import {STUDIO_MARKERS} from "./studio-marker-catalog.js";
import {STUDIO_OCEANS} from "./studio-ocean-catalog.js";
import {studioMarker} from "./studio-markers.js";
import {setupWaveEditor} from "./wave-editor.js";
import "./map-studio.css";
import "./island-switch.css";

const layers = [
  {key:"ocean", title:"Ocean", items:STUDIO_OCEANS, defaultId:"sea-reef"},
  {key:"land", title:"Map", items:STUDIO_LANDS, defaultId:"land-canopy"},
  {key:"pins", title:"Icons", items:STUDIO_MARKERS, defaultId:"pin-sign-split"},
];
// Looks are curated combinations. The independent layer galleries can
// include extra finishes without changing a traveller's saved mix.
const looks = [
  ["First light", "sunwake", "canopy", "ivory"],
  ["Coral garden", "pearl", "grove", "blossom"],
  ["Night dive", "bloom", "neon", "signal"],
  ["Pacific print", "woodblock", "porcelain", "pennant"],
  ["Postal atlas", "chart", "etching", "stamp"],
  ["Holiday club", "guava", "paper", "sticker"],
  ["Sea glass", "glass", "prism", "prism"],
  ["Navigator", "drift", "cloth", "mariner"],
  ["Island quest", "cloud", "voxel", "arcade"],
  ["Lava coast", "stars", "ember", "transit"],
  ["Pacific canopy", "pacific", "rainforest", "habitat"],
  ["Shell beach", "lagoon", "reef", "nacre"],
  ["Reef trail", "reef", "savanna", "teak"],
  ["Windward", "trades", "ridges", "glass"],
  ["Volcanic coast", "azure", "canopyview", "lava"],
  ["Morning mist", "mist", "mist", "frond"],
  ["Passing rain", "emerald", "shadow", "brass"],
  ["Golden shore", "copper", "sunrise", "snapshot"],
  ["Dusk peaks", "twilight", "summits", "clay"],
  ["Night sail", "midnight", "twilight", "rope"],
].map(([name,ocean,land,pins]) => ({
  name, ocean:STUDIO_OCEANS.find(o => o.id === "sea-" + ocean),
  land:STUDIO_LANDS.find(l => l.id === "land-" + land),
  pins:STUDIO_MARKERS.find(p => p.id === "pin-" + pins),
}));
const categories = [{key:"looks",title:"Looks",items:looks}, ...layers];
const collectionSize = 10;
const sharedCollections = looks.length / collectionSize;
const preference = key => "malaga-studio-" + key;
const number = i => String(i+1).padStart(2,"0");

// A few passing silhouettes on the open sea. The wings flex around the
// breast, leaving the tail and body steady during the longer glide.
const gull = `<svg width="18" height="23" viewBox="0 0 18 23" fill="currentColor" aria-hidden="true">
  <path d="M2 11.5 5 10.3Q7.4 9.2 10 10.6L16.5 10 14 11.5 16.5 13 10 12.4Q7.4 13.8 5 12.7Z"/>
  <path class="wing" d="M9 11.5Q4 8 6 5L12 0 8 5Q7 7 11 11.5Z"/>
  <path class="wing" d="M9 11.5Q4 15 6 18L12 23 8 18Q7 16 11 11.5Z"/>
</svg>`;

function sample({ocean,land,pins}, key) {
  const face = type => `<span class="placepin"><span class="pin-face">${studioMarker(type,pins.id)}</span></span>`;
  const detail = key === "pins" ? face("Beach") + face("Freshwater pool") : key === "looks" ? face("Beach") : "";
  return `<span class="studio-sample${ocean.waves ? " wave-preview" : ""}" aria-hidden="true" style="background-color:${ocean.color};background-image:url('${ocean.thumb}')">
    ${key !== "ocean" || ocean.waves ? `<img src="${land.thumb}" alt="" decoding="async">` : ""}
    ${detail ? `<span class="marker-preview" data-pins="${pins.id}">${detail}</span>` : ""}
  </span>`;
}

function setupSwitch(announce) {
  const buttons = document.querySelectorAll(".timber-step");
  const switcher = document.getElementById("islands");
  const timber = STUDIO_MARKERS.slice(30,40);
  const key = "malaga-studio-switch";
  let pins, finish;
  function paint() {
    if (finish) switcher.dataset.timber = finish.id.slice("pin-sign-".length);
    else delete switcher.dataset.timber;
  }
  for (const [i,button] of buttons.entries()) {
    button.innerHTML = icon(i ? "chevronRight" : "chevronLeft",18);
    button.onclick = () => {
      const from = finish ? timber.indexOf(finish) : i ? -1 : 0;
      const index = (from+(i ? 1 : -1)+timber.length)%timber.length;
      finish = timber[index];
      writePreference(key,pins.id+"|"+finish.id);
      paint();
      announce(number(index)+" / 10 · "+finish.name);
    };
  }
  return (enabled,markers) => {
    for (const button of buttons) button.hidden = !enabled;
    if (markers !== pins) {
      pins = markers;
      const saved = readPreference(key);
      finish = timber.find(item => saved === pins.id+"|"+item.id) ?? timber.find(item => item === pins);
    }
    paint();
  };
}

export function setupStudio(settings, onChange) {
  const toolbar = document.querySelector(".studio-toolbar");
  const feedback = document.querySelector(".studio-feedback");
  const launcher = document.querySelector(".studio-looks");
  const sky = document.createElement("div");
  sky.className = "studio-sky";
  sky.setAttribute("aria-hidden","true");
  sky.innerHTML = `<div>${gull.repeat(3)}</div>`;
  toolbar.before(sky);
  const summary = settings.querySelector(".studio-summary");
  const dialog = document.getElementById("studio-template").content.firstElementChild;
  const tabs = dialog.querySelector(".studio-tabs");
  const collections = dialog.querySelector(".studio-collections");
  const grid = dialog.querySelector(".studio-grid");
  const chosen = {};
  const renderSwitch = setupSwitch(announce);
  let renderWaves;
  let category, hideName, sharedCollection;
  const extraCollection = {};
  for (const {key,items,defaultId} of layers) {
    const saved = readPreference(preference(key));
    chosen[key] = items.find(item => item.id === saved) ?? items.find(item => item.id === defaultId);
  }

  function announce(name, duration = 1600) {
    clearTimeout(hideName);
    feedback.textContent = name;
    feedback.classList.add("is-shown");
    hideName = setTimeout(() => feedback.classList.remove("is-shown"),duration);
  }
  // Leave the saved mix alone if a pack was interrupted. Leaflet supplies
  // a core fallback for each missing file. Keep the tour in sync with it.
  document.getElementById("app").addEventListener("error", ({target}) => {
    if (!(target instanceof HTMLImageElement)) return;
    if (target.matches(".tour-map-camera img") && target.getAttribute("src") === chosen.land.url &&
        chosen.land !== STUDIO_LANDS[0]) target.src = STUDIO_LANDS[0].url;
    if (target.matches(".studio-surface img, #map .leaflet-image-layer") &&
        [chosen.land.url,chosen.ocean.url].includes(target.getAttribute("src"))) {
      announce("Style unavailable",3000);
    }
  },true);

  function select(key, item) {
    for (const layer of layers) {
      const next = key === "looks" ? item[layer.key] : layer.key === key ? item : null;
      if (!next || chosen[layer.key] === next) continue;
      chosen[layer.key] = next;
      writePreference(preference(layer.key),next.id);
    }
    onChange();
    announce(item.name);
  }

  function showCollection(index) {
    const {key,items} = category;
    // Animated water and sign collections are specific to their layers.
    if (index < sharedCollections) sharedCollection = index;
    extraCollection[key] = index >= sharedCollections ? index : null;
    for (const [i,button] of [...collections.children].entries()) {
      button.hidden = i * collectionSize >= items.length;
      if (i === sharedCollections) {
        button.querySelector("span").textContent = key === "ocean" ? "Animated" : "Signs";
      }
      button.setAttribute("aria-pressed",i === index);
    }
    grid.dataset.layer = key;
    // Build only the visible collection, keeping the other thumbnails and
    // marker illustrations out of memory while comparing finishes.
    const start = index * collectionSize;
    grid.innerHTML = items.slice(start, start + collectionSize).map((entry,offset) => {
      const i = start + offset;
      const combination = key === "looks" ? entry : {...chosen,[key]:entry};
      const current = layers.every(layer => chosen[layer.key] === combination[layer.key]);
      return `<button type="button" data-index="${i}" aria-pressed="${current}" translate="no">
        ${sample(combination,key)}
        <span class="studio-caption"><small>${number(i)}</small>${entry.name}</span>
        ${current ? `<span class="studio-check">${icon("check",15)}</span>` : ""}
      </button>`;
    }).join("");
    grid.scrollTop = 0;
    const active = grid.querySelector('[aria-pressed="true"]');
    // Translated tab labels can add a line above the grid. Wait until
    // they have settled before revealing the saved choice on short screens.
    if (active) requestAnimationFrame(() => {
      if (dialog.open && active.isConnected) active.scrollIntoView({block:"nearest"});
    });
  }

  function show(categoryIndex, trigger) {
    category = categories[categoryIndex];
    for (const [i,tab] of [...tabs.children].entries()) tab.setAttribute("aria-pressed",i === categoryIndex);
    if (!dialog.open) {
      // Open the gallery at the current style. Once open, keep the same
      // collection across tabs even when the traveller has mixed styles.
      for (const {key,items} of layers) {
        const index = Math.floor(items.indexOf(chosen[key]) / collectionSize);
        extraCollection[key] = index >= sharedCollections ? index : null;
      }
      const useMix = category.key === "looks" || extraCollection[category.key] != null;
      sharedCollection = (useMix ? layers : [category]).some(({key,items}) => {
        const index = items.indexOf(chosen[key]);
        return index >= collectionSize && index < looks.length;
      }) ? 1 : 0;
      document.body.append(dialog);
      // WebKit does not focus a button on tap. Give the native dialog a
      // return target for both the toolbar and the nested Settings view.
      trigger.focus({preventScroll:true});
      dialog.showModal();
    }
    showCollection(extraCollection[category.key] ?? sharedCollection);
    tabs.children[categoryIndex].focus({preventScroll:true});
  }

  tabs.innerHTML = categories.map(({title}) => `<button type="button">${title}</button>`).join("");
  for (const [i,button] of [...tabs.children].entries()) button.onclick = () => show(i);
  for (const [i,button] of [...collections.children].entries()) button.onclick = () => showCollection(i);
  const close = dialog.querySelector(".round");
  close.innerHTML = icon("close",18);
  close.onclick = () => dialog.close();
  dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  grid.onclick = event => {
    const button = event.target.closest("button");
    if (!button) return;
    select(category.key, category.items[Number(button.dataset.index)]);
    dialog.close();
  };
  dialog.onclose = () => {
    if (dialog.open) return;
    dialog.remove();
    grid.replaceChildren();
  };
  summary.onclick = launcher.onclick = event => show(0,event.currentTarget);
  launcher.innerHTML = icon("layers",19) + "<span>Looks</span>";
  summary.insertAdjacentHTML("beforeend",icon("chevronRight",18));

  for (const [i,{key,title,items}] of layers.entries()) {
    const row = document.createElement("div");
    row.className = "studio-pager";
    row.dataset.layer = key;
    row.setAttribute("role","group");
    row.setAttribute("aria-label",title);
    const label = key === "pins" ? "icon" : title.toLowerCase();
    row.innerHTML = `<button type="button" aria-label="Previous ${label} style">${icon("chevronLeft",18)}</button>
      <button class="studio-current" type="button" aria-haspopup="dialog"><strong>${title}</strong><span translate="no"></span></button>
      <button type="button" aria-label="Next ${label} style">${icon("chevronRight",18)}</button>`;
    const shift = step => select(key, items[(items.indexOf(chosen[key])+step+items.length) % items.length]);
    row.firstElementChild.onclick = () => shift(-1);
    row.lastElementChild.onclick = () => shift(1);
    row.querySelector(".studio-current").onclick = event => show(i+1,event.currentTarget);
    toolbar.append(row);
  }

  function render(enabled) {
    renderSwitch(enabled,chosen.pins);
    const look = enabled && chosen.ocean.waves;
    if (look && !renderWaves) renderWaves = setupWaveEditor();
    renderWaves?.(look);
    toolbar.hidden = launcher.hidden = summary.hidden = !enabled;
    if (!enabled) {
      feedback.classList.remove("is-shown");
      return;
    }
    for (const [i,{key,items}] of layers.entries()) {
      const button = toolbar.children[i].querySelector(".studio-current");
      button.title = chosen[key].name;
      button.querySelector("span").textContent = number(items.indexOf(chosen[key])) + " / " + items.length;
    }
    summary.querySelector("small").textContent = layers.map(({key}) => chosen[key].name).join(" · ");
    summary.querySelector(".studio-sample").outerHTML = sample(chosen,"land");
  }
  return {chosen,render};
}
