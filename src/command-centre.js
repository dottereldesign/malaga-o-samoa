import {flush, setEnabled, status} from "./diagnostic-client.js";
import {record} from "./diagnostics.js";
import {offlineHealth, retryOfflinePacks} from "./offline-health.js";
import "./command-centre.css";

export function openCentre(body, back) {
  body.innerHTML = `<section class="command-centre">
    <header><button class="secondary" data-return>Back to Settings</button>
      <h2 id="dialog-title" tabindex="-1">Command centre</h2>
      <p>Local diagnostics on this computer · last 24 hours<br>Build <code>${__GUIDE_RELEASE__}</code></p>
      <a class="primary" data-dashboard target="_blank" rel="noopener">Open performance dashboard</a></header>
    <section><h3>This device</h3><label class="sound-row">Record local diagnostics<input type="checkbox" data-enabled disabled></label>
      <p data-queue role="status"></p><button class="secondary" data-refresh>Refresh</button></section>
    <section><h3>Offline guide</h3><p data-offline></p><ul data-packs></ul>
      <button class="secondary" data-retry disabled>Retry offline downloads</button></section>
    <section><h3>Incident report</h3><button class="secondary" data-report disabled>Create incident code</button><p data-code role="status"></p></section>
    <section><h3>Recent activity</h3><ol data-events></ol><p data-empty>There are no recent events in this tab.</p></section></section>`;
  const root = body.firstElementChild;
  const get = selector => root.querySelector(selector);
  get("[data-dashboard]").href = import.meta.env.BASE_URL + "__diagnostics/command";
  const listeners = new AbortController();
  root.closest("dialog").addEventListener("close", () => listeners.abort(), {once:true, signal:listeners.signal});
  get("[data-return]").onclick = () => { listeners.abort(); back(); };
  get("h2").focus();
  let revision = 0;
  const live = () => root.isConnected && root.closest("dialog")?.open;
  function items(selector, lines) {
    get(selector).replaceChildren(...lines.map(line => {
      const li = document.createElement("li");
      li.textContent = line;
      return li;
    }));
  }
  async function render() {
    const current = ++revision;
    const [device, offline] = await Promise.all([status(), offlineHealth()]);
    if (!live() || current !== revision) return;
    get("[data-enabled]").checked = device.enabled;
    get("[data-enabled]").disabled = false;
    get("[data-report]").disabled = !device.enabled;
    if (!device.enabled) get("[data-code]").textContent = "";
    const delivery = device.budgetUnavailable ? "Delivery paused while device storage is unavailable"
      : device.nextDelivery > Date.now() ? "Daily limit reached · Delivery resumes " + new Date(device.nextDelivery).toLocaleString()
      : device.failures ? "Waiting to retry" : device.lastSync
      ? "Last delivered " + new Date(device.lastSync).toLocaleTimeString()
      : "Awaiting first delivery";
    get("[data-queue]").textContent = device.enabled
      ? `${device.queued} queued · ${device.dropped} dropped · ${delivery}` : "Local recording paused";
    const states = {ready:"Available offline", partial:"Download incomplete", unsupported:"Offline storage unsupported",
      uncontrolled:"Waiting for the offline guide", unavailable:"Offline status unavailable"};
    get("[data-offline]").textContent = states[offline?.state] || states.unavailable;
    get("[data-retry]").disabled = !["partial", "unavailable"].includes(offline?.state);
    items("[data-packs]", Object.entries(offline?.packs || {}).map(([name, pack]) => {
      const size = Number.isFinite(pack.bytes) && Number.isFinite(pack.cachedBytes)
        ? ` · ${(pack.cachedBytes / 1e6).toFixed(2)}/${(pack.bytes / 1e6).toFixed(2)} MB` : "";
      return `${name} · ${pack.cached}/${pack.total}${size}`;
    }));
    items("[data-events]", device.recent.slice(0, 12).map(e =>
      `${new Date(e.at).toLocaleTimeString()} · ${e.screen} / ${e.action} · ${e.result}${e.ms === undefined ? "" : " · " + e.ms + " ms"}`));
    get("[data-empty]").hidden = device.recent.length > 0;
  }
  async function update(action) {
    try { await action(); if (live()) await render(); }
    catch { if (live()) get("[data-queue]").textContent = "Diagnostics unavailable. Refresh to try again."; }
  }
  get("[data-refresh]").onclick = () => update(flush);
  get("[data-retry]").onclick = e => { e.currentTarget.disabled = true; void update(retryOfflinePacks); };
  get("[data-enabled]").onchange = e => {
    const checked = e.target.checked;
    e.target.disabled = true;
    void update(() => setEnabled(checked));
  };
  get("[data-report]").onclick = () => {
    const incident = crypto.randomUUID();
    record("diagnostics", "incident", "ok", {incident});
    get("[data-code]").textContent = "Incident code · " + incident;
    void update(flush);
  };
  window.addEventListener("malaga:diagnostic-preference", () => void update(async () => {}), {signal:listeners.signal});
  record("diagnostics", "open");
  void update(async () => {});
}
