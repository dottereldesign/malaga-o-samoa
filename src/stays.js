import { normalizeSearch } from "./guide-rules.js";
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
      reviewed.textContent = new Intl.DateTimeFormat(document.documentElement.lang || "en", {dateStyle:"medium", timeZone:"UTC"})
        .format(new Date(stay.ratesReviewed + "T00:00:00Z"));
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
  const stays = staysOn(island);
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Search stays by name";
  search.setAttribute("aria-label", search.placeholder);
  const list = document.createElement("div");
  const rows = stays.map(stay => ({name: normalizeSearch(stay.name), node: stayDetail(stay)}));
  const empty = element("p", "No stays match this name.");
  function render() {
    const needle = normalizeSearch(search.value);
    const matches = rows.filter(row => row.name.includes(needle));
    const visible = new Set(matches.map(row => row.node));
    if (!visible.size) visible.add(empty);
    for (const node of [...list.children]) {
      if (!visible.has(node)) node.remove();
    }
    let next = list.firstChild;
    for (const node of visible) {
      if (node === next) next = next.nextSibling;
      else list.insertBefore(node, next);
    }
  }
  search.addEventListener("input", render);
  container.append(search, list);
  render();
}
