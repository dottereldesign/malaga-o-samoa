export const screens = "boot welcome onboarding map handbook saved menu settings membership search directory trip-tools game currency radio diagnostics worker".split(" ");
export const actions = "boot open input transition render frame error resource save remove reorder install activate sync retry drop incident health vitals play ready select search filter zoom pan locate language fetch commit upgrade flag-prepare flag-paint radio-reveal continue-ready logo-tap audio-progress audio-ready cluster island card-open card-close saved-focus dock camera-input camera-touch camera-wheel camera-key camera-retarget".split(" ");
actions.push(..."long-task idle-frames wave-frames wave-ready wave-scale wave-context wave-tune weather-tune weather-scene forecast forecast-cache ocean-load land-load style-change preview card-tab".split(" "));
actions.push("pipeline","saved-flight","saved-response","locate-response","locate-flight","camera-tune","register","pulse-prepare","pulse-play","guide-ready","audio-cue","audio-clock","audio-interrupt");
const options = {
  screen: screens, action: actions,
  result: "ok failed cancelled denied timeout offline dropped unavailable stale".split(" "),
  style: ["kingdom","watercolour","golden-hour","studio"],
  metric: "duration frame_p95 lcp inp cls count queue_age pixels".split(" "),
  engine: ["chromium","webkit","gecko","other"], motion: ["full","reduced"],
  fault: "runtime promise asset storage quota network worker audio audio-start audio-provider audio-decode audio-network audio-format audio-blocked audio-stalled unknown webgl shader texture".split(" "),
  asset: ["image","script","link","audio","source","other"],
  dirty: [true,false], online: [true,false], controlled: [true,false],
};
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const vector=(values,maxima)=>Array.isArray(values)&&values.length===maxima.length&&values.every((n,i)=>integer(n,0,maxima[i]));
const sceneChecks={
  pipeline:v=>["classic","gpu"].includes(v),
  requested:v=>["classic","gpu"].includes(v),
  resources:v=>vector(v,[100000000,100000000,100000000,1000000,1048576]),
  mix:v=>vector(v,[30,20,40]),
  camera:v=>vector(v,[5,250,150,750,100]),
  waves:v=>vector(v,[200,200,200,200,200]),
  sky:v=>vector(v,[100,180,100,100,200,50,95,100]),
  mood:v=>["off","trade","sun","overcast","mist","shower","rainbow","storm","dusk","night","clear"].includes(v),
  live:v=>typeof v==="boolean",
  preview:v=>typeof v==="boolean",
  renderer:v=>["tiles","still","loading","webgl","fallback","paused"].includes(v),
  zoom:v=>integer(v,0,110),
};
export const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const bundleName = /^[a-z][a-zA-Z0-9.-]{0,47}-[\w-]{8}\.js$/;
const allowed = new Set(["build","scene","frames","late","worst","bundle","line","column","id","session","release","at","ms","sample","value","incident",...Object.keys(options)]);
export const day = 86_400_000;
export function validEvent(e, now = Date.now()) {
  if (!e || typeof e !== "object" || Object.keys(e).some(k => !allowed.has(k))) return false;
  if ("build" in e && (typeof e.build!=="string" || !/^[a-f0-9]{16}$/.test(e.build))) return false;
  if ("scene" in e && (e.screen!=="map" || !e.scene || typeof e.scene!=="object" || Array.isArray(e.scene) ||
      Object.entries(e.scene).some(([k,v])=>!Object.hasOwn(sceneChecks,k)||!sceneChecks[k](v)))) return false;
  if (["frames","late","worst"].some(k=>k in e) && !(e.metric==="frame_p95" && integer(e.frames,1,100000) &&
      integer(e.late,0,e.frames) && integer(e.worst,0,day))) return false;
  if ([e.id,e.session,...(e.incident === undefined ? [] : [e.incident])].some(id => typeof id !== "string" || !uuid.test(id))) return false;
  if (["bundle","line","column"].some(k => k in e) && (e.fault !== "runtime" || e.result !== "failed" ||
      typeof e.bundle !== "string" || !bundleName.test(e.bundle) ||
      ![e.line,e.column].every(n => Number.isSafeInteger(n) && n >= 1 && n <= 10000000))) return false;
  if (typeof e.release !== "string" || !/^(local|[a-f0-9]{7,40})$/.test(e.release)) return false;
  if (!Number.isSafeInteger(e.at) || e.at < now-day || e.at > now+60000) return false;
  if (!["screen","action","result"].every(k => options[k].includes(e[k]))) return false;
  if (Object.entries(options).some(([k,values]) => e[k] !== undefined && !values.includes(e[k]))) return false;
  for (const k of ["ms","value","sample"]) if (k in e && (!Number.isFinite(e[k]) || e[k] < 0 || e[k] > (k==="sample"?1:day))) return false;
  return (!("sample" in e) || e.sample > 0) && (("metric" in e) === ("value" in e));
}
