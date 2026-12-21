import {record} from "./diagnostics.js";

// Only the document that received the tap may reload. A controllerchange
// by itself also occurs on first install and when a different tab updates.
function takeControl(service, target, release) {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => finish(false), 12000);
    function finish(ok) {
      clearTimeout(timer);
      channel.port1.close();
      service.removeEventListener("controllerchange", changed);
      target.removeEventListener("statechange", changed);
      resolve(ok);
    }
    function changed() {
      if (target.state === "redundant") finish(false);
      else if (target.state === "activated" && target === service.controller) finish(true);
    }
    service.addEventListener("controllerchange", changed);
    target.addEventListener("statechange", changed);
    channel.port1.onmessage = () => finish(false);
    if (target.state === "installed") {
      try { target.postMessage({type:"offline-activate", release}, [channel.port2]); }
      catch { finish(false); }
    } else changed();
  });
}

export function watchGuideUpdates(service, registration, settings, query) {
  const current = document.querySelector('meta[name="guide-build"]').content;
  const banner = document.getElementById("guide-update");
  const gear = document.getElementById("settings");
  const row = banner.cloneNode(true);
  row.removeAttribute("id");
  row.querySelector("[data-update-later]").remove();
  settings.prepend(row);
  const later = banner.querySelector("[data-update-later]");
  let offer, deferred, applying = false, sequence = 0;
  let lastCheck = Date.now();

  function render(note = "") {
    const postponed = !!offer && deferred === offer.release;
    banner.hidden = !offer || postponed;
    row.hidden = !offer;
    gear.toggleAttribute("data-update", postponed);
    if (postponed) gear.setAttribute("aria-description", "Update available");
    else gear.removeAttribute("aria-description");
    later.disabled = applying;
    for (const panel of [banner, row]) {
      const button = panel.querySelector("[data-update-apply]");
      button.disabled = applying;
      button.textContent = applying ? "Updating…" : "Update";
      panel.querySelector("small").textContent = note || "Reloads this tab.";
    }
  }

  // Also check the active build. A background tab may have missed an
  // entire installation and activation while the phone was asleep.
  async function inspect() {
    if (applying) return;
    const id = ++sequence;
    const target = registration.waiting || service.controller;
    if (!target) return;
    let info = await query("offline-health", 4000, target);
    if (info.state === "partial" && !info.coreReady && navigator.onLine &&
        target === registration.waiting && target !== offer?.target) {
      info = await query("offline-retry", 45000, target);
    }
    if (id !== sequence || applying || target !== (registration.waiting || service.controller)) return;
    if (!info.release || !info.coreReady || info.release === current) {
      if (offer && (target !== offer.target || info.release === current)) {
        offer = null;
        render();
      }
      return;
    }
    if (target === offer?.target) return;
    offer = {target, release:info.release};
    render();
  }

  const canReload = () => window.dispatchEvent(new Event("malaga:before-update", {cancelable:true}));
  async function apply() {
    if (!offer || applying) return;
    if (!canReload()) return render("Save your changes first.");
    const {target, release} = offer;
    applying = true;
    render();
    const ok = await takeControl(service, target, release);
    if (ok) {
      // An edit or another installation could start during activation.
      const active = await query("offline-health", 4000, target);
      if (active.coreReady && active.release === release && target === service.controller) {
        if (canReload()) {
          record("worker","upgrade");
          location.reload();
          return;
        }
        applying = false;
        return render("Save your changes first.");
      }
    }
    applying = false;
    record("worker","upgrade","failed",{fault:"worker"});
    render("Couldn’t update. Try again.");
    void inspect();
  }
  for (const panel of [banner, row]) panel.querySelector("[data-update-apply]").onclick = apply;
  later.onclick = () => {
    deferred = offer.release;
    render();
    const next = document.querySelector(".logo-start.awaiting-tap") || gear;
    next.focus({preventScroll:true});
  };

  function watchInstall() {
    const installing = registration.installing;
    if (!installing) return;
    function changed() {
      if (installing.state !== "installing") {
        installing.removeEventListener("statechange", changed);
        void inspect();
      }
    }
    installing.addEventListener("statechange", changed);
    changed();
  }
  registration.addEventListener("updatefound", watchInstall);
  service.addEventListener("controllerchange", inspect);
  watchInstall();
  void inspect();

  function resume() {
    if (document.hidden || applying) return;
    void inspect();
    if (!navigator.onLine || registration.installing || Date.now() - lastCheck < 60000) return;
    lastCheck = Date.now();
    // Browsers can keep the same page open for days. Check on return,
    // without polling or interrupting a flight across the map.
    registration.update().catch(() => {});
  }
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("pageshow", event => { if (event.persisted) resume(); });
  window.addEventListener("online", resume);
}
