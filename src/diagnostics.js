// Public builds can be previewed locally. The diagnostic client runs only on loopback.
export const localDiagnostics = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
export const recordingKey = "malaga-local-diagnostics";
let recording = localDiagnostics;
try { if (recording) recording = localStorage.getItem(recordingKey) !== "off"; } catch {}
export const isRecording = () => recording;
export function setRecording(value) {
  recording = localDiagnostics && value;
  if (!recording) early.length = 0;
}
let receiver;
const early = [];
let mapState = {};
export function mapContext(fields) {
  if (!localDiagnostics) return;
  for(const [key,value] of Object.entries(fields)) {
    if (value===undefined) delete mapState[key];
    else mapState[key]=value;
  }
}
export function mapSnapshot() {
  const {style,...scene}=mapState;
  return style ? {style,scene} : {};
}
export function diagnosticScreen() {
  // The shared dialog keeps its contents mounted after close. They describe
  // the foreground only while it is open. Avoid forcing a layout to check.
  const dialog = document.getElementById("dialog");
  if (dialog?.open) {
    if (dialog.querySelector(".stay-list")) return "directory";
    if (dialog.querySelector(".command-centre")) return "diagnostics";
    if (dialog.querySelector("[data-plan-summary]")) return "membership";
    if (dialog.querySelector("#query")) return "search";
  }
  if (document.querySelector("#portrait-loader")) return "welcome";
  if (document.querySelector("#tour:not([hidden])")) return "onboarding";
  if (document.querySelector("#menu-sheet.open")) return "menu";
  const settings = document.querySelector("#page:not([hidden]) .settings-panel");
  if (settings) return settings.querySelector("#membership-preview:not([hidden])") ? "membership" : "settings";
  if (document.querySelector("#page:not([hidden]) .laumei")) return "game";
  if (document.querySelector("#page:not([hidden]) .trip-tool")) return "trip-tools";
  if (document.querySelector("#page:not([hidden]) .fx-card")) return "currency";
  const button = document.querySelector("#nav [aria-current]");
  return ({Map:"map", Handbook:"handbook", Saved:"saved"})[button?.dataset.tab] || "directory";
}
export function record(screen, action, result = "ok", fields = {}) {
  if (!recording) return;
  try {
    const event = {screen, action, result, at: Date.now(), ...(screen==="map"?mapSnapshot():{}), ...fields};
    if (receiver) receiver(event);
    else if (early.length < 32) early.push(event);
  } catch { /* Diagnostics are independent of the interaction. */ }
}
export function span(screen, action) {
  if (!recording) return () => {};
  const start = performance.now();
  return (result = "ok", fields = {}) => {
    record(screen, action, result, {
      ...fields, ms: Math.round(performance.now() - start),
    });
  };
}
export function startDiagnostics() {
  if (!localDiagnostics) return;
  clearTimeout(window.__guideBootTimeout);
  const faults = window.__guideFaults || [];
  const report = (screen,detail) => record(screen, detail.asset ? "resource" : "error", "failed", detail);
  for (const detail of faults.splice(0)) report("boot", detail);
  window.__guideFault = detail => { if (recording) report(diagnosticScreen(), detail); };
  record("boot", "ready", "ok", {ms:Math.round(performance.now())});
  function connect() {
    if (!recording || receiver) return;
    import("./diagnostic-client.js").then(module => {
      receiver = module.receive;
      early.splice(0).forEach(receiver);
      module.observe();
    }).catch(() => {});
  }
  window.addEventListener("storage", event => {
    if (event.key === recordingKey || event.key === null) {
      setRecording(event.newValue !== "off");
      connect();
    }
  });
  window.addEventListener("malaga:diagnostic-preference", connect);
  connect();
}
