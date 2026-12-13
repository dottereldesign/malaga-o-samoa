import {icon} from "./icons.js";
import {mapContext,record} from "./diagnostics.js";
import {waveSettings, waveSliders} from "./wave-settings.js";
import "./wave-editor.css";

// Keep the map interactive. A modal dialog would suspend the ocean renderer.
export function setupWaveEditor() {
  const explore = document.getElementById("explore");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const open = document.createElement("button");
  open.className = "wave-open";
  open.innerHTML = icon("waves",20)+"<span>Waves</span>";
  open.setAttribute("aria-expanded","false");
  open.setAttribute("aria-controls","wave-editor");
  explore.querySelector(".studio-looks").before(open);

  const editor = document.createElement("section");
  editor.id = "wave-editor";
  editor.hidden = true;
  editor.setAttribute("aria-labelledby","wave-title");
  editor.innerHTML = `<div class="wave-heading">
      <h2 id="wave-title">${icon("waves",21)}<span translate="no"></span></h2>
      <button class="wave-reset">Reset</button><button class="wave-done">Done</button>
    </div>
    <p class="wave-reduced">Reduced motion is on. Changes appear as a still.</p>
    <p class="wave-error" role="status" hidden>Live waves are unavailable. Showing the original still.</p>
    <div class="wave-sliders">${waveSliders.map(({key,label,min})=>`
      <div class="wave-row">
        <label for="wave-${key}">${label}</label>
        <input id="wave-${key}" name="${key}" type="range" min="${min}" max="200" step="5">
        <span aria-hidden="true" translate="no"></span>
      </div>`).join("")}
    </div>`;
  explore.append(editor);
  const title = editor.querySelector("#wave-title span");
  const reset = editor.querySelector(".wave-reset");
  const done = editor.querySelector(".wave-done");
  const error = editor.querySelector(".wave-error");
  const inputs = [...editor.querySelectorAll("input")];
  let current;

  function render() {
    if (!current) return;
    open.toggleAttribute("data-custom",current.customized);
    reset.disabled = !current.customized;
    error.hidden = !current.unavailable;
    for (const input of inputs) {
      const value = current.values[input.name];
      input.disabled = current.unavailable || (input.name==="speed" && reduced.matches);
      if (input.valueAsNumber!==value) input.value = value;
      if (input.getAttribute("aria-valuetext")===value+"%") continue;
      input.setAttribute("aria-valuetext",value+"%");
      input.style.setProperty("--filled",100*(value-input.min)/(input.max-input.min)+"%");
      input.nextElementSibling.textContent = value+"%";
    }
  }
  for (const input of inputs) {
    input.oninput = () => {
      current.preview({...current.values,[input.name]:input.valueAsNumber});
      render();
    };
    input.onchange = save;
  }
  function save() {
    current.save();
    mapContext({waves:waveSliders.map(s=>current.values[s.key])});
    record("map","wave-tune");
  }
  reset.onclick = () => {
    current.preview({});
    save();
    render();
    inputs[0].focus({preventScroll:true});
  };
  function close(restoreFocus=false) {
    editor.hidden = true;
    explore.removeAttribute("data-tuning");
    open.setAttribute("aria-expanded","false");
    if (restoreFocus) open.focus({preventScroll:true});
  }
  open.onclick = () => {
    editor.hidden = false;
    explore.setAttribute("data-tuning","");
    open.setAttribute("aria-expanded","true");
    editor.scrollTop = 0;
    (current.unavailable ? done : inputs[0]).focus({preventScroll:true});
  };
  done.onclick = () => close(true);
  explore.addEventListener("keydown",event=>{
    if (editor.hidden || event.key!=="Escape") return;
    event.stopPropagation();
    close(true);
  },true);
  // A place selection should reveal its card. Panning, zooming and browsing
  // the other animated oceans leave the controls where they are.
  document.addEventListener("click",event=>{
    if (!editor.hidden && event.target.closest("#map .leaflet-interactive, #nav button, header button")) close();
  },true);
  reduced.addEventListener("change",render);
  return look => {
    current?.removeEventListener("availability",render);
    current = look && waveSettings(look);
    open.hidden = !current;
    if (!current) {
      if (!editor.hidden) close();
      return;
    }
    title.textContent = look.name;
    current.addEventListener("availability",render);
    render();
  };
}
