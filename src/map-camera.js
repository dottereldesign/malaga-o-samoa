import L from "leaflet";
import {mapContext} from "./diagnostics.js";

export function setupCamera(map,frame,updateLimits) {
  // Silk, profile 3 in the original diagnostics.
  const [wheelGain,pinchGain,smoothing,braking]=[100,100,300,55];
  mapContext({camera:[3,wheelGain,pinchGain,smoothing,braking]});
  map.options.pinchGain=pinchGain/100;
  map.scrollWheelZoom.disable();
  map.doubleClickZoom.disable();
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const container=map.getContainer();
  let motion,raf,lastStep;

  // One start/end pair per gesture keeps clustering and tile pruning out
  // of intermediate frames. Use the same Leaflet lifecycle as flyTo.
  function finish() {
    if (!motion) return;
    cancelAnimationFrame(raf);
    motion=null;
    frame.removeAttribute("data-camera-moving");
    map._moveEnd(true);
  }
  function step() {
    const {from,to,anchor,offset,start,duration,brake}=motion;
    lastStep=performance.now();
    const t=duration ? Math.min(1,(lastStep-start)/duration) : 1;
    // Mix an ease-in-out with a progressively stronger ease-out.
    const progress=(1-brake)*t*t*(3-2*t)+brake*(1-(1-t)**3);
    const zoom=t===1 ? to : from+(to-from)*progress;
    const center=map.unproject(map.project(anchor,zoom).subtract(offset),zoom);
    if(t===1) updateLimits(zoom);
    map._move(t===1 ? map._limitCenter(center,zoom,map.options.maxBounds) : center,
      zoom,t===1 ? {} : {flyTo:true});
    if(t===1) finish();
    else raf=requestAnimationFrame(step);
  }
  function zoomBy(point,delta,fine=false) {
    if(!delta || map._animatingZoom || map.touchZoom?._zooming) return;
    const from=map.getZoom();
    // Retain the remaining distance on a burst, discard it on reversal.
    const base=motion && (motion.target-from)*delta>0 ? motion.target : from;
    const target=Math.min(map.getMaxZoom(),Math.max(map.getMinZoom(),base+delta));
    // Settle wheel ticks on Leaflet's fractional grid so a later panTo
    // doesn't introduce an extra zoom. Preserve continuous trackpad input.
    const snap=map.options.zoomSnap;
    const distance=Math.max(1,Math.round(Math.abs(target-from)/snap))*snap;
    const to=fine ? target : map._limitZoom(from+Math.sign(delta)*distance);
    if(to===from) return finish();
    if(!motion) {
      map._stop();
      map._moveStart(true);
      frame.setAttribute("data-camera-moving","");
      lastStep=performance.now();
    }
    cancelAnimationFrame(raf);
    const duration=reduced.matches ? 0 : fine ? Math.min(85,smoothing*.25) : smoothing;
    motion={from,to,target,anchor:map.containerPointToLatLng(point),offset:point.subtract(map.getSize().divideBy(2)),
      // High frequency trackpads can deliver several updates per frame.
      // Always advance from the previous paint, even on a fresh target.
      start:lastStep,duration,brake:fine ? 1 : braking/100};
    if(duration) raf=requestAnimationFrame(step);
    else step();
  }
  function wheel(event) {
    const delta=L.DomEvent.getWheelDelta(event);
    if(!delta) return;
    L.DomEvent.stop(event);
    const fine=event.deltaMode===0 && (event.ctrlKey || Math.abs(event.deltaY)<40);
    zoomBy(map.mouseEventToContainerPoint(event),delta*wheelGain/20000,fine);
  }
  container.addEventListener("wheel",wheel,{passive:false});
  document.addEventListener("pointerdown",finish,true);
  document.addEventListener("keydown",finish,true);
  document.addEventListener("visibilitychange",finish);
  map.on("dblclick",event=>{
    zoomBy(event.containerPoint,event.originalEvent.shiftKey ? -.6 : .6);
  });

  reduced.addEventListener("change",finish);
}
