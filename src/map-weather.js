import {icon} from "./icons.js";
import {readPreference,writePreference} from "./preferences.js";
import {towns,forecast} from "./island-forecast.js";
import "./map-weather.css";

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
  return "url("+canvas.toDataURL()+")";
}

export function setupWeather(sky,frame) {
  const explore=frame.parentElement;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const layer=document.createElement("div");
  layer.className="weather-layer";
  layer.setAttribute("aria-hidden","true");
  layer.innerHTML=`<div class="weather-screen"><div class="sky-tone"></div><div class="sky-rays"></div><div class="sky-haze"></div>
    <div class="sky-bow"></div><div class="sky-rain"><i></i><i></i></div></div>
    <div class="sky-clouds"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>`;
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
    <div class="sky-picker">
      <button aria-label="Previous weather">${icon("chevronLeft")}</button>
      <div aria-live="polite"><strong></strong><small translate="no"></small></div>
      <button aria-label="Next weather">${icon("chevronRight")}</button>
      <button class="sky-live" aria-pressed="false">Live</button>
    </div>
    <p class="sky-status" role="status"></p>
    ${fields.map(([label,min,max],i)=>`<div class="wave-row"><label for="weather-${i}">${label}</label>
      <input type="range" id="weather-${i}" min="${min}" max="${max}" step="5"><span translate="no" aria-hidden="true"></span></div>`).join("")}
    <p class="sky-source">Forecast by <a href="https://api.met.no/weatherapi/locationforecast/2.0/documentation" target="_blank" rel="noopener">MET Norway</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></p>`;
  explore.append(editor);
  const $=selector=>editor.querySelector(selector);
  const inputs=[...editor.querySelectorAll("input")];
  const liveButton=$(".sky-live");
  const status=$(".sky-status");
  const done=$(".sky-done");
  let saved;
  try {saved=JSON.parse(readPreference(key));} catch { /* Defaults below. */ }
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
  const save=()=>writePreference(key,JSON.stringify({scene:presets[index][0],live,edits}));
  const id=()=>live?"live":presets[index][0];
  const town=()=>towns[frame.querySelector("#islands [aria-pressed=true]")?.dataset.island] || towns.Upolu;
  let point,loading=false,enabled,request=0,timer,rainReady=false;
  const visible=()=>enabled && !explore.hidden && !document.hidden && !document.querySelector("#app[data-intro]");
  function render() {
    const [mood,...base]=live && point ? conditions(point) : [presets[index][0],...presets[index].slice(2)];
    // In Live, only override the particular sliders the visitor has touched.
    const values=base.map((v,i)=>edits[id()]?.[i] ?? Math.round(v/5)*5);
    const [cloud,size,sun,rain,speed]=values;
    layer.dataset.mood=mood;
    layer.style.setProperty("--cover",cloud/100);
    layer.style.setProperty("--cloud-size",size/100);
    layer.style.setProperty("--light",sun/100);
    layer.style.setProperty("--rain",rain/100);
    layer.style.setProperty("--speed",Math.max(speed,1)/100);
    layer.toggleAttribute("data-still",!speed);
    if (rain && !rainReady) {
      layer.style.setProperty("--drops",rainSheet(225));
      layer.style.setProperty("--spray",rainSheet(390));
      rainReady=true;
    }
    layer.querySelector(".sky-rain").hidden=!rain;
    layer.querySelector(".sky-clouds").hidden=enabled && !cloud;
    layer.querySelector(".sky-rays").hidden=!sun;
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
    open.toggleAttribute("data-custom",live);
    $(".sky-reset").disabled=!edits[id()];
    inputs.forEach((input,i)=>{
      const v=values[i];
      input.disabled=(i===4 && reduced.matches);
      if(input.valueAsNumber!==v) input.value=v;
      if(input.getAttribute("aria-valuetext")===v+"%") return;
      input.style.setProperty("--filled",100*(v-input.min)/(input.max-input.min)+"%");
      input.setAttribute("aria-valuetext",v+"%");
      input.nextElementSibling.textContent=v+"%";
    });
  }
  async function refresh() {
    clearTimeout(timer);
    const token=++request;
    if (!visible() || !live) return;
    loading=true;
    point=null;
    render();
    const result=await forecast(town());
    if(token!==request) return;
    point=result;
    loading=false;
    render();
    timer=setTimeout(refresh,result?Math.max(30000,result.time+3600000-Date.now()):600000);
  }
  function select(step) {
    if(live && point) index=presets.findIndex(p=>p[0]===conditions(point)[0]);
    index=(index+step+presets.length)%presets.length;
    live=false;
    save(); refresh(); render();
  }
  $(".sky-picker button").onclick=()=>select(-1);
  $(".sky-picker button:nth-child(3)").onclick=()=>select(1);
  liveButton.onclick=()=>{ live=!live; save(); refresh(); render(); };
  inputs.forEach((input,i)=>{
    input.oninput=()=>{
      const overrides=edits[id()] ??= fields.map(()=>null);
      overrides[i]=input.valueAsNumber;
      render();
    };
    input.onchange=save;
  });
  $(".sky-reset").onclick=()=>{delete edits[id()];save();render();inputs[0].focus({preventScroll:true});};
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
  done.onclick=()=>close(true);
  explore.addEventListener("keydown",event=>{
    if(editor.hidden || event.key!=="Escape") return;
    event.stopPropagation();
    close(true);
  },true);
  document.addEventListener("click",event=>{
    if(!editor.hidden && event.target.closest("#map .leaflet-interactive, #nav button, header button")) close();
  },true);
  let lastTown=town();
  new MutationObserver(()=>{
    if(town()!==lastTown) {lastTown=town();refresh();}
  }).observe(frame.querySelector("#islands"),{subtree:true,attributes:true,attributeFilter:["aria-pressed"]});
  const observer=new MutationObserver(refresh);
  observer.observe(explore,{attributes:true,attributeFilter:["hidden"]});
  observer.observe(document.getElementById("app"),{attributes:true,attributeFilter:["data-intro"]});
  document.addEventListener("visibilitychange",refresh);
  window.addEventListener("online",refresh);
  window.addEventListener("offline",refresh);
  reduced.addEventListener("change",render);
  return active=>{
    if(enabled===active) return;
    enabled=active;
    layer.querySelector(".weather-screen").hidden=open.hidden=!active;
    if (!active) close();
    render();
    refresh();
  };
}
