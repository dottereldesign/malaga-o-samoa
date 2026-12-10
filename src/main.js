import { showCurrency } from "./currency.js";
import { accommodation, rentals, transport, tripSources } from "./trip-directory.js";
import { personalTools, showTripTool } from "./trip-tools.js";
import { showPhrasebook, phraseSources } from "./phrasebook.js";
import { visitorServices, serviceIcon } from "./visitor-services.js";
import servicePoints from "./service-points.json";
import { startLoader } from "./loader.js";
import "./style.css";
import { setupNavSounds } from "./nav-sounds.js";
import { navIcon, setupNavMotion } from "./nav-motion.js";
import { atlas } from "./atlas.js";
import { places, notes } from "./content.js";
import artSources from "./guide-art.json";
import { activityTypes } from "./field-content.js";
import { icon } from "./icons.js";
const $ = (s) => document.querySelector(s);
const page = $("#page"),
  explore = $("#explore"),
  dialog = $("#dialog"),
  body = $("#dialogbody");
let selected = places[0],
  tab = "Map",
  pageNo = 0,
  query = "",
  searchPage = 0;
let saved = new Set();
try {
  const ids = JSON.parse(localStorage.getItem("malaga-saved") || "[]");
  saved = new Set(places.filter((p) => ids.includes(p.id)).map((p) => p.id));
} catch {}
const guideReady = startLoader();
let maps, locationIsland = "Upolu";
const navTabs = [
  ["Map", "island-map"],
  ["Handbook", "island-handbook"],
  ["Saved", "frangipani"],
];
const travelPage = "Travel & Accommodation";
const memberTools = ["Flight Status", "Ferry Times", "Island Weather", "Tide Times", "Events Calendar", "Travel Journal"];
const travelAgents = [
  { name: "House of Travel", detail: "Explore Samoa resort stays and flight packages.", url: "https://www.houseoftravel.co.nz/deals/pacific-islands/samoa" },
  { name: "Our Pacific", detail: "Browse family holidays, couples’ stays and Savaiʻi add-ons.", url: "https://www.ourpacific.co.nz/hot-deals/samoa/holiday-deals.aspx" },
];
let agent = "";
const sections = { History: "Island history", Customs: "Village etiquette", Food: "Food", Language: "Language", Essentials: "Trip essentials", Currency: "Currency" };
let section = "History";
let activity = "";
const tours = new Set(["apia", "vailima", "vaea", "saleaula", "tosua", "alofaaga"]);
const matchesActivity = p => !activity || (activity === "Tours & activities"
  ? tours.has(p.id) : activityTypes[activity]?.includes(p.type));
const filterButton = $("#activity-filter");
const islandButtons = document.querySelectorAll("#islands [data-island]");
let visibleIsland = selected.island;
function showVisibleIsland(island) {
  visibleIsland = island;
  for (const button of islandButtons)
    button.setAttribute("aria-pressed", String(button.dataset.island === island));
}
const pointIsland = point => point[4] < -172.14 ? "Savaiʻi" : "Upolu";
let serviceCategory = false;
let filteredPoints = [];
function renderFilter() {
  const glyph = visitorServices[activity] ? serviceIcon(activity, 16) : icon("filter", 16);
  filterButton.innerHTML = glyph + `<span>${activity || "Filter places"}</span>`;
}
function applyFilter(name) {
  activity = name;
  serviceCategory = name in visitorServices && name !== "Tours & activities";
  filteredPoints = serviceCategory ? servicePoints.filter(point => point[1] === name) : [];
  maps.filter(matchesActivity, filteredPoints, name === "Tours & activities" ? name : "");
  renderFilter();
  if (serviceCategory) {
    const island = filteredPoints.length && !filteredPoints.some(point => pointIsland(point) === visibleIsland)
      ? pointIsland(filteredPoints[0]) : visibleIsland;
    if (selected.island !== island) selected = places.find(p => p.island === island);
    maps.fit(selected.island);
    renderCard();
  } else {
    const matches = places.filter(matchesActivity);
    const current = selected.island === visibleIsland && matches.includes(selected);
    selectPlace(current ? selected : matches.find(p => p.island === visibleIsland) || matches[0], true);
  }
}
const filterOption = (name, label, glyph) =>
  `<button data-filter="${name}" aria-pressed="${activity === name}">${glyph}<span>${label}</span></button>`;
filterButton.onclick = () => {
  modal(`<h2>Filter places</h2><div class="filter-options">${filterOption("", "All guide places", icon("map", 19))}
    ${Object.keys(activityTypes).map(name => filterOption(name, name, icon("layers", 19))).join("")}</div>
    <h3>Visitor services</h3><div class="filter-options">${Object.keys(visitorServices).map(name =>
      filterOption(name, name, serviceIcon(name))).join("")}</div>`);
};
renderFilter();
$("#locate").innerHTML = icon("locate", 18);
$("#locate").onclick = () => {
  if (selected.island !== locationIsland) {
    const first = places.find(p => p.island === locationIsland);
    if (serviceCategory) {
      selected = first;
      renderCard();
    } else selectPlace(places.find(p => p.island === locationIsland && matchesActivity(p)) || first);
  }
  maps.locate();
};
const byId = (id) => places.find((p) => p.id === id);
const coastalArt = [
  ["places/lalomanu.webp", "Original sketch"],
  ["lalomanu-palm.webp", "Palm canopy"],
  ["lalomanu-fale.webp", "Beach fale"],
  ["lalomanu-shore.webp", "Shoreline"],
];
const artKey = "malaga-lalomanu-art";
let artIndex = 0;
try { artIndex = Math.max(0, coastalArt.findIndex(([file]) => file === localStorage.getItem(artKey))); } catch {}
function showPlaceArt(place) {
  const file = place.id === "lalomanu" ? coastalArt[artIndex][0] : `places/${place.id}.webp`;
  $("#card").style.setProperty("--place-art", `url("${import.meta.env.BASE_URL}assets/${file}")`);
  const count = $("#card .art-picker output");
  if (!count) return;
  const name = coastalArt[artIndex][1];
  count.innerHTML = `${artIndex + 1}/${coastalArt.length}<span class="visually-hidden"> · ${name}</span>`;
  count.title = name;
}
function selectPlace(p, fit = false, pan = false) {
  if (!matchesActivity(p)) {
    activity = "";
    serviceCategory = false;
    filteredPoints = [];
    renderFilter();
    maps.filter(matchesActivity);
  }
  selected = p;
  if (tab !== "Map") showTab("Map");
  maps.select(p);
  renderCard();
  if (fit) maps.fit(p.island, pan);
}
function renderCard() {
  const p = selected,
    has = saved.has(p.id);
  for (const button of islandButtons) {
    const island = button.dataset.island;
    button.disabled = serviceCategory
      ? !filteredPoints.some(point => pointIsland(point) === island)
      : !places.some(place => place.island === island && matchesActivity(place));
  }
  if (serviceCategory) {
    const count = filteredPoints.filter(point => pointIsland(point) === p.island).length;
    $("#card").innerHTML = `<div class="kicker">${serviceIcon(activity, 16)} Visitor services</div>
      <h2>${activity}</h2><p>${count ? `${count} mapped ${count === 1 ? "location" : "locations"} in the ${p.island} area. Tap a pin for its map record.` : "No locations listed in this area."}</p>
      <button class="service-credit" data-map-credit>© OpenStreetMap contributors</button>`;
    return;
  }
  $("#card").innerHTML =
    `<div class="handle"></div>
  <div class="card-copy"><div class="card-head"><h2>${p.name}</h2>
    ${p.id === "lalomanu" ? `<div class="art-picker" role="group" aria-label="Compare Lalomanu illustrations">
      <button data-art="-1" aria-label="Previous illustration">${icon("prev", 15)}</button><output></output>
      <button data-art="1" aria-label="Next illustration">${icon("next", 15)}</button></div>` : ""}
    <button class="save" data-save aria-pressed="${has}" title="${has ? "Remove from saved places" : "Save this place"}">${icon(has ? "check" : "frangipani", 18)}<span>${has ? "Saved" : "Save"}</span></button></div>
    <small class="location">${p.region} · ${p.island}</small><p>${p.intro}</p></div>
  <div class="actions"><button class="primary" data-detail="story">${icon("book", 16)} Read story</button><button class="secondary" data-detail="visit">${icon("info", 16)} Visitor info</button></div>`;
  showPlaceArt(p);
}
function updateNav() {
  if (!$("#menu-button")) $("#nav").innerHTML = navTabs
    .map(
      ([name, glyph]) =>
        `<button data-tab="${name}" ${tab === name ? 'aria-current="page"' : ""}>${navIcon(glyph)}<span>${name}</span></button>`,
    )
    .join("") + `<button id="menu-button" aria-haspopup="dialog" aria-controls="menu-sheet" aria-expanded="false">${navIcon("woven-menu")}<span>Menu</span></button>`;
  for (const button of $("#nav").querySelectorAll("[data-tab]")) {
    if (button.dataset.tab === tab) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  const shortcuts = [
    [travelPage, "palm"], ["Getting Around", "bus"],
    ["Car Hire", "car"],
    ["Trip Planner", "calendar"], ["Trip Budget", "wallet"],
    ["Packing List", "luggage"],
    ["Flight Status", "plane"], ["Ferry Times", "ship"],
    ["Tide Times", "waves"], ["Island Weather", "weather"],
    ["Events Calendar", "tickets"], ["Travel Journal", "journal"],
  ];
  $("#menu-sheet .menu-pages").innerHTML = shortcuts.map(([name, glyph]) => {
    const member = memberTools.includes(name);
    return `<button ${member ? 'data-membership aria-haspopup="dialog"' : `data-tab="${name}"`} ${tab === name ? 'aria-current="page"' : ""}>
      ${icon(glyph, 21)}<span>${name}${member ? "<small>Membership Required</small>" : ""}</span></button>`;
  }).join("");
}
function showTab(next) {
  tab = next;
  pageNo = 0;
  explore.hidden = tab !== "Map";
  page.hidden = !explore.hidden;
  updateNav();
  if (tab === "Map") {
    maps.fitOnResize(visibleIsland);
    maps.select(selected);
    renderCard();
  } else renderPage();
  page.scrollTop = 0;
}
function pager(index, count, prefix) {
  return count > 1
    ? `<div class="pager"><button data-${prefix}="-1" aria-label="Previous page" ${index === 0 ? "disabled" : ""}>${icon("prev")}</button><span>${index + 1} / ${count}</span><button data-${prefix}="1" aria-label="Next page" ${index === count - 1 ? "disabled" : ""}>${icon("next")}</button></div>`
    : "";
}
function placeRow(p) {
  return `<button class="row" data-place="${p.id}"><i>${icon(p.icon)}</i><span><strong>${p.name}</strong><small>${p.island} · ${p.type}</small></span>${icon("next", 16)}</button>`;
}
function modal(content) {
  body.innerHTML = `<button class="round dismiss" data-close aria-label="Close">${icon("close", 18)}</button>${content}`;
  body.querySelector("h2").id = "dialog-title";
  if (!dialog.open) dialog.showModal();
}
const link = (url, text) =>
  `<a class="source" href="${url}" target="_blank" rel="noopener">${text} ${icon("external", 14)}</a>`;
function renderPage() {
  if (personalTools.includes(tab)) return showTripTool(page, tab, places, saved);
  if (tab === "Getting Around" || tab === "Car Hire") {
    page.innerHTML = `<div class="section-title"><h2>${tab}</h2></div><div class="trip-directory">${tab === "Car Hire" ? rentals : transport}</div>`;
    return;
  }
  if (tab === travelPage) {
    page.innerHTML = `<div class="section-title"><h2>${travelPage}</h2></div>
      <label class="agent-picker">Travel agent<select id="travel-agent"><option value="">All travel agents</option>${travelAgents.map(a =>
        `<option ${a.name === agent ? "selected" : ""}>${a.name}</option>`
      ).join("")}</select></label><div class="travel-agents">${travelAgents.filter(a => !agent || a.name === agent).map(a =>
        `<article><h3>${a.name}</h3><p>${a.detail}</p>${link(a.url, "View Samoa packages at " + a.name)}</article>`
      ).join("")}</div><div class="trip-directory"><h2>Accommodation</h2>${accommodation}</div>`;
    $("#travel-agent").onchange = e => {
      agent = e.target.value;
      renderPage();
      $("#travel-agent").focus();
    };
    return;
  }
  const guide = tab === "Handbook",
    list = guide ? notes.filter(n => n.group === sections[section]).sort((a,b) => (a.year || 0) - (b.year || 0)) : places.filter((p) => saved.has(p.id));
  const pages = Math.ceil(list.length / 3);
  pageNo = Math.max(0, Math.min(pageNo, pages - 1));
  page.innerHTML = `<div class="section-title">${guide ? "" : '<span class="kicker">Your field notes</span>'}<h2>${guide ? "Handbook" : "Saved places"}</h2></div>
  ${guide ? `<div class="guide-sections" role="group" aria-label="Handbook topics">${Object.keys(sections).map(name => `<button data-section="${name}" aria-pressed="${section === name}">${name}</button>`).join("")}</div>` : ""}
  <div class="list">${
    list
      .slice(pageNo * 3, pageNo * 3 + 3)
      .map((item) =>
        guide
          ? `<button class="row" data-note="${notes.indexOf(item)}"><i>${icon(item.icon)}</i><span><strong>${item.title}</strong><small>${item.date || item.group}</small></span>${icon("next", 16)}</button>`
          : placeRow(item),
      )
      .join("") ||
    (guide ? "" : '<p>Tap the yellow flower on a place to keep it here for your trip.</p><button class="primary" data-tab="Map">Explore the islands</button>')
  }</div>
  ${pager(pageNo, pages, "page")}${guide && ["Currency","Language"].includes(section) ? '<section class="guide-tool"></section>' : ""}${guide ? '<div class="page-art" aria-hidden="true"></div>' : ""}`;
  if (guide && section === "Currency") showCurrency(page.querySelector(".guide-tool"));
  if (guide && section === "Language") showPhrasebook(page.querySelector(".guide-tool"));
}
function results() {
  const normalise = (text) =>
    text.toLocaleLowerCase().replace(/[ʻ’']/g, "").trim();
  const match = places.filter((p) =>
    normalise([p.name, p.region, p.type, p.island, ...Object.keys(activityTypes).filter(key => activityTypes[key].includes(p.type))].join(" ")).includes(
      normalise(query),
    ),
  );
  $("#results").innerHTML =
    match
      .slice(searchPage * 3, searchPage * 3 + 3)
      .map(placeRow)
      .join("") || "<p>No places found. Try an island or a place name.</p>";
  $("#searchpager").innerHTML = pager(
    searchPage,
    Math.ceil(match.length / 3),
    "searchpage",
  );
}
const settingsPanel = $("#settings-template").content.firstElementChild;
const creditGroups = [
  ["Map & visitor services", [
    ["Natural Earth", "https://www.naturalearthdata.com/about/terms-of-use/", "Island coastlines · public domain"],
    ["Mapzen Terrain Tiles", "https://github.com/tilezen/joerd/blob/master/docs/attribution.md", "Elevation from USGS SRTM and GMTED2010, and NOAA ETOPO1."],
    ["© OpenStreetMap contributors", "https://www.openstreetmap.org/copyright", "Visitor-service locations · Open Database License"],
    ["Geofabrik", "https://download.geofabrik.de/australia-oceania/samoa.html", "Samoa data extract"],
    ["Leaflet", "https://leafletjs.com/", "Interactive map · BSD-2-Clause"],
  ]],
  ["Places & visitor information", places.flatMap(p => p.storyLink === p.url
    ? [[p.name, p.url]]
    : [[p.name + " · Story", p.storyLink], [p.name + " · Visitor info", p.url]])],
  ["Handbook", notes.map(n => [n.title, n.url])],
  ["Samoan language", phraseSources],
  ["Travel & trip tools", tripSources],
  ["Guide place illustrations", Object.entries(artSources).map(([id, art]) => [
    byId(id).name, art.source, `${art.title} · ${art.author}. Cropped and rendered in monochrome. Original and adaptation: ${link(art.licenseUrl, art.license)}`,
  ])],
  ["Currency", [["ExchangeRate-API", "https://www.exchangerate-api.com", "Daily exchange rates"]]],
  ["Artwork & icons", [
    ["Inter by Rasmus Andersson", import.meta.env.BASE_URL + "fonts/Inter-LICENSE.txt", "Typeface · SIL Open Font License"],
    ["Lucide", "https://lucide.dev/license", "Interface icons · ISC"],
    ["Wikimedia Commons", "https://commons.wikimedia.org/wiki/File:Flag_of_Samoa.svg", "Samoan flag artwork"],
    ["OpenAI ImageGen", null, "Coastal fale illustration"],
  ]],
];
settingsPanel.querySelector("[data-close]").innerHTML = icon("close", 18);
settingsPanel.querySelector(".settings-credits").innerHTML = creditGroups.map(([heading, entries]) =>
  `<details><summary>${heading}${icon("next", 16)}</summary><ul>${entries.map(([name, url, description]) =>
    `<li>${url ? link(url, name) : name}${description ? `<small>${description}</small>` : ""}</li>`).join("")}</ul></details>`).join("");
function openSettings(mapCredits = false) {
  body.replaceChildren(settingsPanel);
  const groups = settingsPanel.querySelectorAll("details");
  groups.forEach((group, i) => { group.open = mapCredits && i === 0; });
  dialog.showModal();
  settingsPanel.querySelector(".settings-content").scrollTop = 0;
  if (mapCredits) groups[0].querySelector("summary").focus();
}
$("#settings").innerHTML = icon("settings");
$("#settings").onclick = () => openSettings();
$("#search").innerHTML = icon("search");
$("#search").onclick = () => {
  query = "";
  searchPage = 0;
  modal(
    '<span class="kicker">Island index</span><h2>Find a place</h2><input type="search" id="query" aria-label="Search places" placeholder="Place, island or activity" autocomplete="off"><div id="results"></div><div id="searchpager"></div>',
  );
  results();
  $("#query").oninput = (e) => {
    query = e.target.value;
    searchPage = 0;
    results();
  };
};
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.art) {
    artIndex = (artIndex + Number(d.art) + coastalArt.length) % coastalArt.length;
    showPlaceArt(selected);
    try { localStorage.setItem(artKey, coastalArt[artIndex][0]); } catch {}
    return;
  }
  if (d.membership !== undefined) {
    openSettings();
    settingsPanel.querySelector("#membership-preview").hidden = false;
    settingsPanel.querySelector("[data-upgrade]").setAttribute("aria-expanded", "true");
    settingsPanel.querySelector("[data-upgrade]").focus();
    return;
  }
  if (d.upgrade !== undefined) {
    const preview = settingsPanel.querySelector("#membership-preview");
    preview.hidden = !preview.hidden;
    b.setAttribute("aria-expanded", String(!preview.hidden));
    return;
  }
  if (d.mapCredit !== undefined) return openSettings(true);
  if (d.close !== undefined) dialog.close();
  if (d.tab) {
    const fromMenu = b.closest("#menu-sheet") || dialog.open;
    if (dialog.open) dialog.close();
    showTab(d.tab);
    if (fromMenu) ($("#nav [aria-current]") || $("#menu-button")).focus();
  }
  if (d.section) {
    section = d.section;
    pageNo = 0;
    renderPage();
    page.querySelector('[aria-pressed="true"]').focus();
  }
  if (d.filter !== undefined) {
    dialog.close();
    applyFilter(d.filter);
    filterButton.focus();
  }
  if (d.island === visibleIsland) return;
  if (d.island && serviceCategory) {
    selected = places.find(p => p.island === d.island);
    renderCard();
    maps.fit(d.island, true);
  } else if (d.island)
    selectPlace(
      places.find((p) => p.island === d.island && matchesActivity(p)),
      true, true,
    );
  if (d.place) {
    const fromSaved = tab === "Saved" && page.contains(b);
    const place = byId(d.place);
    if (dialog.open) dialog.close();
    selectPlace(place, !fromSaved);
    if (fromSaved) maps.focusPlace(place);
  }
  if (d.save !== undefined) {
    saved.has(selected.id) ? saved.delete(selected.id) : saved.add(selected.id);
    try {
      localStorage.setItem("malaga-saved", JSON.stringify([...saved]));
    } catch {}
    renderCard();
    $("#card [data-save]").focus();
  }
  if (d.detail) {
    const story = d.detail === "story";
    modal(
      `<span class="kicker">${story ? "Place story" : "Visitor information"} · ${selected.island}</span><h2>${selected.name}</h2><p>${story ? selected.story : selected.visit}</p>`,
    );
  }
  if (d.note !== undefined) {
    const n = notes[Number(d.note)];
    modal(
      `<span class="kicker">${n.date || n.group}</span><h2>${n.title}</h2><p>${n.body}</p>`,
    );
  }
  if (d.page) {
    pageNo += Number(d.page);
    renderPage();
  }
  if (d.searchpage) {
    searchPage += Number(d.searchpage);
    results();
  }
});
dialog.addEventListener("click", (e) => {
  if (e.target === dialog) dialog.close();
});
updateNav();
setupNavSounds(settingsPanel.querySelector("#nav-sound"));
setupNavMotion(point => {
  maps ??= atlas(selectPlace, showVisibleIsland);
  locationIsland = point && point[1] < -172.14 ? "Savaiʻi" : "Upolu";
  showTab("Map");
  maps.setWaypoint(point);
});
new ResizeObserver(() => {
  if (tab === "Map") maps?.fitOnResize(visibleIsland);
}).observe($("#atlas"));
if (import.meta.env.PROD && "serviceWorker" in navigator)
  window.addEventListener("load", () =>
    navigator.serviceWorker
      .register(import.meta.env.BASE_URL + "sw.js")
      .catch(() => {}),
  );
if (document.readyState === "complete") guideReady();
else window.addEventListener("load", guideReady, { once: true });
