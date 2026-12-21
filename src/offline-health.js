import {isRecording, localDiagnostics, record} from "./diagnostics.js";
import {watchGuideUpdates} from "./guide-update.js";
const unknown = state => ({state, coreReady:false, release:null, packs:{}});
function worker() {
  try { return navigator.serviceWorker?.controller; } catch { return null; }
}
function query(type, timeout, target = worker()) {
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

async function prepare(type) {
  const target = worker();
  const health = await query(type, 45000);
  // A replacement may have taken control while this request was in flight.
  if (target && target === worker()) {
    const result = health.state === "ready" ? "ok" : health.coreReady ? "stale" : "unavailable";
    record("worker","health",result,health.commit ?
      {build:health.release,release:health.commit,dirty:health.dirty} : {});
  }
  return health;
}
export const retryOfflinePacks = () => prepare("offline-retry");

export function installOfflineRecovery(settings) {
  let service;
  try { service = navigator.serviceWorker; } catch { return; }
  if (!service) return;
  const script = new URL(import.meta.env.BASE_URL + "sw.js", location.href).href;
  // An already installed update is actionable even when a fresh register()
  // cannot reach the network. The very first install has no incumbent.
  service.ready.then(registration => {
    if (registration.active?.scriptURL === script) {
      watchGuideUpdates(service, registration, settings, query);
    }
  });
  let registering = false;
  async function register() {
    if (registering) return;
    registering = true;
    try {
      await service.register(script);
      record("worker","register");
    } catch {
      record("worker","register","failed",{fault:"worker"});
    } finally {
      registering = false;
    }
  }
  if (localDiagnostics) service.addEventListener("message", ({source,data}) => {
    if (source?.scriptURL !== script || data?.type !== "offline-lifecycle") return;
    const {action,result,fault,build,release,dirty} = data;
    if (!["install","activate"].includes(action) || !["ok","failed"].includes(result)) return;
    record("worker",action,result,{build,release,dirty,...(fault ? {fault} : {})});
  });
  function backgroundRepair(type) {
    if (isRecording()) void prepare(type);
    else {
      try { worker()?.postMessage({type}); } catch { /* Controller retired. */ }
    }
  }
  const onControl = () => { if (worker()) backgroundRepair("offline-prepare"); };
  service.addEventListener("controllerchange",onControl);
  window.addEventListener("online", () => {
    if (worker()) backgroundRepair("offline-retry");
    else void register(); // First visit interrupted before an install completed.
  });
  onControl();
  if (document.readyState === "complete") void register();
  else window.addEventListener("load",register,{once:true});
}
