import {mapContext,record} from "./diagnostics.js";
import {readPreference,writePreference} from "./preferences.js";

const key="malaga-map-renderer-v1";

export function setupRendererChoice(panel,dialog,explore) {
  const picker=panel.querySelector(".map-rendering");
  if (import.meta.env.VITE_DISABLE_GPU==="1") {
    picker.hidden=true;
    return;
  }
  const status=picker.querySelector("small");
  const root=document.documentElement.dataset;
  const frame=explore.querySelector("#atlas");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let requested=readPreference(key)==="gpu"?"gpu":"classic";
  let failed=false;
  root.mapPipeline=requested;
  root.mapActive="classic";
  picker.querySelector('[value="'+requested+'"]').checked=true;
  function describe() {
    const message=failed ? "Experimental unavailable. Classic is active."
      : requested!==root.mapPipeline ? "Applies when you return to the map."
      : root.mapActive==="gpu" ? "Experimental is active."
      : requested==="gpu" && !reduced.matches ? "Applies when you return to the map."
      : "Classic is active.";
    status.textContent=message;
    mapContext({pipeline:root.mapActive,requested});
  }
  function apply() {
    if (failed || requested===root.mapPipeline || dialog.open || explore.hidden ||
        document.hidden || frame.hasAttribute("data-map-busy")) return;
    root.mapPipeline=requested;
    window.dispatchEvent(new CustomEvent("malaga:renderer",{detail:requested}));
  }
  picker.onchange=event=>{
    requested=event.target.value;
    failed=false;
    writePreference(key,requested);
    describe();
    apply();
  };
  window.addEventListener("malaga:renderer-state",event=>{
    const active=event.detail==="gpu"?"gpu":"classic";
    if(active==="gpu" && root.mapPipeline!=="gpu") return;
    if(event.detail==="fallback" && root.mapPipeline==="gpu") {
      failed=true;
      root.mapPipeline="classic";
    }
    const changed=root.mapActive!==active;
    root.mapActive=active;
    describe();
    if(changed || event.detail==="fallback")
      record("map","pipeline",failed?"unavailable":"ok",failed?{fault:"webgl"}:{});
  });
  const observer=new MutationObserver(apply);
  observer.observe(explore,{attributes:true,attributeFilter:["hidden"]});
  observer.observe(frame,{attributes:true,attributeFilter:["data-map-busy"]});
  dialog.addEventListener("close",apply);
  document.addEventListener("visibilitychange",apply);
  reduced.addEventListener("change",describe);
  describe();
}
