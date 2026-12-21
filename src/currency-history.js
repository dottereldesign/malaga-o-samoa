import { locale } from "./i18n.js";
const storageKey = "malaga-fx-history-v1";
const day = 86400000;
let request, fresh, retryAt = 0;

async function fetchHistory() {
  const today = new Date().toISOString().slice(0, 10);
  if (fresh?.day === today) return fresh.days;
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  if (!Array.isArray(saved?.days)) saved = fresh;
  if (saved?.day === today) {
    fresh = saved;
    return fresh.days;
  }
  if (Date.now() < retryAt || !navigator.onLine) return saved?.days ?? [];
  try {
    const from = new Date(Date.now() - 29 * day).toISOString().slice(0, 10);
    const url = new URL("https://api.frankfurter.dev/v2/rates");
    url.search = new URLSearchParams({ base: "NZD", quotes: "WST,AUD,USD,EUR,GBP", from, to: today });
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error("History unavailable");
    const byDate = new Map();
    for (const row of await response.json()) {
      if (row.base !== "NZD" || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !Number.isFinite(row.rate) || row.rate <= 0) continue;
      const rates = byDate.get(row.date) ?? { NZD: 1 };
      rates[row.quote] = row.rate;
      byDate.set(row.date, rates);
    }
    const days = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b));
    if (days.length < 2) throw new Error("Incomplete rate history");
    fresh = { day: today, days };
    try { localStorage.setItem(storageKey, JSON.stringify(fresh)); } catch {}
    return days;
  } catch {
    if (navigator.onLine) retryAt = Date.now() + 300000;
    return saved?.days ?? [];
  }
}

export function historyRates() {
  request ??= fetchHistory().finally(() => { request = undefined; });
  return request;
}

export function drawHistory(el, days, from, to) {
  const points = days.filter(([, rates]) => rates[from] && rates[to])
    .map(([date, rates]) => ({ time: Date.parse(date), value: rates[to] / rates[from] }));
  if (points.length < 2) {
    el.textContent = "Rate history unavailable";
    return;
  }
  const first = points[0], last = points.at(-1);
  const values = points.map(p => p.value);
  const min = Math.min(...values), max = Math.max(...values);
  const pad = (max - min || max * .01) * .14;
  const low = min - pad, high = max + pad;
  const x = time => 5 + 239 * (time - first.time) / (last.time - first.time);
  const y = value => 9 + 86 * (high - value) / (high - low);
  const path = points.map((p, i) => (i ? "L" : "M") + x(p.time).toFixed(2) + " " + y(p.value).toFixed(2)).join(" ");
  const label = (value) => Number(value.toPrecision(4)).toString();
  const dateLabel = new Intl.DateTimeFormat(locale(), {day: "numeric", month: "short", timeZone: "UTC"});
  const period = dateLabel.format(first.time) + " – " + dateLabel.format(last.time);
  el.innerHTML = `<svg viewBox="0 0 300 120" role="img" aria-label="${from} to ${to}, ${period}. Range ${label(min)} to ${label(max)}.">
    ${[high, (low + high) / 2, low].map(v => `<path d="M5 ${y(v)}H244" class="fx-grid"/><text x="299" y="${y(v)+3}" text-anchor="end">${label(v)}</text>`).join("")}
    <g class="fx-line">
      <use href="#fx-trace" class="fx-halo" aria-hidden="true"/>
      <path id="fx-trace" d="${path}" pathLength="1000"/>
      <g class="fx-current" aria-hidden="true">
        <use href="#fx-trace" class="fx-filament" stroke-dasharray="26 12 9 165 52 220 13 10 35 170 24 264"/>
        <use href="#fx-trace" class="fx-glint" stroke-dasharray="48 280 36 310 62 264"/>
        <use href="#fx-trace" class="fx-mist" stroke-dasharray="84 265 34 330 54 233"/>
      </g>
    </g>
    <circle cx="244" cy="${y(last.value)}" r="7" opacity=".17"/><circle cx="244" cy="${y(last.value)}" r="3.3"/>
    <text x="5" y="116">${dateLabel.format(first.time)}</text><text x="244" y="116" text-anchor="end">${dateLabel.format(last.time)}</text></svg>`;
}
