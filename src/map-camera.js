import L from "leaflet";
import {icon} from "./icons.js";
import {mapContext,record} from "./diagnostics.js";
import {readPreference,writePreference} from "./preferences.js";
import {sliders,updateSlider} from "./map-sliders.js";

const profiles=[
  ["Original",  [240,100,250,80]],
  ["Precision", [70,80,140,85]],
  ["Silk",      [100,100,300,55]],
  ["Drift",     [80,90,440,35]],
  ["Cinematic", [125,115,600,20]],
];
const fields=[["Wheel sensitivity",25,250],["Pinch sensitivity",50,150],["Smoothing",0,750,10],["Deceleration",0,100]];
const key="malaga-camera-v1";

export function setupCamera(map,frame,updateLimits) {
  let saved;
  try {saved=JSON.parse(readPreference(key));} catch { /* Use Silk. */ }
  let index=Number.isInteger(saved?.index) && profiles[saved.index] ? saved.index : 2;
  const edits=profiles.map((_,i)=>{
    const values=saved?.edits?.[i];
    return Array.isArray(values) && values.length===fields.length &&
      fields.every(([,min,max,step=5],j)=>Number.isInteger(values[j]) && values[j]>=min &&
        values[j]<=max && (values[j]-min)%step===0) ? values : null;
  });
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const explore=frame.parentElement;
  const open=document.createElement("button");
  open.className="camera-open";
  open.type="button";
  open.setAttribute("aria-controls","camera-editor");
  open.setAttribute("aria-expanded","false");
  open.innerHTML=icon("camera",21)+"<span>Camera</span>";
  frame.querySelector(".weather-open").before(open);
  const editor=document.createElement("section");
  editor.hidden=true;
  editor.id="camera-editor";
  editor.setAttribute("aria-label","Camera settings");
  editor.innerHTML=`<div class="wave-heading">
    <h2>${icon("camera",21)}Camera</h2>
    <button class="camera-reset">Reset</button><button class="camera-done">Done</button></div>
    <div class="sky-picker">
      <button aria-label="Previous camera profile">${icon("chevronLeft")}</button>
      <div aria-live="polite"><strong translate="no"></strong><small translate="no"></small></div>
      <button aria-label="Next camera profile">${icon("chevronRight")}</button>
    </div>
    ${sliders(fields,"camera")}
    <p class="camera-hint"></p>`;
  explore.append(editor);
  const $=selector=>editor.querySelector(selector);
  const inputs=[...editor.querySelectorAll("input")];
  const values=()=>edits[index] || profiles[index][1];
  const original=()=>index===0 && !edits[0];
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
    const [,,smoothing,braking]=values();
    const duration=reduced.matches ? 0 : fine ? Math.min(85,smoothing*.25) : smoothing;
    motion={from,to,target,anchor:map.containerPointToLatLng(point),offset:point.subtract(map.getSize().divideBy(2)),
      // High frequency trackpads can deliver several updates per frame.
      // Always advance from the previous paint, even on a fresh target.
      start:lastStep,duration,brake:fine ? 1 : braking/100};
    if(duration) raf=requestAnimationFrame(step);
    else step();
  }
  function wheel(event) {
    if(original()) return;
    const delta=L.DomEvent.getWheelDelta(event);
    if(!delta) return;
    L.DomEvent.stop(event);
    const fine=event.deltaMode===0 && (event.ctrlKey || Math.abs(event.deltaY)<40);
    zoomBy(map.mouseEventToContainerPoint(event),delta*values()[0]/20000,fine);
  }
  container.addEventListener("wheel",wheel,{passive:false});
  document.addEventListener("pointerdown",finish,true);
  document.addEventListener("keydown",finish,true);
  document.addEventListener("visibilitychange",finish);
  map.on("dblclick",event=>{
    if(!original()) zoomBy(event.containerPoint,event.originalEvent.shiftKey ? -.6 : .6);
  });

  function render() {
    const current=values();
    map.options.pinchGain=current[1]/100;
    for(const handler of [map.scrollWheelZoom,map.doubleClickZoom]) {
      if(original()) handler.enable();
      else handler.disable();
    }
    mapContext({camera:[index+1,...current]});
    $(".sky-picker strong").textContent=profiles[index][0];
    $(".sky-picker small").textContent=(index+1)+" / "+profiles.length;
    $(".camera-reset").disabled=!edits[index];
    open.toggleAttribute("data-custom",!!edits[index]);
    inputs.forEach((input,i)=>{
      input.disabled=i>=2 && reduced.matches;
      updateSlider(input,current[i],current[i]+(i===2?" ms":"%"));
    });
    $(".camera-hint").textContent=reduced.matches ? "Reduced motion is on." :
      original() ? "Original zoom. Adjust a slider to customise it." :
      "Try scrolling, pinching or double-tapping the map above.";
  }
  function save() {
    writePreference(key,JSON.stringify({index,edits}));
    record("map","camera-tune");
  }
  function cycle(direction) {
    index=(index+direction+profiles.length)%profiles.length;
    render();
    save();
  }
  $(".sky-picker button").onclick=()=>cycle(-1);
  $(".sky-picker button:last-child").onclick=()=>cycle(1);
  inputs.forEach((input,i)=>{
    input.oninput=()=>{
      const next=values().slice();
      next[i]=input.valueAsNumber;
      edits[index]=next.every((v,j)=>v===profiles[index][1][j]) ? null : next;
      render();
    };
    input.onchange=save;
  });
  $(".camera-reset").onclick=()=>{edits[index]=null;render();save();inputs[0].focus({preventScroll:true});};
  function close(focus=false) {
    if(editor.hidden) return;
    editor.hidden=true;
    explore.removeAttribute("data-tuning");
    open.setAttribute("aria-expanded","false");
    if(focus) open.focus({preventScroll:true});
  }
  open.onclick=()=>{
    editor.hidden=false;
    explore.setAttribute("data-tuning","");
    open.setAttribute("aria-expanded","true");
    editor.scrollTop=0;
    $(".sky-picker button").focus({preventScroll:true});
  };
  $(".camera-done").onclick=()=>close(true);
  explore.addEventListener("keydown",event=>{
    if(editor.hidden || event.key!=="Escape") return;
    event.stopPropagation();
    close(true);
  },true);
  document.addEventListener("click",event=>{
    if(!editor.hidden && event.target.closest("#map .leaflet-interactive, #nav button, header button")) close();
  },true);
  reduced.addEventListener("change",()=>{finish();render();});
  render();
  return enabled=>{open.hidden=!enabled;if(!enabled) close();};
}
