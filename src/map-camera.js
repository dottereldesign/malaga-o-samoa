import L from "leaflet";
import {mapContext} from "./diagnostics.js";

// Project the whole trip at departure zoom. Track the pin in screen space
// during the approach so magnification cannot push it away from the centre.
export function flyToWaypoint(map, target, height, arrive) {
  const size=map.getSize();
  const middle=L.point(size.x/2,height/2).round();
  const offset=size.divideBy(2).subtract(middle);
  const delta=map.latLngToContainerPoint(target).subtract(middle);
  const distance=Math.max(Math.abs(delta.x)/size.x,Math.abs(delta.y)/height);
  const from=map.getZoom(), to=map.getMaxZoom();
  // Pull back for crossings, just enough to fit the trip in the viewport.
  // A nearby pin can move straight to centre without a change of direction.
  const travelZoom=Math.max(map.getMinZoom(),from-Math.log2(Math.max(1,distance/.56)));
  if(travelZoom===to){
    // Already at close zoom. Let Leaflet translate the existing layers.
    map.once("moveend",arrive);
    map.panBy(delta,{
      animate:true,duration:.22+distance*.45,easeLinearity:.4,
    });
    return ()=>{
      map.off("moveend",arrive);
      map._stop();
    };
  }

  const end=map.project(target,from);
  const travelScale=map.getZoomScale(travelZoom,from);
  const pullMs=Math.min(660,390*Math.sqrt(from-travelZoom));
  const approachMs=Math.min(1820,320+510*(to-travelZoom)+240*Math.min(1,distance));
  const panMs=pullMs+approachMs*(pullMs ? .58 : .86);
  const started=performance.now();
  const ease=t=>t*t*(3-2*t);
  let raf;
  function step(){
    const ms=performance.now()-started;
    const done=ms>=pullMs+approachMs;
    // Queue before notifying the ocean, so its next paint uses this camera.
    if(!done) raf=requestAnimationFrame(step);
    const pullingBack=ms<pullMs;
    const zoom=done ? to : pullingBack ? from-(from-travelZoom)*ease(ms/pullMs)
      : travelZoom+(to-travelZoom)*ease((ms-pullMs)/approachMs);
    const pan=ease(Math.min(1,ms/panMs));
    const scale=map.getZoomScale(zoom,from);
    const remaining=(1-pan)*(pullingBack ? scale : travelScale);
    // Leaflet rounds the marker and pixel origin separately. Round their
    // separation once, or the dot wobbles on odd-sized phone viewports.
    const center=L.point(end.x*scale+offset.x-Math.round(delta.x*remaining),
      end.y*scale+offset.y-Math.round(delta.y*remaining));
    map._move(map.unproject(center,zoom),zoom,done ? {} : {flyTo:true});
    if(done){
      map._moveEnd(true);
      arrive();
    }
  }
  map._moveStart(true);
  raf=requestAnimationFrame(step);
  return ()=>{
    cancelAnimationFrame(raf);
    map._moveEnd(true);
  };
}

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
