import { normalizeSearch } from "./guide-rules.js";
import { isRecording, record, span } from "./diagnostics.js";
import stays from "./stays.json";

export const featuredStays = stays.filter(stay => stay.featured);
export const staysOn = island => stays.filter(stay => stay.island === island);
export const stayPoints = stays.filter(stay => stay.xy).map(stay =>
  [stay.source, "Accommodation", stay.name, ...stay.xy, stay]);

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function sourceLink(url, label) {
  const link = element("a", label);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener";
  return link;
}

// The same review date appears on many rows. Share one formatter per
// active language, including when the directory is opened from a map pin.
let dateLocale, dateFormat;
function formatReviewDate(iso) {
  const lang = document.documentElement.lang || "en";
  if (lang !== dateLocale) {
    dateFormat = new Intl.DateTimeFormat(lang, {dateStyle:"medium", timeZone:"UTC"});
    dateLocale = lang;
  }
  return dateFormat.format(new Date(iso + "T00:00:00Z"));
}

export function stayDetail(stay) {
  const row = document.createElement("article");
  row.className = "stay-detail";
  row.append(element("h3", stay.name));
  if (stay.address) row.append(element("p", stay.address));
  if (stay.rates) {
    const { rates, currency = "WST", basis = "" } = stay;
    const mean = Math.round(rates.reduce((sum, value) => sum + value, 0) / rates.length);
    row.append(element("strong", `${rates.length > 1 ? "Avg." : "From"} ${currency} ${mean} / night${basis ? " · " + basis : ""}`));
    if (stay.ratesReviewed) {
      const reviewed = document.createElement("time");
      reviewed.dateTime = stay.ratesReviewed;
      reviewed.textContent = formatReviewDate(stay.ratesReviewed);
      const credit = element("small", "Prices checked ");
      credit.append(reviewed);
      row.append(credit);
    }
    if (rates.length > 1) row.append(element("small",
      `${rates.length} published options · ${currency} ${Math.min(...rates)}–${Math.max(...rates)}`));
  } else row.append(element("small", "Contact the property for rates."));
  const links = document.createElement("div");
  if (stay.phone) {
    const phone = element("a", stay.phone);
    phone.href = "tel:" + stay.phone.replaceAll(" ", "");
    links.append(phone);
  }
  if (stay.booking) links.append(sourceLink(stay.booking, "Booking enquiries"));
  if (stay.website && stay.website !== stay.rateSource && stay.website !== stay.source)
    links.append(sourceLink(stay.website, "Property website"));
  if (stay.source !== stay.rateSource) links.append(sourceLink(stay.source,
    stay.source.includes("openstreetmap.org/") ? "Map listing" : "Property listing"));
  if (stay.rateSource) links.append(sourceLink(stay.rateSource, "View published rates"));
  row.append(links);
  return row;
}

export function fillStayDirectory(container, island) {
  const rendered = span("directory","render");
  const stays = staysOn(island);
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Search stays by name";
  search.setAttribute("aria-label", search.placeholder);
  const list = document.createElement("div");
  const rows = stays.map(stay => ({name: normalizeSearch(stay.name), node: stayDetail(stay)}));
  const empty = element("p", "No stays match this name.");
  list.append(...rows.map(row => row.node));
  container.append(search, list);
  rendered();

  let filterTimer, slowest = 0;
  search.addEventListener("input", () => {
    const start = isRecording() ? performance.now() : null;
    const needle = normalizeSearch(search.value);
    // Walk backwards so the next matching sibling is always known. Leave
    // retained rows in place and keep the original order when clearing.
    let next = null;
    for (let i = rows.length - 1; i >= 0; i--) {
      const {name, node} = rows[i];
      if (name.includes(needle)) {
        if (!node.parentNode) list.insertBefore(node, next);
        next = node;
      } else if (node.parentNode) node.remove();
    }
    if (next) empty.remove();
    else if (!empty.parentNode) list.append(empty);

    // Report one worst synchronous update per typing burst, without query
    // text, result names or a stream of individual keystrokes.
    if (start !== null) {
      slowest = Math.max(slowest, Math.round(performance.now() - start));
      clearTimeout(filterTimer);
      filterTimer = setTimeout(() => {
        record("directory", "filter", "ok", {ms: slowest});
        slowest = 0;
      }, 400);
    }
  });
  list.addEventListener("click", event => {
    if (event.target.closest("a")) record("directory", "select");
  });
}
