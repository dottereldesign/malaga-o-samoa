import {icon} from "./icons.js";
import {mapContext,record} from "./diagnostics.js";
import {studioMarker} from "./studio-markers.js";
import {setupWaveEditor} from "./wave-editor.js";
import {setupLandEditor} from "./land-editor.js";
import {ocean} from "./studio-ocean-catalog.js";
import "./map-studio.css";

export function setupMapAppearance() {
  const app = document.getElementById("app");
  const atlas = document.getElementById("atlas");
  const tools = document.getElementById("toggle-map-tools");
  function setPreview(preview) {
    mapContext({preview});
    atlas.toggleAttribute("data-preview",preview);
    tools.innerHTML = icon(preview ? "eyeOff" : "eye",22);
    tools.title = preview ? "Show map design controls" : "Hide map design controls";
    tools.setAttribute("aria-label",tools.title);
  }
  const updateMode = () => setPreview(document.documentElement.hasAttribute("data-visitor"));
  updateMode();
  window.addEventListener("malaga:design-preview", updateMode);
  tools.onclick = () => {
    setPreview(!atlas.hasAttribute("data-preview"));
    record("map","preview");
  };
  // Stable mix IDs keep measurements comparable with earlier releases.
  mapContext({style:"studio",mix:[23,11,38]});
  Object.assign(app.dataset,{mapStyle:"studio",ocean:ocean.id,land:"land-rainforest",
    pins:"pin-sign-charcoal",naturalOcean:"",waveOcean:""});
  app.style.setProperty("--pin-ink","#fff7d9");
  app.style.setProperty("--pin-paper","#272329");
  app.style.setProperty("--ocean-texture",'url("'+ocean.url+'")');
  app.style.setProperty("--ocean-colour",ocean.color);
  app.style.setProperty("--island-ink","#fff8e9");
  app.style.setProperty("--island-halo","#052d40");
  for (const button of document.querySelectorAll("[data-map-icon]")) {
    button.innerHTML = studioMarker("studio-" + button.dataset.mapIcon);
  }
  setupWaveEditor(ocean.waves);
  setupLandEditor(atlas);
  return {artwork: document.querySelector(".tour-map-camera img").src};
}
