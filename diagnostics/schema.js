export const screens = "boot welcome onboarding map handbook saved menu settings membership search directory trip-tools currency radio diagnostics worker".split(" ");
export const actions = "boot open input transition render frame error resource save remove reorder install activate sync retry drop incident health vitals play ready select search filter zoom pan locate language fetch commit upgrade flag-prepare flag-paint radio-reveal continue-ready logo-tap audio-progress audio-ready cluster island card-open card-close saved-focus dock camera-input camera-touch camera-wheel camera-key camera-retarget".split(" ");
const options = {
  screen: screens, action: actions,
  result: "ok failed cancelled denied timeout offline dropped unavailable stale".split(" "),
  style: ["kingdom","watercolour","golden-hour","studio"],
  metric: "duration frame_p95 lcp inp cls count queue_age".split(" "),
  engine: ["chromium","webkit","gecko","other"], motion: ["full","reduced"],
  fault: "runtime promise asset storage quota network worker audio audio-start audio-provider unknown".split(" "),
};
export const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const bundleName = /^[a-z][a-zA-Z0-9.-]{0,47}-[\w-]{8}\.js$/;
const allowed = new Set(["bundle","line","column","id","session","release","at","ms","sample","value","incident",...Object.keys(options)]);
export const day = 86_400_000;
export function validEvent(e, now = Date.now()) {
  if (!e || typeof e !== "object" || Object.keys(e).some(k => !allowed.has(k))) return false;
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
