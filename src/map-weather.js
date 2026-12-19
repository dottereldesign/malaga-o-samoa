import {sliders,updateSlider} from "./map-sliders.js";
import {cloudSprites} from "./cloud-sprites.js";
import {icon} from "./icons.js";
import {mapContext,record} from "./diagnostics.js";
import {readPreference,writePreference} from "./preferences.js";
import {towns,forecast} from "./island-forecast.js";
import "./map-weather.css";

// One forecast, editor and pair of rainfall fields for both presenters.
// The optional GPU module consumes this snapshot without reading CSS on a frame.
export const weatherScene = {};

// Cloud cover, cloud scale, light shafts, rainfall and motion.
const presets=[
  ["trade","Trade winds",55,100,20,0,65],
  ["sun","Sunbeams",18,80,95,0,60],
  ["overcast","Overcast",5,75,0,20,75],
  ["mist","Morning mist",32,120,25,0,35],
  ["shower","Passing shower",70,100,15,40,90],
  ["rainbow","Sunshower",48,85,65,25,75],
  ["storm","Tropical squall",100,150,0,95,135],
  ["dusk","Golden sunset",65,110,90,0,45],
  ["night","Moonlight",25,85,20,0,35],
  ["clear","Clear sky",0,100,0,0,70],
];
const fields=[["Cloud cover",0,100],["Cloud size",50,180],["Sun rays",0,100],["Rain",0,100],["Motion",0,200]];
const zoomFields=[["Max size",10,50,1],["Fade starts",0,95,1],["Fully gone",5,100,1]];
const effectNames={clouds:"Clouds",rain:"Rain",sun:"Sun rays",atmosphere:"Atmosphere"};
const key="malaga-map-weather-v1";
const clamp=(n,max=100)=>Math.max(0,Math.min(max,n));

function conditions(point) {
  const {cloud,wind,rain,code}=point;
  const night=code.endsWith("_night");
  const mood=night?"night":code.includes("thunder")||rain>=3?"storm":code.includes("fog")?"mist":
    rain>0?"shower":cloud>82?"overcast":cloud<25?"sun":"trade";
  return [mood,cloud,80+cloud*.45,night?12:clamp(88-cloud),rain?clamp(12+Math.sqrt(rain)*42):0,clamp(32+wind*8,160)];
}

// Two irregular seamless sheets drift at different speeds. No per-drop
// DOM or JavaScript animation loop over the moving ocean.
function rainSheet(amount) {
  const canvas=document.createElement("canvas");
  canvas.width=512; canvas.height=384;
  const ctx=canvas.getContext("2d");
  if (!ctx) return "";
  for (let i=0;i<amount;i++) {
    const x=Math.random()*512,y=Math.random()*384;
    const length=5+Math.random()*14;
    ctx.fillStyle="rgba(233,248,255,"+(.18+Math.random()*.6)+")";
    for (const top of [y,y-384]) ctx.fillRect(x,top,.6+Math.random()*.7,length);
  }
  return canvas;
}

export function setupWeather(sky,frame,onVisibility=()=>{}) {
  const app=document.getElementById("app");
  const explore=frame.parentElement;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const layer=document.createElement("div");
  layer.className="weather-layer";
  sky.hidden=layer.hidden=true;
  layer.setAttribute("aria-hidden","true");
  layer.innerHTML=`<div class="weather-screen"><div class="sky-tone"></div><div class="sky-rays"></div><div class="sky-haze"></div>
    <div class="sky-bow"></div><div class="sky-rain"><i></i><i></i></div></div>
    <div class="sky-clouds">${"<i><span></span></i>".repeat(8)}</div>`;
  sky.append(layer);
  const open=document.createElement("button");
  open.className="weather-open";
  open.setAttribute("aria-controls","weather-editor");
  open.setAttribute("aria-expanded","false");
  open.innerHTML=icon("weather",21)+"<span>Weather</span>";
  frame.append(open);
  const editor=document.createElement("section");
  editor.id="weather-editor";
  editor.hidden=true;
  editor.setAttribute("aria-label","Map weather");
  editor.innerHTML=`<div class="wave-heading">
    <h2>${icon("weather",21)}Weather</h2>
    <button class="sky-reset">Reset</button><button class="sky-done">Done</button></div>
    <label class="sky-switch sky-master">
      <span>Weather effects</span>
      <input type="checkbox" role="switch" id="weather-enabled" aria-controls="weather-settings">
    </label>
    <div id="weather-settings" hidden>
    <div id="weather-tuning">
      <div class="sky-picker">
        <button aria-label="Previous weather">${icon("chevronLeft")}</button>
        <div aria-live="polite"><strong></strong><small translate="no"></small></div>
        <button aria-label="Next weather">${icon("chevronRight")}</button>
        <button class="sky-live" aria-pressed="false">Live</button>
      </div>
      <p class="sky-status" role="status"></p>
      <div class="sky-modes">
        <button aria-pressed="true" aria-controls="sky-choices">Effects</button>
        <button aria-pressed="false" aria-controls="sky-effects">Conditions</button>
        <button aria-pressed="false" aria-controls="sky-zoom">Cloud zoom</button>
      </div>
    </div>
    <div id="sky-choices" class="sky-choices">
      ${Object.entries(effectNames).map(([id,label])=>`<label class="sky-switch">
        <span id="weather-${id}-label">${label}</span>
        <input type="checkbox" role="switch" id="weather-${id}" aria-labelledby="weather-${id}-label"
          ${id==="atmosphere"?'aria-describedby="sky-atmosphere-hint"':""}>
        ${id==="atmosphere"?'<small id="sky-atmosphere-hint">Tint, mist and sky lighting</small>':""}
      </label>`).join("")}
    </div>
    <div id="sky-effects" hidden>${sliders(fields,"weather")}</div>
    <div id="sky-zoom" hidden>
      <p>Current zoom <strong translate="no"></strong></p>
      <small>0% is the island view. 100% is the closest zoom.</small>
      ${sliders(zoomFields,"cloud-zoom")}
      <small class="zoom-reduced">Reduced motion is on, so clouds fade without growing.</small>
    </div>
    <p class="sky-source">Forecast by <a href="https://api.met.no/weatherapi/locationforecast/2.0/documentation" target="_blank" rel="noopener">MET Norway</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></p>
    </div>`;
  explore.append(editor);
  const $=selector=>editor.querySelector(selector);
  const inputs=[...editor.querySelectorAll("#sky-effects input")];
  const zoomInputs=[...editor.querySelectorAll("#sky-zoom input")];
  const banks=layer.querySelector(".sky-clouds");
  const faces=banks.querySelectorAll("i > span");
  const screenLayer=layer.querySelector(".weather-screen");
  const rainfall=layer.querySelector(".sky-rain");
  const master=$("#weather-enabled");
  const settings=$("#weather-settings");
  const reset=$(".sky-reset");
  const modes=[...editor.querySelectorAll(".sky-modes button")];
  const readout=$("#sky-zoom strong");
  const liveButton=$(".sky-live");
  const status=$(".sky-status");
  const done=$(".sky-done");
  let saved;
  try {saved=JSON.parse(readPreference(key));} catch { /* Defaults below. */ }
  // Preserve older mixes, but wait for an explicit opt-in to weather rendering.
  master.checked=saved?.enabled===true;
  const effects={};
  for (const name of Object.keys(effectNames)) {
    const toggle=$("#weather-"+name);
    toggle.checked=effects[name]=saved?.effects?.[name]!==false;
    toggle.onchange=()=>{
      effects[name]=toggle.checked;
      changeEffects();
    };
  }
  master.onchange=()=>{
    showMode(modes[0]);
    changeEffects();
  };
  // A trip to Saved or a background tab pauses rendering. Keep the
  // three prepared images for the return flight until a real opt-out.
  const sprites=cloudSprites(banks);
  function syncSprites() {
    if (!master.checked || !effects.clouds || document.documentElement.dataset.mapActive==="gpu") sprites(null);
    else if (weatherScene.cloud) sprites(weatherScene.mood);
  }
  const overcast=presets.findIndex(p=>p[0]==="overcast");
  const selected=presets.findIndex(p=>p[0]===saved?.scene);
  let index=selected<0 ? overcast : selected;
  let live=saved?.live!==false;
  const edits={};
  // Start with the chosen visual mix. Live Reset still releases the
  // overrides so the forecast can drive all five sliders again.
  if (!saved) edits.live=presets[overcast].slice(2);
  for (const [id] of [...presets,["live"]]) {
    const values=saved?.edits?.[id];
    if(Array.isArray(values) && values.length===5 && values.every((n,i)=>n===null ||
      (Number.isFinite(n)&&n>=fields[i][1]&&n<=fields[i][2]))) edits[id]=values;
  }
  // Cloud zoom applies to all weather scenes, including live forecasts.
  let custom=saved?.cloudZoom;
  if (!Array.isArray(custom) || custom.length!==3 || !zoomFields.every(([,min,max],i)=>
    Number.isInteger(custom[i]) && custom[i]>=min && custom[i]<=max) || custom[2]-custom[1]<5) custom=null;
  const save=()=>writePreference(key,JSON.stringify({enabled:master.checked,effects,scene:presets[index][0],live,edits,cloudZoom:custom}));
  let depth=0,range=1;
  let lastOpacity,lastScale;
  // Preserve the original 1.9 zoom-level fade until a custom interval is set.
  const zoomValues=()=>custom || [26,0,Math.min(100,190/range)];
  function updateZoom(distance,span,zoom) {
    weatherScene.islandZoom=zoom-distance;
    const changed=range!==span;
    range=span;
    depth=clamp(100*distance/range);
    if (!weatherScene.cloud && (editor.hidden || $("#sky-zoom").hidden)) return;
    if(changed) renderZoom();
    applyFade();
  }
  function applyFade() {
    const [,start,end]=zoomValues();
    const t=clamp((depth-start)/(end-start),1);
    Object.assign(weatherScene,{depth,range,start,end});
    const fade=1-t*t*(3-2*t);
    if (weatherScene.cloud) {
      // Write compositable properties directly. An inherited variable here
      // forces the browser to restyle every cloud on each flight frame.
      const opacity=fade*Math.min(1,.24+weatherScene.cloud/100);
      const scale=reduced.matches ? "" : 1+(1-fade)*weatherScene.growth;
      if (lastOpacity!==opacity) {
        if ((lastOpacity===0)!==(opacity===0)) banks.toggleAttribute("data-faded",opacity===0);
        banks.style.opacity=opacity;
        lastOpacity=opacity;
      }
      if (lastScale!==scale) {
        for (const face of faces) face.style.scale=scale;
        lastScale=scale;
      }
    }
    if (!editor.hidden && !$("#sky-zoom").hidden) showDepth();
  }
  function showDepth() {
    const value=Math.round(depth)+"%";
    if (readout.textContent!==value) readout.textContent=value;
  }
  function renderZoom() {
    const [size,start,end]=zoomValues();
    weatherScene.growth=(size-10)/10;
    zoomInputs[0].disabled=reduced.matches;
    $(".zoom-reduced").hidden=!reduced.matches;
    updateSlider(zoomInputs[0],size,(size/10).toFixed(1)+"×");
    updateSlider(zoomInputs[1],start);
    updateSlider(zoomInputs[2],Math.round(end));
    showDepth();
  }
  zoomInputs.forEach((input,i)=>{
    input.oninput=()=>{
      custom=zoomValues().map(Math.round);
      custom[i]=input.valueAsNumber;
      if(i===1) custom[2]=Math.max(custom[2],custom[1]+5);
      if(i===2) custom[1]=Math.min(custom[1],custom[2]-5);
      render();
    };
    input.onchange=saveTuning;
  });
  function showMode(button) {
    for (const mode of modes) {
      mode.setAttribute("aria-pressed",String(mode===button));
      $("#"+mode.getAttribute("aria-controls")).hidden=mode!==button;
    }
    reset.hidden=button===modes[0];
    reset.disabled=button===modes[2] ? !custom : !edits[id()];
    if(button===modes[2]) renderZoom();
  }
  for (const button of modes) button.onclick=()=>showMode(button);
  const id=()=>live?"live":presets[index][0];
  function saveTuning(){
    save();
    record("map","weather-tune");
  }
  const town=()=>towns[frame.querySelector("#islands [aria-pressed=true]")?.dataset.island] || towns.Upolu;
  let point,loading=false,active,enabled,visibility,request=0,timer,rainSheets,lastTown;
  const hasEffects=()=>master.checked && Object.values(effects).some(Boolean);
  const visible=()=>active && hasEffects() && !explore.hidden && !document.hidden && !app.hasAttribute("data-intro");

  function changeEffects() {
    if (!syncVisibility()) render();
    saveTuning();
  }
  function syncVisibility() {
    const next=visible();
    if (next===enabled) return false;
    enabled=next;
    refresh();
    return true;
  }
  function updateRain(rain) {
    if (rain && !rainSheets) {
      const drops=rainSheet(225),spray=rainSheet(390);
      if (drops && spray) {
        rainSheets=[drops,spray];
        rainfall.style.setProperty("--drops","url("+drops.toDataURL()+")");
        rainfall.style.setProperty("--spray","url("+spray.toDataURL()+")");
      }
    } else if (rainSheets && (!master.checked || !effects.rain)) {
      // Keep the fields when temporarily away from the map, release on opt-out.
      rainSheets=undefined;
      rainfall.style.removeProperty("--drops");
      rainfall.style.removeProperty("--spray");
    }
    rainfall.hidden=!rain;
  }
  function render() {
    if (active===undefined) return;
    const [mood,...base]=live && point ? conditions(point) : [presets[index][0],...presets[index].slice(2)];
    // In Live, only override the particular sliders the visitor has touched.
    const values=base.map((v,i)=>edits[id()]?.[i] ?? Math.round(v/5)*5);
    // Muting is separate from editing a scene. Both renderers use this same mix.
    const cloud=enabled && effects.clouds ? values[0] : 0;
    const size=values[1];
    const sun=enabled && effects.sun ? values[2] : 0;
    const rain=enabled && effects.rain ? values[3] : 0;
    const speed=enabled ? values[4] : 0;
    const atmosphere=enabled && effects.atmosphere;
    const tone=atmosphere && (!!rain || ["overcast","dusk","night"].includes(mood));
    const haze=atmosphere && ["night","mist","storm"].includes(mood);
    const bow=atmosphere && mood==="rainbow" && !!sun;
    const screen=!!(tone || haze || bow || rain || sun);
    const clouds=!!cloud;
    mapContext(enabled ? {mood,live,sky:[cloud,size,sun,rain,speed,...zoomValues().map(Math.round)]}
      : {mood:"off",live:false,sky:undefined});
    settings.hidden=!master.checked;
    $("#weather-tuning").hidden=!hasEffects();
    $(".sky-source").hidden=!live || !hasEffects();
    modes[2].disabled=!effects.clouds;
    open.toggleAttribute("data-custom",enabled);
    sky.hidden=layer.hidden=!screen && !clouds;
    screenLayer.hidden=!screen;
    banks.hidden=!clouds;
    // The fifth bank only appears in heavy cloud cover.
    banks.children[4].hidden=cloud<=56;
    layer.querySelector(".sky-tone").hidden=!tone;
    layer.querySelector(".sky-haze").hidden=!haze;
    layer.querySelector(".sky-bow").hidden=!bow;
    layer.querySelector(".sky-rays").hidden=!sun;
    updateRain(rain);
    layer.dataset.mood=enabled ? mood : "off";
    layer.style.setProperty("--cover",cloud/100);
    layer.style.setProperty("--cloud-size",size/100);
    layer.style.setProperty("--light",sun/100);
    layer.style.setProperty("--rain",rain/100);
    layer.style.setProperty("--speed",Math.max(speed,1)/100);
    layer.toggleAttribute("data-still",!speed);
    Object.assign(weatherScene,{layer,enabled,screen,atmosphere,mood,cloud,size,sun,rain,speed,
      rainSheets:rain ? rainSheets : undefined,reduced:reduced.matches});
    if (enabled) {
      renderZoom();
      applyFade();
    }
    syncSprites();
    const wasEnabled=visibility?.enabled;
    if (!visibility || wasEnabled!==enabled || visibility.clouds!==clouds || visibility.screen!==screen) {
      visibility={enabled,clouds,screen};
      onVisibility(visibility);
    }
    if (enabled || wasEnabled) window.dispatchEvent(new Event("malaga:weather-frame"));
    if (!enabled) return;
    const scene=live && point ? presets.find(p=>p[0]===mood) : presets[index];
    $(".sky-picker strong").textContent=scene[1];
    $(".sky-picker small").textContent=live ? town().name : String(index+1).padStart(2,"0")+" / "+presets.length;
    status.hidden=!live;
    if (live) {
      const hour=point && new Date(point.time).toLocaleTimeString("en-NZ",{timeZone:"Pacific/Apia",hour:"2-digit",minute:"2-digit",hour12:false});
      status.textContent=loading?"Checking island forecast…":point?
        (point.cached?"Cached · ":"")+hour+" · "+Math.round(point.temp)+"°C · "+point.rain+" mm/h · "+Math.round(point.wind*3.6)+" km/h":
        "Forecast unavailable. Showing preview.";
    }
    liveButton.setAttribute("aria-pressed",String(live));
    reset.disabled=$("#sky-zoom").hidden ? !edits[id()] : !custom;
    const available=[effects.clouds,effects.clouds,effects.sun,effects.rain,!reduced.matches];
    inputs.forEach((input,i)=>{
      input.disabled=!available[i];
      updateSlider(input,values[i]);
    });
  }
  async function refresh() {
    clearTimeout(timer);
    const token=++request;
    loading=enabled && live;
    if (loading) {
      point=null;
      lastTown=town();
      islandObserver.observe(islands,{subtree:true,attributes:true,attributeFilter:["aria-pressed"]});
    } else islandObserver.disconnect();
    render();
    if (!loading) return;
    const started=performance.now();
    const result=await forecast(lastTown);
    if(token!==request || !visible()) return;
    point=result;
    loading=false;
    render();
    record("map",result?.cached || result?.reused?"forecast-cache":"forecast",
      result ? result.cached?"stale":"ok" : navigator.onLine?"unavailable":"offline",
      {ms:Math.round(performance.now()-started),...(!result?{fault:"network"}:{})});
    timer=setTimeout(refresh,result?Math.max(30000,result.time+3600000-Date.now()):600000);
  }
  function select(step) {
    if(live && point) index=presets.findIndex(p=>p[0]===conditions(point)[0]);
    index=(index+step+presets.length)%presets.length;
    live=false;
    save(); refresh();
    record("map","weather-scene");
  }
  $(".sky-picker button").onclick=()=>select(-1);
  $(".sky-picker button:nth-child(3)").onclick=()=>select(1);
  liveButton.onclick=()=>{ live=!live; save(); refresh(); record("map","weather-scene"); };
  inputs.forEach((input,i)=>{
    input.oninput=()=>{
      const overrides=edits[id()] ??= fields.map(()=>null);
      overrides[i]=input.valueAsNumber;
      render();
    };
    input.onchange=saveTuning;
  });
  reset.onclick=()=>{
    const conditionsVisible=$("#sky-zoom").hidden;
    if(conditionsVisible) delete edits[id()];
    else custom=null;
    render();
    saveTuning();
    const target=(conditionsVisible?inputs:zoomInputs).find(input=>!input.disabled);
    (target || master).focus({preventScroll:true});
  };
  function close(focus=false) {
    if(editor.hidden) return;
    editor.hidden=true;
    explore.removeAttribute("data-tuning");
    open.setAttribute("aria-expanded","false");
    if(focus) open.focus({preventScroll:true});
  }
  open.onclick=()=>{
    editor.hidden=false;
    showMode(modes[0]);
    explore.setAttribute("data-tuning","");
    open.setAttribute("aria-expanded","true");
    editor.scrollTop=0;
    showDepth();
    master.focus({preventScroll:true});
  };
  done.onclick=()=>close(true);
  explore.addEventListener("keydown",event=>{
    if(editor.hidden || event.key!=="Escape") return;
    event.stopPropagation();
    close(true);
  },true);
  document.addEventListener("click",event=>{
    if(!editor.hidden && event.target.closest("#map .leaflet-interactive, #nav button, header button")) close();
  },true);
  const refreshLive=()=>{if (enabled && live) refresh();};
  const islands=frame.querySelector("#islands");
  const islandObserver=new MutationObserver(()=>{
    if (town()!==lastTown) refreshLive();
  });
  const observer=new MutationObserver(()=>{
    if (explore.hidden || app.hasAttribute("data-intro")) close();
    syncVisibility();
  });
  observer.observe(explore,{attributes:true,attributeFilter:["hidden"]});
  observer.observe(app,{attributes:true,attributeFilter:["data-intro"]});
  document.addEventListener("visibilitychange",syncVisibility);
  window.addEventListener("online",refreshLive);
  window.addEventListener("offline",refreshLive);
  reduced.addEventListener("change",()=>{if (enabled) render();});
  function setActive(value) {
    active=value;
    open.hidden=!active;
    if (!active) close();
    syncVisibility();
  }
  return {setActive,updateZoom,syncSprites,get enabled(){return !!enabled;}};
}
