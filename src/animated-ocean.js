import {DomUtil} from "leaflet";
import {zoomTarget} from "./projected-image.js";
import {createSea} from "./wave-renderer.js";
import {waveSettings} from "./wave-settings.js";
import {isRecording,localDiagnostics,mapContext,record} from "./diagnostics.js";
import {frameReport} from "./map-metrics.js";

// Reuse one context across map mounts. Only the active
// layer can own the canvas. Removed layers leave no timer or listener.
let renderer, owner, releaseTimer;
async function prepare(entry) {
  const images=await Promise.all(["spectrum","water-detail","coast-distance"].map(async name=>{
    const image=new Image();
    image.src=import.meta.env.BASE_URL+"assets/map-studio/ocean/"+name+".png";
    await image.decode().catch(()=>{throw Error("texture");});
    return image;
  }));
  const canvas=document.createElement("canvas");
  canvas.setAttribute("aria-hidden","true");
  const draw=createSea(canvas,images);
  if(!draw) return null;
  canvas.addEventListener("webglcontextlost",()=>{
    canvas.remove();
    if(renderer===entry) renderer=null;
  },{once:true});
  return {canvas,draw};
}

export function animateSea(map,layer,look) {
  const settings=waveSettings(look);
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  const app=document.getElementById("app");
  const explore=document.getElementById("explore");
  const atlas=document.getElementById("atlas");
  const card=document.getElementById("card");
  const token={};
  const interval=1000/30, movingInterval=1000/15;
  const pane=map.getPane("mapPane");
  const stats={seaDraws:0,cacheHits:0,composites:0,allocations:0};
  const frame=[0,0,0,0], pose={x:0,y:0};
  let stopped=false, running=false, geometryDirty=true, controlsDirty=false;
  let timer, lastTick, lastPinch, elapsed=0, width, height, context;
  let movingUntil=0, carried=false, previousMoving=false;
  let sourceWidth,projectedWidth,projectedHeight,viewWidth,viewHeight,zoom;
  let gpu,preparing,announced=false;
  const requested=()=>document.documentElement.dataset.mapPipeline==="gpu";
  function announce(detail){
    announced=detail==="gpu";
    window.dispatchEvent(new CustomEvent("malaga:renderer-state",{detail}));
  }
  function classic(failed=false){
    preparing=null;
    if(gpu){
      report();
      gpu.dispose();
      gpu=null;
      context.canvas.style.cssText="";
      geometryDirty=true;
    }
    if(failed || announced) announce(failed?"fallback":"classic");
  }
  async function switchRenderer(){
    if(!requested()){
      classic();
      moved();
      return;
    }
    if(!context || !running){
      if(!running) sync();
      return;
    }
    if(gpu || preparing) return;
    const id=preparing={};
    try {
      const art=map.getContainer().querySelector(".leaflet-image-layer");
      const [{createMapPass}]=await Promise.all([import("./gpu-map.js"),art.decode()]);
      if(stopped || owner!==token || preparing!==id || !requested() || !running) return;
      report();
      gpu=createMapPass(map,layer,context,art);
      moved();
    } catch {
      if(preparing===id) {
        classic(true);
        moved();
      }
    } finally {
      if(preparing===id) preparing=null;
    }
  }
  const targetPixels=510000, minimumPixels=150000;
  let pixels=targetPixels, late=0, stalled=0;
  const active=()=>localDiagnostics && app.dataset.ocean==="sea-"+look.key;
  const gaps=[];
  let reportAfter=5000,started,ready=false;
  function report() {
    if(active() && gaps.length>=5) frameReport("wave-frames",gaps);
    gaps.length=0;
    started=undefined;
  }

  // A bounded, slightly overscanned window into the Leaflet overlay. The
  // coordinates are in island widths from its centre, never screen space.
  // Leaflet's own transforms carry the painted frame between updates.
  let covered=0;
  function measure(moving) {
    const w=parseFloat(layer.style.width), h=parseFloat(layer.style.height);
    if (!w || !h) return false;
    const margin=84;
    const origin=map.containerPointToLayerPoint([-margin,-margin]).subtract(DomUtil.getPosition(layer));
    const size=map.getSize().add([margin*2,margin*2]);
    viewWidth=size.x-margin*2;
    viewHeight=size.y-margin*2-Math.max(0,covered-22);
    const density=Math.min(devicePixelRatio||1,1.5,Math.sqrt(pixels/(size.x*size.y)));
    // Crop on whole texel boundaries so every visible wave samples the
    // same coordinates as the full-size surface. Keep the 36px feather
    // outside the viewport and allow for the card's 22px corners.
    const fullWidth=Math.round(density*size.x), fullHeight=Math.round(density*size.y);
    const dx=size.x/fullWidth, dy=size.y/fullHeight;
    const trimX=covered ? Math.floor((margin-40)/dx) : 0;
    const trimY=covered ? Math.floor((margin-40)/dy) : 0;
    width=fullWidth-2*trimX;
    height=fullHeight-trimY-Math.floor(covered/dy);
    origin.x+=trimX*dx;
    origin.y+=trimY*dy;
    size.x=width*dx;
    size.y=height*dy;
    carried=false;
    if(!gpu){
      // A cropped card leaves just 4px beyond the feather. Borrow a little
      // more map space during a drag without reallocating the backing store.
      const extra=moving && covered ? 40 : 0;
      origin.x-=extra; origin.y-=extra;
      size.x+=2*extra; size.y+=extra;
      const {canvas}=context;
      if(canvas.__mapStats!==stats)
        Object.defineProperty(canvas,"__mapStats",{value:stats,configurable:true});
      if(canvas.width!==width || canvas.height!==height) stats.allocations++;
      const {style}=canvas;
      style.left=style.top="0";
      style.transformOrigin="0 0";
      style.width=size.x+"px"; style.height=size.y+"px";
      DomUtil.setTransform(canvas,origin);
      sourceWidth=projectedWidth=w;
      projectedHeight=h;
      carried=extra>0;
    }
    frame[0]=origin.x/w-.5;
    frame[1]=(origin.y-h*.5)/w;
    frame[2]=size.x/w;
    frame[3]=size.y/w;
    geometryDirty=false;
    if(zoom) checkZoom();
    return true;
  }
  // A pan already translates the whole Leaflet pane. A pinch also changes
  // the projected land dimensions, so scale the last painted sea around
  // the same geographic origin. No layout reads or new geometry objects.
  function carry() {
    const w=parseFloat(layer.style.width), h=parseFloat(layer.style.height);
    const scale=w/sourceWidth;
    if(!w || !h || !scale || scale>1.15) return false;
    const anchor=DomUtil.getPosition(layer), offset=DomUtil.getPosition(pane);
    pose.x=(frame[0]+.5)*w;
    pose.y=frame[1]*w+h*.5;
    const left=pose.x+anchor.x+offset.x, top=pose.y+anchor.y+offset.y;
    const feather=36*scale+1;
    if(left>-feather || top>-feather || left+frame[2]*w<viewWidth+feather ||
       top+frame[3]*w<viewHeight+feather) return false;
    if(w!==projectedWidth || h!==projectedHeight){
      DomUtil.setTransform(context.canvas,pose,scale);
      projectedWidth=w;
      projectedHeight=h;
    }
    carried=true;
    stats.cacheHits++;
    return true;
  }
  function schedule() {
    if(timer==null) timer=requestAnimationFrame(tick);
  }
  function cancel() {
    cancelAnimationFrame(timer);
    timer=null;
  }
  function tick() {
    timer=null;
    // Leaflet queues pan and pinch steps in its own animation callback.
    // When ours is first, let the camera draw the new pose. Yield just
    // once per pinch request so held fingers don't freeze the weather.
    const touch=gpu && map.touchZoom;
    const pinching=touch?._zooming && touch._moved && lastPinch!==touch._animRequest;
    if(pinching) lastPinch=touch._animRequest;
    if((map._panAnim?._inProgress || pinching) && !gpu?.zooming()){
      schedule();
      return;
    }
    paint(performance.now());
  }
  function paint(now) {
    if (!running || stopped || owner!==token) return;
    // Leaflet can deliver move synchronously, before an already queued
    // animation callback whose timestamp predates it. Use one clock for
    // both sources so a busy frame can't rewind the wave or sky phase.
    const moving=!gpu && (now<movingUntil || !!map._animatingZoom);
    const speed=motion.matches ? 0 : settings.values.speed/100;
    const gap=lastTick==null ? interval : now-lastTick;
    if(geometryDirty || controlsDirty || gap>=(moving ? movingInterval : interval)-1 || gpu?.zooming()){
      // Intentional 15 Hz updates are not GPU stalls. Camera timing is
      // sampled independently in map-metrics, including these intervals.
      const paced=moving || previousMoving;
      previousMoving=moving;
      // Reduce fill rate under sustained pressure, without changing the
      // animated time scale or scheduling a pile of catch-up frames.
      if(gap>(paced ? 100 : 52)) late++;
      else late=Math.max(0,late-1);
      // Below 10 fps the normal ten-sample steps can take an entire
      // camera flight. Reach the same floor sooner on sustained stalls.
      stalled=gap>100 ? stalled+1 : 0;
      if((stalled>=3 || late>9) && pixels>minimumPixels){
        pixels=stalled>=3 ? minimumPixels : Math.max(minimumPixels,pixels*.67);
        if(active()) record("map","wave-scale","ok",{metric:"pixels",value:Math.round(pixels)});
        geometryDirty=true; late=0; stalled=0;
      }
      if((!geometryDirty && !carried) || measure(moving)){
        if(!paced && isRecording() && speed && lastTick!=null && gap>0) {
          started??=now;
          gaps.push(gap);
          if(now-started>=reportAfter || gaps.length>=1800) {
            report();
            reportAfter=30000;
          }
        }
        // A frozen sea can still have moving weather. Keep that pass on
        // the 30 Hz clock rather than redrawing it on every display tick.
        lastTick=speed || gpu?.active() ? now : null;
        controlsDirty=false;
        // Integrate the speed rather than multiplying the whole clock.
        // A mid-wave speed change should never jump to another phase.
        elapsed+=Math.min(gap,100)*speed/1000;
        if(gpu){
          try {
            if(!gpu.draw(look,frame,elapsed,width,height,settings.values,now,covered,pixels/targetPixels)){
              lost();
              return;
            }
            if(!announced) announce("gpu");
          } catch {
            classic(true);
            measure();
          }
        }
        if(!gpu) {
          if(!context.draw(look,frame,elapsed,width,height,settings.values)){
            lost();
            return;
          }
          stats.seaDraws++;
          if(context.canvas.parentNode!==layer) layer.append(context.canvas);
        }
        if(!ready && active()) {
          ready=true;
          mapContext({renderer:speed?"webgl":"paused"});
          record("map","wave-ready","ok",{ms:Math.round(performance.now()-loadStart)});
        }
      }
    }
    if(speed || gpu?.active() || gpu?.zooming() || (moving && carried)) schedule();
  }
  // At pinch release the final snap is usually much smaller than our
  // overscan. Both edges interpolate with the same easing, so coverage at
  // both endpoints ensures coverage throughout the CSS transition.
  function checkZoom(){
    const panePos=DomUtil.getPosition(pane);
    function covers(origin,scale){
      const w=projectedWidth*scale,h=projectedHeight*scale;
      const left=origin.x+panePos.x+(.5+frame[0])*w;
      const top=origin.y+panePos.y+h*.5+frame[1]*w;
      return left<=-3 && top<=-3 && left+frame[2]*w>=viewWidth+3 && top+frame[3]*w>=viewHeight+3;
    }
    layer.toggleAttribute("data-sea-safe",running && !gpu && !geometryDirty &&
      covers(DomUtil.getPosition(layer),1) && covers(zoom.to,zoom.scale));
  }
  function startZoom(event){
    if(gpu) return weatherFrame();
    if(!running || !context) return;
    zoom=zoomTarget(map,event);
    checkZoom();
  }
  function endZoom(){
    zoom=null;
    layer.removeAttribute("data-sea-safe");
  }
  function weatherFrame(){
    if(!gpu || !running) return;
    controlsDirty=true;
    schedule();
  }
  function retune() {
    report();
    if(active() && context) mapContext({renderer:motion.matches || !settings.values.speed?"paused":"webgl"});
    controlsDirty=true;
    if(!running || motion.matches) sync();
    if(!running || !context || owner!==token) return;
    schedule();
  }
  function moved(event){
    if (running && context && owner===token && !stopped) {
      const now=performance.now();
      if(!gpu && event?.type==="move"){
        // Also expire after an interrupted gesture that has no moveend.
        movingUntil=now+140;
        // During animated pans tick() yields to Leaflet, so check the
        // wave deadline here too. A frozen sea only needs edge refreshes.
        const due=map._panAnim?._inProgress && lastTick!=null && now-lastTick>=movingInterval-1;
        if(!due && !geometryDirty && !controlsDirty && carry()){
          schedule();
          return;
        }
      }
      // Raw drag events can arrive several times before a paint. Pinch
      // and animated camera steps are already inside Leaflet's RAF.
      if(event?.type==="move" && event.originalEvent){
        geometryDirty=true;
        schedule();
        return;
      }
      // Ignore only the redundant first step at the previous pan position.
      if(gpu && announced && !geometryDirty && event?.type==="move" && !gpu.zooming() &&
          !controlsDirty && map._panAnim?._inProgress &&
          map._panAnim._startPos.equals(DomUtil.getPosition(pane))) return;
      geometryDirty=true;
      cancel();
      paint(now);
    } else geometryDirty=true;
  }
  function settled(){
    movingUntil=0;
    if(!gpu && (carried || geometryDirty)) moved();
  }
  function pause(){
    preparing=null;
    report();
    running=false;
    stalled=0;
    movingUntil=0;
    previousMoving=carried=false;
    endZoom();
    cancel();
    lastTick=null;
  }
  function updateCover() {
    if(explore.hidden) return;
    // During entry the grid already reserves the sheet's entire height.
    // Wait for the slide to finish before trimming, restore on dismissal.
    const next=explore.hasAttribute("data-card-open") && !explore.hasAttribute("data-tuning")
      && !card.getAnimations().some(a=>a.transitionProperty==="transform")
      ? Math.max(0,explore.clientHeight-atlas.clientHeight) : 0;
    if(covered===next) return;
    covered=next;
    moved();
  }
  function lost(error){
    // A frozen sea won't draw another frame to detect a lost context.
    if(owner!==token) return;
    classic(requested());
    pause();
    if(active()) {
      mapContext({renderer:"fallback"});
      record("map",error?.type==="webglcontextlost" || ready?"wave-context":"wave-ready","failed",
        {fault:error?.message==="texture"?"texture":error instanceof Error?"shader":"webgl"});
    }
    context=null;
    settings.setUnavailable(true);
  }
  let loadStart;
  async function sync(){
    if(stopped) return;
    const poster=motion.matches && !settings.customized;
    if(poster) classic();
    if(poster || document.hidden || explore.hidden || app.hasAttribute("data-intro") ||
        document.querySelector("dialog[open]")){
      pause();
      if(poster && context?.canvas.parentNode===layer) context.canvas.remove();
      return;
    }
    if(running) return;
    if(!covered || !explore.hasAttribute("data-card-open")) updateCover();
    running=true;
    loadStart=performance.now();
    if(!ready && active()) mapContext({renderer:"loading"});
    clearTimeout(releaseTimer);
    owner=token;
    const entry=renderer ??= {};
    try {
      context=await (entry.pending ??= prepare(entry));
    } catch(error) {
      if(renderer===entry) renderer=null;
      if(!stopped) lost(error);
      return;
    }
    if(stopped || !running || owner!==token) return;
    settings.setUnavailable(!context);
    if(!context) {
      lost();
      return;
    }
    context.canvas.addEventListener("webglcontextlost",lost,{once:true});
    geometryDirty=true;
    schedule();
    if(requested()) switchRenderer();
  }
  window.addEventListener("malaga:renderer",switchRenderer);
  window.addEventListener("malaga:weather-frame",weatherFrame);
  map.on("zoomanim",startZoom);
  map.on("zoomend",endZoom);
  const observer=new MutationObserver(sync);
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:["open","data-intro"]});
  observer.observe(explore,{attributes:true,attributeFilter:["hidden"]});
  const coverObserver=new MutationObserver(updateCover);
  coverObserver.observe(explore,{attributes:true,attributeFilter:["data-card-open","data-tuning"]});
  card.addEventListener("transitionend",updateCover);
  map.on("resize",updateCover);
  document.addEventListener("visibilitychange",sync);
  motion.addEventListener("change",retune);
  settings.addEventListener("input",retune);
  function clearSample(){gaps.length=0;started=undefined;}
  window.addEventListener("malaga:diagnostic-preference",clearSample);
  map.on("move resize",moved);
  map.on("moveend",settled);
  sync();
  return ()=>{
    stopped=true;
    pause();
    classic();
    window.removeEventListener("malaga:renderer",switchRenderer);
    window.removeEventListener("malaga:weather-frame",weatherFrame);
    map.off("zoomanim",startZoom);
    map.off("zoomend",endZoom);
    observer.disconnect();
    coverObserver.disconnect();
    card.removeEventListener("transitionend",updateCover);
    map.off("resize",updateCover);
    map.off("move resize",moved);
    map.off("moveend",settled);
    document.removeEventListener("visibilitychange",sync);
    motion.removeEventListener("change",retune);
    settings.removeEventListener("input",retune);
    window.removeEventListener("malaga:diagnostic-preference",clearSample);
    context?.canvas.removeEventListener("webglcontextlost",lost);
    if(context?.canvas.parentNode===layer) context.canvas.remove();
    if(owner===token){
      owner=null;
      releaseTimer=setTimeout(()=>{
        renderer=null;
        context?.canvas.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext();
      },2500);
    }
  };
}
