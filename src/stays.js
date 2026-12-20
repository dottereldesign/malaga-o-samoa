import { normalizeSearch } from "./guide-rules.js";
import { isRecording, record, span } from "./diagnostics.js";
import stays from "./stays.json";
export { stays };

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

const contactable = stay => Boolean(stay.phone || stay.email || stay.booking || stay.website);

export function stayDetail(stay, linkMap = false) {
  const row = document.createElement("article");
  row.className = "stay-detail";
  const title = element("h3", stay.name);
  title.translate = false;
  row.append(title);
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
  } else row.append(element("small", contactable(stay) ? "Contact the property for rates." : "No published rates."));
  const links = document.createElement("div");
  if (linkMap && stay.xy) {
    const show = element("button", "Show on map");
    show.type = "button";
    show.dataset.stay = stays.indexOf(stay);
    links.append(show);
  }
  if (stay.phone) {
    const phone = element("a", stay.phone);
    phone.href = "tel:" + stay.phone.replaceAll(" ", "");
    links.append(phone);
  }
  if (stay.email) {
    const email = element("a", stay.email);
    email.href = "mailto:" + stay.email;
    email.translate = false;
    links.append(email);
  }
  if (stay.booking) links.append(sourceLink(stay.booking, "Booking enquiries"));
  if (stay.website && stay.website !== stay.rateSource && stay.website !== stay.source)
    links.append(sourceLink(stay.website, "Property website"));
  if (stay.listing) links.append(sourceLink(stay.listing, "Property listing"));
  if (stay.source !== stay.rateSource && stay.source !== stay.booking) links.append(sourceLink(stay.source,
    stay.source.includes("openstreetmap.org/") ? "View map listing" : "Property listing"));
  if (stay.rateSource && stay.rateSource !== stay.booking) links.append(sourceLink(stay.rateSource, "View published rates"));
  row.append(links);
  return row;
}

export function fillStayDirectory(container, island, initial = "") {
  const rendered = span("directory","render");
  const listings = staysOn(island);
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Search stays by name";
  search.setAttribute("aria-label", search.placeholder);
  const list = document.createElement("div");
  const rows = listings.map(stay => ({name: normalizeSearch(stay.name), node: stayDetail(stay, true), stay}));
  const options = document.createElement("div");
  options.className = "stay-filters";
  const count = element("output", "");
  const flags = new Set();
  for (const [key, label] of [["rates", "Published rates"], ["contact", "Direct contact"]]) {
    const button = element("button", label);
    button.type = "button";
    button.setAttribute("aria-pressed","false");
    button.onclick = () => {
      if (!flags.delete(key)) flags.add(key);
      button.setAttribute("aria-pressed", String(flags.has(key)));
      filter();
    };
    options.append(button);
  }
  options.append(count);
  const empty = element("p", "No stays match this name.");
  list.append(...rows.map(row => row.node));
  container.append(search, options, list);
  count.value = rows.length + " / " + rows.length;
  rendered();

  let filterTimer, slowest = 0;
  function filter() {
    const start = isRecording() ? performance.now() : null;
    const needle = normalizeSearch(search.value);
    // Walk backwards so the next matching sibling is always known. Leave
    // retained rows in place and keep the original order when clearing.
    let next = null, visible = 0;
    for (let i = rows.length - 1; i >= 0; i--) {
      const {name, node, stay} = rows[i];
      if (name.includes(needle) && (!flags.has("rates") || stay.rates) && (!flags.has("contact") || contactable(stay))) {
        if (!node.parentNode) list.insertBefore(node, next);
        next = node;
        visible++;
      } else if (node.parentNode) node.remove();
    }
    count.value = visible + " / " + rows.length;
    if (next) empty.remove();
    else {
      empty.textContent = flags.size ? "No stays match these filters." : "No stays match this name.";
      if (!empty.parentNode) list.append(empty);
    }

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
  }
  search.addEventListener("input", filter);
  if (initial) {
    search.value = initial;
    filter();
  }
  list.addEventListener("click", event => {
    if (event.target.closest("a,button")) record("directory", "select");
  });
}
