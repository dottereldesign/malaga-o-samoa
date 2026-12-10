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
async function refresh() {
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    if (stored?.retryAt > (cache.retryAt || 0)) cache = stored;
  } catch {}
  const now = Date.now();
  if (now < cache.retryAt || !navigator.onLine) return cache;
  save({ ...cache, retryAt: now + hour });
  try {
    const response = await fetch("https://open.er-api.com/v6/latest/NZD", { signal: AbortSignal.timeout(10000) });
    if (!response.ok) return cache;
    const data = await response.json();
    if (data.result === "success" && data.base_code === "NZD" && validRates(data.rates) && Number.isFinite(data.time_last_update_unix) && data.time_last_update_unix > 0) {
      const rates = Object.fromEntries(Object.keys(currencies).map(code => [code, data.rates[code]]));
      save({ rates, updated: data.time_last_update_unix * 1000, retryAt: Math.max(now + 24 * hour, (Number(data.time_next_update_unix) || 0) * 1000) });
    }
  } catch { /* Keep the previous quote available offline. */ }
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
  panel.innerHTML = `<h3>Currency converter</h3><label>Amount<input id="fx-amount" type="number" min="0" step="any" inputmode="decimal" value="1"></label>
    <label for="fx-from">From</label><select id="fx-from">${options}</select>
    <label for="fx-to">To</label><select id="fx-to">${options}</select>
    <output id="fx-value" aria-live="polite"></output><small id="fx-status" role="status">Checking the daily rate…</small>
    <a class="source" href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a>`;
  const amount = panel.querySelector("#fx-amount"), from = panel.querySelector("#fx-from"), to = panel.querySelector("#fx-to");
  const output = panel.querySelector("output"), status = panel.querySelector("small");
  to.value = "WST";
  function calculate() {
    const n = amount.valueAsNumber;
    if (!validRates(cache.rates)) { output.textContent = ""; return; }
    const result = n * (cache.rates[to.value] / cache.rates[from.value]);
    output.textContent = Number.isFinite(result) && n >= 0
      ? new Intl.NumberFormat("en-NZ", { style:"currency", currency:to.value, currencyDisplay:"code" }).format(result)
      : "Enter a positive amount or zero.";
  }
  panel.oninput = calculate;
  latest().then(() => {
    if (!panel.isConnected) return;
    calculate();
    if (validRates(cache.rates) && Number.isFinite(cache.updated)) {
      const date = new Date(cache.updated).toLocaleDateString("en-NZ", { year:"numeric", month:"short", day:"numeric", timeZone:"UTC" });
      const prefix = !navigator.onLine || Date.now() - cache.updated > 48 * hour ? "Cached rate" : "Rate";
      status.textContent = `${prefix} dated ${date} (UTC). Your bank or exchange counter may quote a different amount.`;
    } else status.textContent = "No exchange rate available. Try again when connected.";
  });
}
