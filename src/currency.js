import {exchangeState} from "./observation-state.js";
import {span} from "./diagnostics.js";
import { locale } from "./i18n.js";
import { historyRates, drawHistory } from "./currency-history.js";
import "./currency.css";

const key = "malaga-exchange-nzd-v1";
const hour = 3600000;
const currencies = { NZD: "New Zealand dollar", WST: "Samoan tālā", AUD: "Australian dollar", USD: "US dollar", EUR: "Euro", GBP: "British pound" };
let cache = {};
let pending;
function save(record) {
  cache = record;
  try { localStorage.setItem(key, JSON.stringify(record)); } catch {}
}
function validRates(rates) {
  return rates?.NZD === 1 && Object.keys(currencies).every(code => Number.isFinite(rates[code]) && rates[code] > 0);
}
function hasQuote() {
  return validRates(cache.rates) && exchangeState(cache.updated).freshness !== "unavailable";
}
function deferRequest(response) {
  const now = Date.now();
  const limited = response?.status === 429;
  const delay = response?.headers.get("Retry-After");
  const providerTime = /^\d+$/.test(delay) ? now + Number(delay) * 1000 : Date.parse(delay);
  // Retry transient failures on demand. A real rate limit still gets at least
  // the provider's one-hour cooldown, shared with other tabs and reloads.
  const failures = Math.min((cache.failures || 0) + 1, 6);
  const backoff = limited ? hour : 3000 * 2 ** (failures - 1);
  const retryAt = Math.max(now + backoff, Number.isFinite(providerTime) ? providerTime : 0);
  save({ ...cache, failures, limited, retryAt });
}
async function refresh() {
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    if (Number.isFinite(stored?.retryAt) && stored.retryAt > (cache.retryAt || 0)) cache = stored;
  } catch {}
  const now = Date.now();
  if (now < cache.retryAt || !navigator.onLine) return cache;
  const end = span("currency","fetch");
  try {
    const response = await fetch("https://open.er-api.com/v6/latest/NZD", { signal: AbortSignal.timeout(10000) });
    if (!response.ok) { deferRequest(response); end("failed"); return cache; }
    const data = await response.json();
    if (data.result === "success" && data.base_code === "NZD" && validRates(data.rates) && Number.isFinite(data.time_last_update_unix) && exchangeState(data.time_last_update_unix * 1000).freshness !== "unavailable") {
      const rates = Object.fromEntries(Object.keys(currencies).map(code => [code, data.rates[code]]));
      save({ rates, updated: data.time_last_update_unix * 1000, retryAt: Math.max(now + 24 * hour, (Number(data.time_next_update_unix) || 0) * 1000) });
      end();
    } else {
      deferRequest(response);
      end("failed");
    }
  } catch {
    if (navigator.onLine) deferRequest();
    end(navigator.onLine ? "failed" : "offline");
  }
  return cache;
}
function latest() {
  if (!pending) {
    const request = navigator.locks ? navigator.locks.request(key, refresh) : refresh();
    pending = request.finally(() => { pending = undefined; });
  }
  return pending;
}
export function showCurrency(panel) {
  const options = Object.entries(currencies).map(([code,name]) => `<option value="${code}">${code} · ${name}</option>`).join("");
  const flags = { NZD: "nz", WST: "ws", AUD: "au", USD: "us", EUR: "eu", GBP: "gb" };
  function picker(id, name) {
    return `<div class="fx-picker"><img alt=""><span></span>
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>
      <select id="${id}" aria-label="${name}">${options}</select></div>`;
  }
  panel.innerHTML = `<div class="fx-card"><h2>Currency converter</h2>
    <div class="fx-chart">Loading rate history…</div><strong class="fx-rate"></strong>
    <div class="fx-row"><small></small><input aria-label="Amount" aria-errormessage="fx-validation" id="fx-amount" type="number" min="0" step="any" inputmode="decimal" value="1">${picker("fx-from","From")}</div>
    <button class="fx-swap" type="button" aria-label="Swap currencies"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 19V4m-4 4 4-4 4 4m4-3v15m-4-4 4 4 4-4"/></svg></button>
    <div class="fx-row"><small></small><output id="fx-value" aria-live="polite"></output>${picker("fx-to","To")}</div>
    <small id="fx-validation" role="alert" hidden>Enter an amount of zero or more.</small></div>
    <small id="fx-status" role="status">Checking the daily rate…</small>
    <button class="secondary" id="fx-retry" type="button" hidden>Retry</button>
    <small><a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates by Exchange Rate API</a> · <a href="https://frankfurter.dev" target="_blank" rel="noopener">History by Frankfurter</a></small>`;
  const amount = panel.querySelector("#fx-amount"), from = panel.querySelector("#fx-from"), to = panel.querySelector("#fx-to");
  const output = panel.querySelector("output"), status = panel.querySelector("#fx-status");
  const retry = panel.querySelector("#fx-retry"), validation = panel.querySelector("#fx-validation");
  const chart = panel.querySelector(".fx-chart");
  let days;
  to.value = "WST";
  function calculate() {
    const n = amount.valueAsNumber;
    const valid = Number.isFinite(n) && n >= 0;
    validation.hidden = valid;
    amount.setAttribute("aria-invalid", String(!valid));
    const rate = hasQuote() ? cache.rates[to.value] / cache.rates[from.value] : undefined;
    panel.querySelector(".fx-rate").textContent = rate ? `1 ${from.value} = ${Number(rate.toPrecision(5))} ${to.value}` : "";
    const result = n * rate;
    output.textContent = "—";
    if (valid && Number.isFinite(result)) {
      const code = document.createElement("span");
      code.className = "visually-hidden";
      code.textContent = to.value + " ";
      output.replaceChildren(code, result.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    }
  }
  function updatePair() {
    for (const select of [from, to]) {
      const picker = select.parentElement;
      picker.querySelector("img").src = import.meta.env.BASE_URL + "assets/currency/" + flags[select.value] + ".svg";
      picker.querySelector("span").textContent = select.value;
      picker.closest(".fx-row").querySelector("small").textContent = currencies[select.value];
    }
    if (days) drawHistory(chart, days, from.value, to.value);
    calculate();
  }
  amount.oninput = calculate;
  from.onchange = to.onchange = updatePair;
  panel.querySelector(".fx-swap").onclick = () => {
    [from.value, to.value] = [to.value, from.value];
    updatePair();
  };
  let retryTimer;
  function updateStatus() {
    if (!panel.isConnected) return;
    calculate();
    const state = exchangeState(cache.updated, {online:navigator.onLine});
    if (hasQuote()) {
      const date = new Date(cache.updated).toLocaleDateString(locale(), { year:"numeric", month:"short", day:"numeric", timeZone:"UTC" });
      const prefix = !state.online || cache.failures || state.freshness === "stale" ? "Cached rate" : "Rate";
      status.textContent = `${prefix} dated ${date} (UTC). Your bank or exchange counter may quote a different amount.`;
    } else if (!state.online) status.textContent = "No exchange rate available. Try again when connected.";
    else if (cache.limited) status.textContent = "Rate limit reached. Please try again later.";
    else status.textContent = "Rate temporarily unavailable. Try again shortly.";
    clearTimeout(retryTimer);
    retry.hidden = !state.online || (!cache.failures && hasQuote());
    if (!retry.hidden) {
      const wait = cache.retryAt - Date.now();
      retry.disabled = wait > 0;
      if (wait > 0) retryTimer = setTimeout(updateStatus, Math.min(wait, 2147483647));
    }
  }
  function loadRates() {
    clearTimeout(retryTimer);
    retry.disabled = true;
    if (!hasQuote()) status.textContent = "Checking the daily rate…";
    latest().then(updateStatus);
    historyRates().then(data => {
      if (!panel.isConnected) return;
      days = data;
      drawHistory(chart, days, from.value, to.value);
    });
  }
  updatePair();
  loadRates();
  retry.onclick = loadRates;
  window.addEventListener("online", loadRates);
  window.addEventListener("offline", updateStatus);
  return () => {
    clearTimeout(retryTimer);
    window.removeEventListener("online", loadRates);
    window.removeEventListener("offline", updateStatus);
  };
}
