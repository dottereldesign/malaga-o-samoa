import {isRecording,localDiagnostics,mapContext,mapSnapshot,record,span} from "./diagnostics.js";

// Report one bounded distribution, never a stream of individual frames.
export function frameReport(action,gaps,context) {
  if (!gaps.length || !isRecording()) return;
  gaps.sort((a,b)=>a-b);
  const stats=document.querySelector(".gpu-surface canvas")?.__mapStats;
  const resources=stats && [stats.composites,stats.seaDraws,stats.cacheHits,
    stats.uploads+stats.weatherUploads,Math.ceil((stats.textureBytes+stats.weatherBytes)/1024)];
  record("map",action,"ok",{...context,metric:"frame_p95",
    ...(resources ? {scene:{...(context??mapSnapshot()).scene,resources}} : {}),
    value:Math.round(gaps[Math.ceil(.95*gaps.length)-1]),
    frames:gaps.length,late:gaps.filter(ms=>ms>50).length,worst:Math.round(gaps.at(-1))});
}

export function monitorCamera(map) {
  if (!localDiagnostics) return;
  const visible=()=>isRecording() && !document.hidden && !document.querySelector("#explore[hidden], #app[data-intro], dialog[open], #menu-sheet.open");
  let finish, sampling, lastMove=0;
  // Include the Saved click itself (before Leaflet's movestart) and stop
  // after the last move. Never pad a short flight with idle frames.
  let flight;
  function saved(event) {
    if (!isRecording() || document.hidden || !event.target.closest?.("#page .saved-list [data-place]")) return;
    const start=performance.now(), gaps=[];
    let previous=start;
    const probe=flight={moving:false,settled:0};
    function tick() {
      if (flight!==probe) return;
      const now=performance.now();
      if (!visible() || now-start>8000) {flight=null;return;}
      gaps.push(now-previous);
      previous=now;
      if(gaps.length===1) record("map","saved-response","ok",{ms:Math.round(now-start)});
      if (!probe.moving && ++probe.settled>=2) {
        flight=null;
        frameReport("saved-flight",gaps);
      } else requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  document.addEventListener("click",saved,true);
  const interrupt=()=>{flight=null;};
  document.addEventListener("pointerdown",interrupt,true);
  function sample(action) {
    if (sampling?.action===action || !visible()) return;
    const context=mapSnapshot(), gaps=[], start=performance.now();
    let previous=start;
    const windowToken=sampling={action};
    function tick() {
      if (sampling!==windowToken) return;
      const now=performance.now();
      gaps.push(now-previous);
      previous=now;
      if(now-start<1200) return requestAnimationFrame(tick);
      sampling=null;
      if (visible()) frameReport(action,gaps,context);
    }
    requestAnimationFrame(tick);
  }
  map.on("movestart",()=>{
    if(flight){flight.moving=true;flight.settled=0;}
    finish=span("map","pan");
    lastMove=performance.now();
    sample("frame");
  });
  map.on("moveend",()=>{if(flight) flight.moving=false;finish?.();finish=null;lastMove=performance.now();});
  map.on("zoomend",()=>{
    mapContext({zoom:Math.round(map.getZoom()*10)});
    record("map","zoom");
  });
  const idle=()=>{
    if(!sampling && !finish && performance.now()-lastMove>1800) sample("idle-frames");
  };
  const timer=setInterval(idle,30000);
  const first=setTimeout(idle,3500);
  const cancel=()=>{sampling=null;finish=null;flight=null;};
  window.addEventListener("malaga:renderer-state",cancel);
  window.addEventListener("pagehide",cancel);
  document.addEventListener("freeze",cancel);
  document.addEventListener("visibilitychange",cancel);
  window.addEventListener("malaga:diagnostic-preference",cancel);
  map.once("unload",()=>{
    cancel();
    clearInterval(timer);
    clearTimeout(first);
    document.removeEventListener("click",saved,true);
    document.removeEventListener("pointerdown",interrupt,true);
    window.removeEventListener("malaga:renderer-state",cancel);
    document.removeEventListener("visibilitychange",cancel);
    window.removeEventListener("pagehide",cancel);
    document.removeEventListener("freeze",cancel);
    window.removeEventListener("malaga:diagnostic-preference",cancel);
  });
}

export function monitorSurface(layer,action) {
  if (!localDiagnostics) return;
  const surface=layer.getLayers?.()[0] ?? layer;
  let start=performance.now(), failed=false;
  surface.on("loading",()=>{start=performance.now();failed=false;});
  surface.on("tileerror error",()=>{
    if (!failed) record("map",action,"failed",{fault:"asset"});
    failed=true;
  });
  surface.on("load",()=>{
    if (!failed && start!=null) record("map",action,"ok",{ms:Math.round(performance.now()-start)});
    start=null;
  });
}
