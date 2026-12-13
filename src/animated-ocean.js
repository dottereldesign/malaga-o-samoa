import {DomUtil} from "leaflet";
import {createSea} from "./wave-renderer.js";

// Share one context when paging through the ten looks. Only the active
// layer can own the canvas. Removed layers leave no timer or listener.
let renderer, owner, releaseTimer;
async function prepare(entry) {
  const images=await Promise.all(["spectrum","water-detail","coast-distance"].map(async name=>{
    const image=new Image();
    image.src=import.meta.env.BASE_URL+"assets/map-studio/ocean/"+name+".png";
    await image.decode();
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
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  const app=document.getElementById("app");
  const explore=document.getElementById("explore");
  const token={};
  const interval=1000/30;
  let stopped=false, running=false, geometryDirty=true;
  let timer, lastTick, elapsed=0, frame, width, height, context;
  let pixels=510000, late=0;

  // A bounded, slightly overscanned window into the Leaflet overlay. The
  // coordinates are in island widths from its centre, never screen space.
  // Leaflet's own transforms carry the painted frame between updates.
  function measure() {
    const w=parseFloat(layer.style.width), h=parseFloat(layer.style.height);
    if (!w || !h) return false;
    const margin=84;
    const origin=map.containerPointToLayerPoint([-margin,-margin]).subtract(DomUtil.getPosition(layer));
    const size=map.getSize().add([margin*2,margin*2]);
    const density=Math.min(devicePixelRatio||1,1.5,Math.sqrt(pixels/(size.x*size.y)));
    width=Math.round(density*size.x);
    height=Math.round(density*size.y);
    const {style}=context.canvas;
    style.left=origin.x+"px"; style.top=origin.y+"px";
    style.width=size.x+"px"; style.height=size.y+"px";
    frame=[origin.x/w-.5,(origin.y-h*.5)/w,size.x/w,size.y/w];
    geometryDirty=false;
    return true;
  }
  function paint(now) {
    if (!running || stopped || owner!==token) return;
    const gap=lastTick==null ? interval : now-lastTick;
    if(geometryDirty || gap>=interval-1){
      // Reduce fill rate under sustained pressure, without changing the
      // animated time scale or scheduling a pile of catch-up frames.
      if(gap>52) late++;
      else late=Math.max(0,late-1);
      if(late>9 && pixels>150000){
        pixels=Math.max(150000,pixels*.67);
        geometryDirty=true; late=0;
      }
      if(!geometryDirty || measure()){
        lastTick=now;
        elapsed+=Math.min(gap,100)/1000;
        if(!context.draw(look,frame,elapsed,width,height)) return;
        if(context.canvas.parentNode!==layer) layer.append(context.canvas);
      }
    }
    timer=requestAnimationFrame(paint);
  }
  function moved(){
    geometryDirty=true;
    // Leaflet moves its panes in its own animation frame. A second RAF
    // can leave the previous viewport on screen for an entire fast swipe.
    if (running && context && owner===token && !stopped) {
      cancelAnimationFrame(timer);
      paint(performance.now());
    }
  }
  function pause(){
    running=false;
    cancelAnimationFrame(timer);
    lastTick=null;
  }
  async function sync(){
    if(stopped) return;
    if(motion.matches || document.hidden || explore.hidden || app.hasAttribute("data-intro") ||
        document.querySelector("dialog[open]")){
      pause();
      if(motion.matches && context?.canvas.parentNode===layer) context.canvas.remove();
      return;
    }
    if(running) return;
    running=true;
    clearTimeout(releaseTimer);
    owner=token;
    const entry=renderer ??= {};
    try {
      context=await (entry.pending ??= prepare(entry));
    } catch {
      if(renderer===entry) renderer=null;
      return;
    }
    if(!context || stopped || !running || owner!==token) return;
    geometryDirty=true;
    cancelAnimationFrame(timer);
    timer=requestAnimationFrame(paint);
  }
  const observer=new MutationObserver(sync);
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:["open","data-intro"]});
  observer.observe(explore,{attributes:true,attributeFilter:["hidden"]});
  document.addEventListener("visibilitychange",sync);
  motion.addEventListener("change",sync);
  map.on("move resize",moved);
  sync();
  return ()=>{
    stopped=true;
    pause();
    observer.disconnect();
    map.off("move resize",moved);
    document.removeEventListener("visibilitychange",sync);
    motion.removeEventListener("change",sync);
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
