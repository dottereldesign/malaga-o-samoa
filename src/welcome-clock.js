import {isRecording,record} from "./diagnostics.js";

// Only uninterrupted foreground attempts belong in startup latency distributions.
let epoch = 0;
export function interruptWelcome() { epoch++; }
document.addEventListener("visibilitychange",interruptWelcome);
window.addEventListener("pagehide",interruptWelcome);
document.addEventListener("freeze",interruptWelcome);
window.addEventListener("malaga:diagnostic-preference",interruptWelcome);

export function welcomeSpan(screen,action) {
  if (!isRecording()) return () => {};
  const current = epoch;
  const start = performance.now();
  const visible = !document.hidden;
  return (result="ok", fields={}) => {
    if (visible && current===epoch && !document.hidden) {
      record(screen,action,result,{...fields,ms:Math.round(performance.now()-start)});
    } else record(screen,action,result,fields);
  };
}
