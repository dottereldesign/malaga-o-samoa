import {exchangeState} from "./observation-state.js";
import {span} from "./diagnostics.js";
import { locale } from "./i18n.js";
import { historyRates, drawHistory } from "./currency-history.js";
import { icon } from "./icons.js";
import { budget, readTool, watchTool } from "./trip-store.js";
import { budgetOverview } from "./trip-tools.js";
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
// The calculator and the budget share a page, but there is only one ledger.
// Don't even open the trip database until the traveller asks to see it.
function setupBudget(panel) {
  const converter = panel.querySelector(".fx-converter"), market = panel.querySelector(".fx-budget");
  const open = converter.querySelector(".fx-wallet"), back = market.querySelector(".fx-back");
  const summary = market.querySelector("[role=status]");
  let controller;
  open.onclick = () => {
    converter.hidden = true;
    market.hidden = false;
    panel.parentElement.scrollTop = 0;
    back.focus({preventScroll:true});
    controller = new AbortController();
    const {signal} = controller;
    async function refresh() {
      try {
        const rows = await readTool(budget);
        if (!signal.aborted) summary.innerHTML = budgetOverview(rows);
      } catch {
        if (!signal.aborted) summary.textContent = "Device storage is unavailable. Allow site storage to use this tool.";
      }
    }
    watchTool(budget, refresh, signal);
    refresh();
  };
  back.onclick = () => {
    controller.abort();
    converter.hidden = false;
    market.hidden = true;
    panel.parentElement.scrollTop = 0;
    open.focus({preventScroll:true});
  };
  return () => controller?.abort();
}

// Accept either decimal mark on a hardware keyboard, while respecting grouped
// amounts pasted from the local display (1,000.50 or 1.000,50).
function normalizeAmount(raw, decimal) {
  const value = raw.trim();
  if (decimal === "." && /^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(value)) return value.replaceAll(",", "");
  if (decimal === "," && /^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(value)) return value.replaceAll(".", "").replace(",", ".");
  if (/^[1-9]\d{0,2}(\s\d{3})+([.,]\d+)?$/.test(value)) return value.replace(/\s/g, "").replace(",", ".");
  return value.replace(",", ".");
}

function keypad(panel, amount, calculate, decimal) {
  panel.querySelector('[data-fx-key="."]').textContent = decimal;
  let fresh = true;
  amount.oninput = () => { fresh = false; calculate(); };
  amount.onfocus = () => { if (fresh) amount.select(); };
  for (const key of panel.querySelectorAll("[data-fx-key]")) {
    key.onclick = () => {
      const digit = key.dataset.fxKey;
      let value = fresh || amount.getAttribute("aria-invalid") === "true" ? "" : normalizeAmount(amount.value, decimal).replace(".", decimal);
      if (digit === "delete") value = value.slice(0,-1);
      else if (digit === "clear") value = "";
      else if (digit === ".") {
        if (/[.,]/.test(value)) return;
        value = (value || "0") + decimal;
      } else {
        value = (value === "0" ? "" : value) + digit;
      }
      if (value.length > amount.maxLength) return;
      fresh = !value;
      amount.value = value || "0";
      calculate();
    };
  }
}

export function showCurrency(panel) {
  const options = Object.entries(currencies).map(([code,name]) => `<option value="${code}">${code} · ${name}</option>`).join("");
  const flags = { NZD: "nz", WST: "ws", AUD: "au", USD: "us", EUR: "eu", GBP: "gb" };
  function picker(id, name) {
    return `<div class="fx-picker"><img alt=""><span></span>${icon("down",17)}
      <select id="${id}" aria-label="${name}">${options}</select></div>`;
  }
  panel.innerHTML = `<div class="fx-converter">
    <div class="fx-card">
      <div class="fx-header"><h2>Currency</h2>
        <button class="fx-wallet">${icon("basket",18)}<span>Trip Budget</span></button>
        <button class="fx-history" aria-label="History" aria-pressed="false" aria-controls="fx-trend">
          <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18M7 14l4-5 4 3 6-8"/></svg>
        </button>
        <button class="fx-swap" aria-label="Swap currencies">${icon("swap",24)}</button>
      </div>
      <div class="fx-row"><small class="visually-hidden"></small>${picker("fx-from","From")}
        <input aria-label="Amount" aria-errormessage="fx-validation" id="fx-amount" type="text" maxlength="14" autocomplete="off" inputmode="none" value="1">
      </div>
      <div class="fx-row"><small class="visually-hidden"></small>${picker("fx-to","To")}
        <output id="fx-value" aria-live="polite"></output>
      </div>
      <div class="fx-bottom"><small id="fx-validation" role="alert" hidden>Enter an amount of zero or more.</small><strong class="fx-rate"></strong><button data-fx-key="clear">Clear</button></div>
      <div class="fx-message"><small id="fx-status" role="status">Checking the daily rate…</small>
      <button id="fx-retry" hidden>${icon("replay",19)}<span>Retry</span></button></div>
    </div>
    <div class="fx-keys" role="group" aria-label="Currency converter">
      ${[1,2,3,4,5,6,7,8,9,".",0].map(k => `<button data-fx-key="${k}">${k}</button>`).join("")}
      <button data-fx-key="delete" aria-label="Backspace">${icon("delete",32)}</button>
    </div>
    <div class="fx-trend" id="fx-trend">
      <div class="fx-chart">Loading rate history…</div>
      <small><a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates by Exchange Rate API</a> · <a href="https://frankfurter.dev" target="_blank" rel="noopener">History by Frankfurter</a></small>
    </div>
  </div>
  <div class="fx-budget" hidden>
    <button class="fx-back">${icon("prev",19)}<span>Currency converter</span></button>
    <img loading="lazy" alt="" src="${import.meta.env.BASE_URL}assets/handbook/basket.webp" width="510" height="255">
    <div class="fx-balance">
      <h2>Trip Budget</h2>
      <div role="status"></div>
      <button data-tab="Trip Budget">Open Trip Budget ${icon("next",24)}</button>
    </div>
  </div>`;
  const closeBudget = setupBudget(panel);
  const historyButton = panel.querySelector(".fx-history");
  historyButton.onclick = () => {
    historyButton.ariaPressed = String(historyButton.ariaPressed !== "true");
  };
  const amount = panel.querySelector("#fx-amount"), from = panel.querySelector("#fx-from"), to = panel.querySelector("#fx-to");
  const output = panel.querySelector("output"), status = panel.querySelector("#fx-status");
  const retry = panel.querySelector("#fx-retry"), validation = panel.querySelector("#fx-validation");
  const chart = panel.querySelector(".fx-chart");
  const decimal = new Intl.NumberFormat(locale()).formatToParts(1.5).find(part => part.type === "decimal").value;
  let days, closed = false;
  to.value = "WST";
  function calculate() {
    const value = normalizeAmount(amount.value, decimal);
    const n = Number(value);
    const valid = /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) && Number.isFinite(n);
    amount.style.setProperty("--digits", Math.max(3, amount.value.length));
    validation.hidden = valid;
    amount.setAttribute("aria-invalid", String(!valid));
    const rate = hasQuote() ? cache.rates[to.value] / cache.rates[from.value] : undefined;
    panel.querySelector(".fx-rate").textContent = rate ? `1 ${from.value} = ${rate.toLocaleString(locale(), {maximumSignificantDigits:5})} ${to.value}` : "";
    const result = n * rate;
    output.textContent = "—";
    if (valid && Number.isFinite(result)) {
      const code = document.createElement("span");
      code.className = "visually-hidden";
      code.textContent = to.value + " ";
      const formatted = result.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      output.style.setProperty("--digits", Math.max(3, formatted.length));
      output.replaceChildren(code, formatted);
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
  keypad(panel, amount, calculate, decimal);
  from.onchange = to.onchange = updatePair;
  panel.querySelector(".fx-swap").onclick = () => {
    [from.value, to.value] = [to.value, from.value];
    updatePair();
  };
  let retryTimer;
  function updateStatus() {
    if (closed || !panel.isConnected) return;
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
      if (closed || !panel.isConnected) return;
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
    closed = true;
    closeBudget();
    clearTimeout(retryTimer);
    window.removeEventListener("online", loadRates);
    window.removeEventListener("offline", updateStatus);
  };
}
