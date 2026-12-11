import {isRecording, record} from "./diagnostics.js";
const unknown = state => ({state, coreReady:false, release:null, packs:{}});
function worker() {
  try { return navigator.serviceWorker?.controller; } catch { return null; }
}
function query(type, timeout) {
  const target = worker();
  if (!target) return Promise.resolve(unknown("serviceWorker" in navigator ? "uncontrolled" : "unsupported"));
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const finish = value => { clearTimeout(timer); channel.port1.close(); resolve(value); };
    const timer = setTimeout(() => finish(unknown("unavailable")), timeout);
    channel.port1.onmessage = event => finish(event.data);
    try { target.postMessage({type}, [channel.port2]); }
    catch { finish(unknown("unavailable")); }
  });
}
export const offlineHealth = () => query("offline-health", 1800);
export const retryOfflinePacks = () => query("offline-retry", 45000);
export function installOfflineRecovery() {
  try {
    if (!navigator.serviceWorker) return;
    const prepare = () => {
      if (!worker()) return;
      if (!isRecording()) { worker().postMessage({type:"offline-prepare"}); return; }
      query("offline-prepare", 45000).then(health => record("worker","health",
        health.state === "ready" ? "ok" : health.coreReady ? "stale" : "unavailable"));
    };
    navigator.serviceWorker.addEventListener("controllerchange", prepare);
    window.addEventListener("online", () => worker()?.postMessage({type:"offline-retry"}));
    prepare();
  } catch { /* The guide remains usable when service workers are disabled. */ }
}
