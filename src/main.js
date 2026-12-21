import {localDiagnostics, record, span} from "./diagnostics.js";
import { setupMapAppearance } from "./map-appearance.js";
import "./atmosphere.css";
import "./settings.css";
import { t } from "./i18n.js";
import { showSaved } from "./saved-list.js";
import { readSaved, changeSaved } from "./saved-store.js";
import { selectDish, showHandbook, enableTopicSwipes } from "./handbook.js";
import { directionsUrl, islandAtLongitude, membershipFeatures, normalizeSearch } from "./guide-rules.js";
import { rentals, transport, tripSources } from "./trip-directory.js";
import { personalTools, showTripTool } from "./trip-tools.js";
import { phraseSources } from "./phrasebook.js";
import { visitorServices, serviceIcon } from "./visitor-services.js";
import servicePoints from "./service-points.json";
import { featuredStays, fillStayDirectory, stayDetail, stayPoints, staysOn, stays } from "./stays.js";
import {buildPlaceIndex} from "./place-index.js";
import { vocalTracks } from "./sou-radio.js";
import { navIcon, setupNavMotion } from "./nav-motion.js";
import { guideHistory } from "./guide-history.js";
import { filterLabel, setupPlaceFilters } from "./place-filters.js";
import { places, notes } from "./content.js";
import artSources from "./guide-art.json";
import { activityTypes } from "./field-content.js";
import { animateGuideIcon, guideIcon } from "./guide-icons.js";
import { icon } from "./icons.js";
import { cardSaveButton, toggleCardSave } from "./card-save.js";
import { showHistory } from "./history-timeline.js";
import { mountEditions } from "./handbook-editions.js";
import { historyEvents } from "./history-events.js";
const $ = (s) => document.querySelector(s);
const page = $("#page"),
  explore = $("#explore"),
  dialog = $("#dialog"),
  body = $("#dialogbody");
let selected = places[0],
  tab = "Map",
  query = "",
  searchPage = 0;
let saved = new Set();
const pendingSaves = new Map();
try { saved = readSaved(); } catch { record("saved","fetch","failed",{fault:"storage"}); }
let feedbackTimer, refreshTimer;
function savedFailure() {
  const feedback = $("#saved-feedback");
  feedback.textContent = "Couldn’t save on this device. Check available storage and try again.";
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => { feedback.textContent = ""; }, 7000);
}
function reconcileSaved() {
  const button = $("#card [data-save]");
  if (button && button.getAttribute("aria-pressed") !== String(saved.has(selected.id))) {
    toggleCardSave(button, saved.has(selected.id));
  }
  if (tab !== "Saved") return;
  if (page.querySelector(".sortable-chosen")) {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(reconcileSaved, 100);
    return;
  }
  const visible = [...page.querySelectorAll(".saved-list li")].map(item => item.dataset.id);
  const latest = [...saved].filter(id => places.some(place => place.id === id));
  if (JSON.stringify(visible) !== JSON.stringify(latest)) {
    const expanded = page.querySelector('.saved-grip[aria-expanded="true"]')?.closest("li").dataset.id;
    renderPage();
    if (expanded) page.querySelector(`li[data-id="${CSS.escape(expanded)}"] .saved-grip`)?.click();
  }
}
window.addEventListener("malaga:saved-merged", () => {
  try { saved = readSaved(); reconcileSaved(); } catch { savedFailure(); }
});
window.addEventListener("storage", event => {
  if (event.key !== "malaga-saved" && event.key !== null) return;
  try { saved = readSaved(); } catch { savedFailure(); return; }
  reconcileSaved();
});
async function editSaved(action, id, order) {
  try {
    saved = await changeSaved(action, id, order);
    $("#saved-feedback").textContent = "";
  } catch {
    savedFailure();
    reconcileSaved();
    return false;
  }
  reconcileSaved();
  return true;
}
const settingsPanel = $("#settings-template").content.firstElementChild;
const memberNames = membershipFeatures.map(feature => feature.name);
settingsPanel.querySelector("[data-member-summary]").textContent =
  `The planned membership includes ${memberNames.slice(0, -1).join(", ")} and ${memberNames.at(-1)}. Subscriptions are not open yet.`;
let maps;
const mapAppearance = setupMapAppearance();
const navTabs = [
  ["Map", "island-map"],
  ["Handbook", "island-handbook"],
  ["Saved", "frangipani"],
];
const travelPage = "Travel & Accommodation";

const travelAgents = [
  { name: "House of Travel", detail: "Explore Samoa resort stays and flight packages.", url: "https://www.houseoftravel.co.nz/deals/pacific-islands/samoa" },
  { name: "Our Pacific", detail: "Browse family holidays, couples’ stays and Savaiʻi add-ons.", url: "https://www.ourpacific.co.nz/hot-deals/samoa/holiday-deals.aspx" },
];
let agent = "";
const sections = ["History", "Customs", "Food", "Language", "Essentials", "Currency"];
let section = "History";
const resetSwipe = enableTopicSwipes(page, renderTopic);
let closePage;
let activity = "";
const tours = new Set(["apia", "vailima", "vaea", "saleaula", "tosua", "alofaaga"]);
const matchesActivity = p => !activity || (activity === "Tours & activities"
  ? tours.has(p.id) : activityTypes[activity]?.includes(p.type));
const filterButton = $("#activity-filter");
const islandButtons = document.querySelectorAll("#islands [data-island]");
let visibleIsland = selected.island;
function showVisibleIsland(island) {
  const changed = visibleIsland !== island;
  visibleIsland = island;
  for (const button of islandButtons)
    button.setAttribute("aria-pressed", String(button.dataset.island === island));
  // Area summaries follow the viewport even when a drag, zoom or Locate
  // crosses the strait. A landmark card still belongs to the selected pin.
  if (changed && serviceCategory) renderCard();
}
const pointIsland = point => islandAtLongitude(point[4]);
let serviceCategory = false;
let filteredPoints = [];
function renderFilter() {
  filterButton.dataset.active = String(Boolean(activity));
  filterButton.title = activity ? "Filter places · " + filterLabel(activity) : "Filter places";
  filterButton.setAttribute("aria-label", filterButton.title);
}
function applyFilter(name, focus) {
  navigation.changed();
  record("map","filter");
  if (tab !== "Map") showTab("Map", {restoreCard:false});
  activity = name;
  serviceCategory = name in visitorServices && name !== "Tours & activities";
  filteredPoints = name === "Accommodation" ? stayPoints : serviceCategory ? servicePoints.filter(point => point[1] === name) : [];
  maps.filter(matchesActivity, filteredPoints, name === "Tours & activities" ? name : "");
  renderFilter();
  if (serviceCategory) {
    const island = filteredPoints.length && !filteredPoints.some(point => pointIsland(point) === visibleIsland)
      ? pointIsland(filteredPoints[0]) : visibleIsland;
    setCardOpen(true);
    maps.select(null);
    if (focus) {
      renderCard();
      maps.focusService(focus);
      return;
    }
    const changed = visibleIsland !== island;
    maps.fit(island);
    if (!changed) renderCard();
  } else {
    const matches = places.filter(matchesActivity);
    selected = matches.find(p => p.island === visibleIsland) || matches[0];
    setCardOpen(false);
    maps.fit(selected.island);
    renderCard();
  }
}
const filters = setupPlaceFilters(explore, filterButton, () => activity, name => {
  // A service can be reselected to return to its island overview.
  // Re-selecting the current guide category leaves a story in place.
  if (name !== activity || serviceCategory) applyFilter(name);
});
renderFilter();
function guardLocateRepeat({clientX, clientY, detail}) {
  if (!detail) return;
  // Closing the card slides Filter and then the map under the original
  // fingertip. Treat a second tap there as part of the same Locate action.
  // Other targets and the map's drag and pinch handlers remain available.
  const guard = new AbortController();
  function repeat(event) {
    if (event.isPrimary === false || Math.hypot(event.clientX-clientX, event.clientY-clientY) > 24) return;
    if (event.type !== "pointerdown") event.preventDefault();
    event.stopPropagation();
  }
  for (const type of ["pointerdown","click","dblclick"]) {
    explore.addEventListener(type,repeat,{capture:true,signal:guard.signal});
  }
  setTimeout(() => guard.abort(),350);
}
$("#locate").onclick = event => {
  animateGuideIcon(event.currentTarget);
  // A place sheet belongs to its pin. Service totals follow the camera.
  if (!serviceCategory && explore.hasAttribute("data-card-open")) {
    guardLocateRepeat(event);
    setCardOpen(false);
  }
  maps.locate();
};
const byId = (id) => places.find((p) => p.id === id);
// Retain just our own handles. Querying animations while revealing a hidden
// map forces a synchronous style and layout pass on mobile.
const controlSlides = new WeakMap();
function setCardOpen(open, resuming = false) {
  if (explore.hasAttribute("data-card-open") === open) return;
  record("map",open ? "card-open" : "card-close");
  const controls = [...explore.querySelectorAll(".island-controls, .map-actions")];
  // Coming from a hidden map, the controls move by exactly one sheet.
  // Avoid synchronously laying out the whole map to measure that distance.
  const before = resuming ? null : controls.map(el => el.getBoundingClientRect().top);
  explore.toggleAttribute("data-card-open", open);
  $("#card").inert = !open || filters.open;
  if (!open) maps?.select(null);
  for (const [i, el] of controls.entries()) {
    controlSlides.get(el)?.cancel();
    if (explore.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) continue;
    const offset = resuming ? "var(--sheet-height)" : `${before[i] - el.getBoundingClientRect().top}px`;
    if (offset !== "0px") controlSlides.set(el, el.animate(
      [{translate: `0 ${offset}`}, {translate: "0 0"}],
      {duration: 420, easing: "cubic-bezier(.22,.75,.22,1)"},
    ));
  }
}
explore.addEventListener("keydown", event => {
  if (event.key !== "Escape" || !explore.hasAttribute("data-card-open")) return;
  setCardOpen(false);
  $("#map").focus({preventScroll: true});
});
function selectPlace(p, fit = false, willFocus = false) {
  navigation.changed();
  record("map","select");
  if (!matchesActivity(p)) {
    activity = "";
    serviceCategory = false;
    filteredPoints = [];
    renderFilter();
    maps.filter(matchesActivity);
  }
  selected = p;
  const resuming = tab !== "Map";
  if (resuming) showTab("Map", {restoreCard:false});
  setCardOpen(true, resuming);
  maps.select(p, willFocus);
  renderCard();
  if (fit) maps.fit(p.island);
}
const cardSections = [["details","Details"],["story","Story"],["visit","Info"]];
let routeOrigin;
function directionsLink(place) {
  return `<a class="card-directions" draggable="false" href="${directionsUrl(place.xy,routeOrigin)}" target="_blank" rel="noopener noreferrer">
    ${icon("external",17)}<span>Google Maps directions<small>${routeOrigin ? "Approximate destination" : "From Apia · Approximate destination"}</small></span>
  </a>`;
}
function slidePanel(panel, from, to, duration) {
  const frame = x => ({transform:`translateX(${x}%)`,visibility:"visible"});
  panel.animate([frame(from),frame(to)],{duration,easing:"cubic-bezier(.22,.75,.22,1)"});
}
function moveCardLine(row,index,duration) {
  row.style.setProperty("--slide-duration",duration+"ms");
  row.style.setProperty("--active",index);
}
function showCardSection(tab, offset=0) {
  if (tab.getAttribute("aria-selected") === "true") return;
  navigation.changed();
  record("map","card-tab","ok",{metric:"count",value:Number(tab.dataset.index)+1});
  const card = $("#card");
  const active = card.querySelector('[role="tab"][aria-selected="true"]');
  const direction = Number(tab.dataset.index) > Number(active.dataset.index) ? 1 : -1;
  const previous = document.getElementById(active.getAttribute("aria-controls"));
  const next = document.getElementById(tab.getAttribute("aria-controls"));
  for (const button of card.querySelectorAll("[role=tab]")) {
    button.setAttribute("aria-selected", String(button === tab));
    button.tabIndex = button === tab ? 0 : -1;
  }
  const duration = 420 - Math.abs(offset)*2;
  moveCardLine(tab.parentElement,tab.dataset.index,duration);
  for (const panel of card.querySelectorAll("[role=tabpanel]")) {
    panel.getAnimations().forEach(animation => animation.cancel());
    panel.inert = panel !== next;
    panel.setAttribute("aria-hidden", String(panel !== next));
  }
  next.scrollTop = 0;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  slidePanel(previous,offset,-direction*100,duration);
  slidePanel(next,offset+direction*100,0,duration);
}

function enableCardSwipe(pages) {
  const panels = [...pages.children];
  const row = pages.nextElementSibling;
  const tabs = row.querySelectorAll("[role=tab]");
  let drag;
  let swiped=false;
  pages.onpointerdown = event => {
    if (!event.isPrimary || event.button!==0) return;
    swiped=false;
    if (event.target.closest("button,input")) return;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, time:event.timeStamp,
      index:panels.findIndex(panel=>!panel.inert), width:pages.clientWidth};
    // Leave a tap on the directions link alone until a horizontal drag wins.
    if (!event.target.closest("a")) pages.setPointerCapture(event.pointerId);
  };
  pages.addEventListener("click",event=>{
    if (swiped && event.detail && event.target.closest("a")) event.preventDefault();
  },true);
  pages.onpointermove = event => {
    if (event.pointerId!==drag?.id) return;
    const dx = event.clientX-drag.x;
    if (drag.offset==null) {
      const dy = event.clientY-drag.y;
      if (Math.max(Math.abs(dx),Math.abs(dy))<7) return;
      if (Math.abs(dx)<=Math.abs(dy)) { drag=null; return; }
      swiped=true;
      pages.setPointerCapture(event.pointerId);
      for (const panel of panels) panel.getAnimations().forEach(a=>a.cancel());
    }
    const direction = dx<0 ? 1 : -1;
    const neighbor = panels[drag.index+direction];
    if (drag.neighbor!==neighbor) {
      if (drag.neighbor) clearPreview(drag.neighbor);
      if (neighbor) neighbor.scrollTop=0;
      drag.neighbor=neighbor;
    }
    // Resist pulling beyond Details or Info without wrapping the tab order.
    const distance = Math.min(100,Math.abs(dx)*100/drag.width);
    drag.offset = -direction*(neighbor ? distance : 10*distance/(distance+30));
    moveCardLine(row,drag.index-drag.offset/100,0);
    panels[drag.index].style.transform = `translateX(${drag.offset}%)`;
    if (neighbor) {
      neighbor.style.visibility="visible";
      neighbor.style.transform=`translateX(${drag.offset+direction*100}%)`;
    }
  };
  function clearPreview(panel) {
    panel.style.transform="";
    panel.style.visibility="";
  }
  function release(event) {
    if (event.type==="lostpointercapture" && event.target!==pages) return;
    if (event.pointerId!==drag?.id) return;
    const {index,offset,neighbor,time,width}=drag;
    drag=null;
    if (offset==null) return;
    clearPreview(panels[index]);
    if (neighbor) clearPreview(neighbor);
    const direction = offset<0 ? 1 : -1;
    const distance = Math.abs(offset)*width/100;
    const flick = distance>=28 && distance>0.5*(event.timeStamp-time);
    if (event.type==="pointerup" && neighbor && (Math.abs(offset)>=25 || flick)) {
      showCardSection(tabs[index+direction],offset);
    } else {
      moveCardLine(row,index,280);
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      slidePanel(panels[index],offset,0,280);
      if (neighbor) slidePanel(neighbor,offset+direction*100,direction*100,280);
    }
  }
  pages.onpointerup = pages.onpointercancel = pages.onlostpointercapture = release;
}
$("#card").addEventListener("keydown",event => {
  const button = event.target.closest("[role=tab]");
  if (!button) return;
  const buttons = [...button.parentElement.querySelectorAll("[role=tab]")];
  const index = buttons.indexOf(button);
  const target = {ArrowLeft:(index+buttons.length-1)%buttons.length,ArrowRight:(index+1)%buttons.length,
    Home:0,End:buttons.length-1}[event.key];
  if (target == null) return;
  event.preventDefault();
  buttons[target].focus({preventScroll:true});
  showCardSection(buttons[target]);
});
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
    const count = filteredPoints.filter(point => pointIsland(point) === visibleIsland).length;
    if (activity === "Accommodation") {
      const total = staysOn(visibleIsland).length;
      $("#card").innerHTML = `<div class="kicker">${serviceIcon(activity, 16)} ${visibleIsland}</div>
        <h2>Accommodation</h2><p>${total} stays on ${visibleIsland}, with ${count} on the map. Tap a pin for prices and property details.</p>
        <button class="primary" data-stays="${visibleIsland}">Browse ${total} stays</button>`;
      return;
    }
    $("#card").innerHTML = `<div class="kicker">${serviceIcon(activity, 16)} ${visibleIsland}</div>
      <h2>${activity}</h2><p>${count ? `${count} mapped ${count === 1 ? "location" : "locations"} in the ${visibleIsland} area. Tap a pin for its map record.` : "No locations listed in this area."}</p>
      <button class="service-credit" data-map-credit>© OpenStreetMap contributors</button>`;
    return;
  }
  $("#card").innerHTML = `<div class="handle"></div>
  <div class="card-pages">
  <div class="card-panel" id="panel-details" role="tabpanel" aria-labelledby="tab-details">
  <div class="card-copy"><div class="card-head"><h2>${p.name}</h2>
    ${cardSaveButton(has)}</div>
    <small class="location">${p.region}</small><p>${p.intro}</p></div></div>
  ${cardSections.slice(1).map(([key]) => `<div class="card-panel card-reading" id="panel-${key}" role="tabpanel"
    aria-labelledby="tab-${key}" tabindex="0" aria-hidden="true" inert><p>${p[key]}</p>
    ${key==="visit" ? directionsLink(p) : ""}
    <p>${p.more[key]}</p></div>`).join("")}
  </div>
  <div class="card-tabs" role="tablist" aria-label="${p.name}">
    ${cardSections.map(([key,label],i) => `<button role="tab" data-index="${i}" id="tab-${key}" data-detail="${key}"
      aria-controls="panel-${key}" aria-selected="${i===0}" tabindex="${i===0 ? 0 : -1}">${label}</button>`).join("")}
  </div>`;
  enableCardSwipe($("#card .card-pages"));
  $("#card").style.setProperty("--place-art", `url("${import.meta.env.BASE_URL}assets/places/${p.id}.webp")`);
}
function updateNav() {
  if (tab === "Settings") $("#settings").setAttribute("aria-current", "page");
  else $("#settings").removeAttribute("aria-current");
  if (!$("#menu-button")) $("#nav").innerHTML = navTabs
    .map(
      ([name, glyph]) =>
        `<button data-tab="${name}" aria-label="${name}" ${tab === name ? 'aria-current="page"' : ""}>${navIcon(glyph)}</button>`,
    )
    .join("") + `<button id="menu-button" aria-label="Menu" aria-haspopup="dialog" aria-controls="menu-sheet" aria-expanded="false">${navIcon("woven-menu")}</button>`;
  for (const button of $("#nav").querySelectorAll("[data-tab]")) {
    if (button.dataset.tab === tab) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  for (const button of $("#menu-sheet").querySelectorAll("[data-tab]")) {
    if (button.dataset.tab === tab) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
}
function populateMenu() {
  const pages = $("#menu-sheet .menu-pages");
  if (pages.childElementCount) return;
  const shortcuts = [
    [travelPage, "palm"], ["Getting Around", "bus"],
    ["Car Hire", "car"],
    ["Trip Planner", "calendar"], ["Trip Budget", "wallet"],
    ["Packing List", "luggage"], ["LilLaumei", "laumei"],
    ...membershipFeatures.map(({name, icon}) => [name, icon]),
  ];
  pages.innerHTML = shortcuts.map(([name, glyph]) => {
    if (name === "LilLaumei") {
      return `<button data-tab="LilLaumei" aria-label="LilLaumei" aria-description="Free" ${tab === name ? 'aria-current="page"' : ""}>
        ${guideIcon(glyph)}<span translate="no">LilLaumei</span><b>Free</b>${icon("chevronRight", 16)}</button>`;
    }
    const member = memberNames.includes(name);
    return `<button ${member ? 'data-membership aria-controls="page"' : `data-tab="${name}"`} ${tab === name ? 'aria-current="page"' : ""}>
      ${guideIcon(glyph)}<span>${name}${member ? "<small>Membership Required</small>" : ""}</span></button>`;
  }).join("");
}
function showTab(next, {restoreCard=true} = {}) {
  navigation.remember();
  const screen = {Map:"map",Handbook:"handbook",Saved:"saved",Settings:"settings",LilLaumei:"game","Trip Planner":"trip-tools","Trip Budget":"trip-tools","Packing List":"trip-tools"}[next] || "directory";
  const end = span(screen, "open");
  tab = next;
  if (tab !== "Map") maps.cancelLocation();
  explore.hidden = tab !== "Map";
  page.hidden = !explore.hidden;
  updateNav();
  if (tab === "Map") {
    resetSwipe();
    closePage?.();
    closePage = null;
    maps.resume(visibleIsland);
    // Opening a place from Saved or search selects and paints it immediately
    // after restoring the viewport. Don't rebuild the same card twice.
    if (restoreCard) {
      maps.select(explore.hasAttribute("data-card-open") && !serviceCategory ? selected : null);
      renderCard();
    }
  } else {
    renderPage();
    if (tab==="Saved" && saved.size) maps.prepareTerrain();
    else if (tab !== "Settings") maps.releaseTerrain();
  }
  if (!page.hidden) page.scrollTop = 0;
  navigation.changed();
  end();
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
  resetSwipe();
  closePage?.();
  closePage = null;
  page.setAttribute("aria-label", tab);
  if (tab === "LilLaumei") {
    const container = document.createElement("div");
    container.className = "laumei";
    page.replaceChildren(container);
    // The lagoon and game logic are only loaded for people who open the game.
    const active = () => tab === "LilLaumei" && page.contains(container);
    void import("./lillaumei/game.js").then(({mountGame}) => {
      if (active()) closePage = mountGame(container, navigation.back);
    }).catch(() => {
      if (!active()) return;
      record("game", "open", "unavailable", {fault:"asset"});
      container.innerHTML = '<button class="secondary" type="button">Try again</button>';
      container.firstChild.onclick = renderPage;
    });
    return;
  }
  if (tab === "Settings") {
    page.replaceChildren(settingsPanel);
    populateCredits();
    void import("./device-backup.js").then(({mountDeviceBackup}) => mountDeviceBackup(settingsPanel.querySelector("[data-device-backup]")));
    return;
  }
  if (tab === "Saved") {
    try { saved = readSaved(); }
    catch {
      page.innerHTML = '<div class="list"><p role="status">Saved places could not be read on this device.</p><button class="primary" data-retry-saved>Try again</button></div>';
      page.querySelector("[data-retry-saved]").onclick = renderPage;
      return;
    }
    closePage = showSaved(page, [...saved].map(byId).filter(Boolean), placeRow,
      (id, order) => editSaved("reorder", id, order));
    return;
  }
  if (personalTools.includes(tab)) {
    closePage = showTripTool(page, tab, places, saved);
    return;
  }
  if (tab === "Getting Around" || tab === "Car Hire") {
    page.innerHTML = `<div class="section-title"><h2>${tab}</h2></div><div class="trip-directory">${tab === "Car Hire" ? rentals : transport}</div>`;
    return;
  }
  if (tab === travelPage) {
    page.innerHTML = `<div class="section-title"><h2>${travelPage}</h2></div>
      <div class="trip-directory stay-guide">
        <div class="stay-islands" role="group" aria-label="Accommodation">${["Upolu", "Savaiʻi"].map(island =>
          `<button class="secondary" data-stays="${island}"><span translate="no">${island}</span>
           <small>${staysOn(island).length} <span>stays</span></small>${icon("next",16)}</button>`).join("")}</div>
        <div class="featured-stays"></div>
      </div>
      <label class="agent-picker">Travel agent<select id="travel-agent"><option value="">All travel agents</option>${travelAgents.map(a =>
        `<option ${a.name === agent ? "selected" : ""}>${a.name}</option>`
      ).join("")}</select></label><div class="travel-agents">${travelAgents.filter(a => !agent || a.name === agent).map(a =>
        `<article><h3>${a.name}</h3><p>${a.detail}</p>${link(a.url, "View Samoa packages at " + a.name)}</article>`
      ).join("")}</div>`;
    page.querySelector(".featured-stays").replaceChildren(...featuredStays.map(stay => stayDetail(stay, true)));
    $("#travel-agent").onchange = e => {
      agent = e.target.value;
      renderPage();
      $("#travel-agent").focus();
    };
    return;
  }
  const topics = `<div class="guide-sections" role="group" aria-label="Handbook topics">${sections.map(name => `<button data-section="${name}" aria-pressed="${section === name}">${name}</button>`).join("")}</div>`;
  page.innerHTML = topics;
  // Translation changes the button widths in a mutation observer.
  const strip = page.firstElementChild;
  requestAnimationFrame(() => {
    if (!strip.isConnected) return;
    if (strip.scrollWidth <= strip.clientWidth) {
      strip.style.touchAction = "pan-y pinch-zoom";
      return;
    }
    const active = strip.querySelector('[aria-pressed="true"]');
    strip.scrollLeft = active.offsetLeft + (active.offsetWidth - strip.clientWidth) / 2;
  });
  closePage = renderTopic(page, section);
}

function renderTopic(host, name) {
  if (name === "History") {
    const close = showHistory(host);
    mountEditions(host.lastElementChild);
    return close;
  }
  host.insertAdjacentHTML("beforeend", `<section class="handbook-view" data-topic="${name}"></section>`);
  mountEditions(host.lastElementChild);
  return showHandbook(host.lastElementChild, name, name => {
    if (name) {
      applyFilter(name);
      filterButton.focus({preventScroll:true});
    } else {
      showTab("Map", {restoreCard:false});
      filters.show(true);
    }
  }, navigation);
}
let searchIndex, searchLanguage;
function directoryRow(item) {
  const row = document.createElement("button");
  row.className = "row";
  if (item.stay != null) row.dataset.stay = item.stay;
  else row.dataset.service = item.service;
  row.innerHTML = `<i>${serviceIcon(item.category, 20)}</i><span><strong translate="no"></strong><small></small></span>${icon("next",16)}`;
  row.querySelector("strong").textContent = item.name;
  row.querySelector("small").textContent = item.island + " · " + item.category;
  return row;
}
function results() {
  const end = span("search","search");
  const needle = normalizeSearch(query);
  if (needle && searchLanguage !== document.documentElement.lang) {
    searchLanguage = document.documentElement.lang;
    searchIndex = buildPlaceIndex(places, stays, servicePoints, t);
  }
  const match = needle ? searchIndex(needle) : places.map(place => ({place}));
  const list = $("#results");
  list.replaceChildren();
  for (const item of match.slice(searchPage * 3, searchPage * 3 + 3)) {
    if (item.place) list.insertAdjacentHTML("beforeend", placeRow(item.place));
    else list.append(directoryRow(item));
  }
  if (!match.length) list.innerHTML = "<p>No places found. Try an island or a place name.</p>";
  $("#searchpager").innerHTML = pager(
    searchPage,
    Math.ceil(match.length / 3),
    "searchpage",
  );
  end();
}
const creditGroups = () => [
  ["Map & visitor services", [
    ["MET Norway · Locationforecast", "https://api.met.no/weatherapi/locationforecast/2.0/documentation",
      `Island forecast display and animated weather scenes · ${link("https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0")}`],
    ["Natural Earth", "https://www.naturalearthdata.com/about/terms-of-use/", "Island coastlines · public domain"],
    ["Map studio & Watercolour Relief · geoBoundaries gbOpen", "https://github.com/wmgeolab/geoBoundaries/tree/8ce2700661a28ee944350e2b329bbabb58d2ff83/releaseData/gbOpen/WSM/ADM0",
      "© OpenStreetMap contributors · ODbL 1.0"],
    ["Mapzen Terrain Tiles", "https://github.com/tilezen/joerd/blob/master/docs/attribution.md", "Elevation from USGS SRTM and GMTED2010, and NOAA ETOPO1."],
    ["ESA WorldCover · 2021 land cover and Sentinel-2 composites", "https://esa-worldcover.org/en/data-access",
      `© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium · ${link("https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0")}`],
    ["© OpenStreetMap contributors", "https://www.openstreetmap.org/copyright", "Visitor-service locations · Open Database License"],
    ["Geofabrik", "https://download.geofabrik.de/australia-oceania/samoa.html", "Samoa data extract"],
    ["Leaflet", "https://leafletjs.com/", "Interactive map · BSD-2-Clause"],
  ]],
  ["Places & visitor information", places.flatMap(p => {
    const links = p.storyLink === p.url
      ? [[p.name, p.url]]
      : [[p.name + " · Story", p.storyLink], [p.name + " · Visitor info", p.url]];
    return links.concat(p.more.sources ?? []);
  })],
  ["Handbook", [["Oka", "https://www.samoa.travel/discover/our-food-and-cuisine/"], ...historyEvents.map(e => [e.title, e.source]), ...notes.filter(n => n.group !== "Island history").map(n => [n.title, n.url])]],
  ["Samoan language", phraseSources],
  ["Sou Radio", [[
    "Sāmoa Tūlaʻi · Sauni Iiga Kuresa", "https://commons.wikimedia.org/wiki/File:Samoa_Tula%CA%BBi.ogg",
    `nationalanthems.info · Wikimedia Commons MP3 · ${link("https://creativecommons.org/licenses/by-sa/3.0/", "CC BY-SA 3.0")}`,
  ], ...vocalTracks.map(track => [track.title + " · " + track.artist, null, "Precise Samoa"])]],
  ["Travel & trip tools", [...tripSources, ...featuredStays.map(stay => [stay.name, stay.booking])]],
  ["Guide place illustrations", Object.entries(artSources).map(([id, art]) => [
    byId(id).name, art.source, `${art.title} · ${art.author}. Reference photograph for this ImageGen sketch. Original and adaptation: ${link(art.licenseUrl, art.license)}`,
  ])],
  ["Currency", [["ExchangeRate-API", "https://www.exchangerate-api.com", "Daily exchange rates"]]],
  ["Menu audio", [
    ["Kenney", "https://kenney.nl/assets/interface-sounds", "Interface Sounds · CC0 1.0. Edited for length and volume."],
    ["Little Robot Sound Factory", "https://www.littlerobotsoundfactory.com", `${link("https://lpc.opengameart.org/content/ui-sound-effects-library", "UI Sound Effects Library")} · ${link("https://creativecommons.org/licenses/by/3.0/", "CC BY 3.0")}. Trimmed, mixed to mono and level-adjusted. Playback pitch varies by action.`],
  ]],
  ["Artwork & icons", [
    ["Circle Flags by HatScripts", "https://github.com/HatScripts/circle-flags", "Language picker flags · MIT"],
    ["Anton by the Anton Project Authors", import.meta.env.BASE_URL + "fonts/Anton-LICENSE.txt", "Typeface · SIL Open Font License"],
    ["Inter by Rasmus Andersson", import.meta.env.BASE_URL + "fonts/Inter-LICENSE.txt", "Typeface · SIL Open Font License"],
    ["Lucide", "https://lucide.dev/license", "Interface icons · ISC"],
    ["Wikimedia Commons", "https://commons.wikimedia.org/wiki/File:Flag_of_Samoa.svg", "Samoan flag artwork"],
    ["OpenAI ImageGen", null, "Coastal fale and Handbook illustrations"],
  ]],
];
const settingsBack = settingsPanel.querySelector("[data-settings-back]");
const settingsScroll = settingsPanel.querySelector(".settings-content");
settingsBack.innerHTML = icon("prev", 20);
settingsBack.onclick = () => navigation.back();
for (const holder of settingsPanel.querySelectorAll("[data-glyph]"))
  holder.innerHTML = icon(holder.dataset.glyph, holder.dataset.glyph === "chevronRight" ? 16 : 20);
function populateCredits() {
  const credits = settingsPanel.querySelector(".settings-credits");
  if (credits.childElementCount) return;
  const groups = creditGroups();
  credits.innerHTML = groups.map(([heading]) =>
    `<details><summary>${heading}${icon("chevronRight", 16)}</summary></details>`).join("");
  for (const [index, group] of [...credits.children].entries()) {
    const fill = () => {
      if (!group.open) return;
      const entries = groups[index][1];
      group.insertAdjacentHTML("beforeend", `<ul>${entries.map(([name, url, description]) =>
        `<li>${url ? link(url, name) : name}${description ? `<small>${description}</small>` : ""}</li>`).join("")}</ul>`);
      group.removeEventListener("toggle", fill);
    };
    group.addEventListener("toggle", fill);
  }
}
const centreButton = settingsPanel.querySelector("[data-command-centre]");
centreButton.hidden = !localDiagnostics;
centreButton.onclick = async () => {
  const module = await import("./command-centre.js");
  if (tab !== "Settings" || dialog.open) return;
  body.replaceChildren();
  dialog.showModal();
  module.openCentre(body, () => dialog.close());
  dialog.addEventListener("close", () => centreButton.focus({preventScroll:true}), {once:true});
};
function openSettings(mapCredits = false) {
  if (tab !== "Settings") showTab("Settings");
  const groups = settingsPanel.querySelectorAll(".settings-credits details");
  groups.forEach((group, i) => { group.open = mapCredits && i === 0; });
  settingsScroll.scrollTop = 0;
  if (mapCredits) groups[0].querySelector("summary").focus();
  else settingsBack.focus({preventScroll:true});
}
$("#map-home").onclick = () => {
  if ($("#app").hasAttribute("data-intro")) return;
  if (tab !== "Map") showTab("Map");
  $("#map").focus({preventScroll:true});
};
$("#settings").innerHTML = icon("settings");
$("#settings").onclick = () => tab === "Settings" ? navigation.back() : openSettings();
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && tab === "Settings" && !event.defaultPrevented &&
      !dialog.open && $("#menu-sheet").inert && !$("#app").hasAttribute("data-intro")) {
    event.preventDefault();
    navigation.back();
  }
});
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
  if (d.tourUpgrade !== undefined) {
    // WebKit does not focus a tapped button. Give the native dialog a return target.
    b.focus({preventScroll:true});
    record("membership","open");
    modal(`<h2 data-plan-summary>Upgrade to membership</h2><p><strong>$4.95 / month</strong></p>
      <p>Subscriptions aren’t open yet. You can finish the tour and start exploring with the free guide.</p>
      <button class="primary" data-close>Back to plans</button>`);
    return;
  }
  if (d.membership !== undefined) {
    record("membership","open");
    openSettings();
    settingsPanel.querySelector("#membership-preview").hidden = false;
    settingsPanel.querySelector("[data-upgrade]").setAttribute("aria-expanded", "true");
    settingsPanel.querySelector("[data-upgrade]").focus();
    return;
  }
  if (d.upgrade !== undefined) {
    record("membership","open");
    const preview = settingsPanel.querySelector("#membership-preview");
    preview.hidden = !preview.hidden;
    b.setAttribute("aria-expanded", String(!preview.hidden));
    return;
  }
  if (d.mapCredit !== undefined) return openSettings(true);
  const stay = d.stay != null && stays[d.stay];
  if (d.stays || (stay && !stay.xy)) {
    const island = d.stays || stay.island;
    modal(`<h2>Stays on ${island}</h2><p>Averages use published nightly starting rates across room types. Confirm dates and availability with the property.</p><div class="stay-list"></div>`);
    record("directory","open");
    fillStayDirectory(body.querySelector(".stay-list"), island, stay?.name);
    return;
  }
  if (stay || d.service != null) {
    const point = stay ? stayPoints.find(p => p[5] === stay) : servicePoints[d.service];
    if (!point) return;
    if (dialog.open) dialog.close();
    applyFilter(point[1], point[0]);
    return;
  }
  if (d.close !== undefined) dialog.close();
  if (d.tab) {
    const fromMenu = b.closest("#menu-sheet") || dialog.open;
    if (dialog.open) dialog.close();
    showTab(d.tab);
    if (fromMenu) ($("#nav [aria-current]") || $("#menu-button")).focus();
  }
  if (d.section) {
    record("handbook","select");
    section = d.section;
    navigation.changed();
    renderPage();
    page.scrollTop = 0;
    page.querySelector('[data-section][aria-pressed="true"]').focus({preventScroll:true});
  }
  if (d.island === visibleIsland) return;
  if (d.island && serviceCategory) {
    maps.fit(d.island, true);
  } else if (d.island) {
    setCardOpen(false);
    maps.fit(d.island, true);
  }
  if (d.place) {
    const fromSaved = tab === "Saved" && page.contains(b);
    const fromPlanner = d.plannerStop !== undefined;
    const cardWasOpen = explore.hasAttribute("data-card-open");
    const place = byId(d.place);
    if (dialog.open) dialog.close();
    selectPlace(place, false, true);
    maps.focusPlace(place, cardWasOpen, fromSaved ? "saved" : fromPlanner ? "planner" : "search");
  }
  if (d.save !== undefined) {
    const id = selected.id;
    const pressed = pendingSaves.get(id)?.pressed ?? (b.getAttribute("aria-pressed") === "true");
    const intent = {pressed: !pressed};
    pendingSaves.set(id, intent);
    void editSaved(intent.pressed ? "save" : "remove", id).finally(() => {
      if (pendingSaves.get(id) === intent) pendingSaves.delete(id);
    });
  }
  if (d.detail) showCardSection(b);
  if (d.searchpage) {
    searchPage += Number(d.searchpage);
    results();
  }
});
dialog.addEventListener("click", (e) => {
  if (e.target === dialog) dialog.close();
});
updateNav();
let atlasModule;
function loadAtlas() {
  return atlasModule ??= import("./atlas.js").catch(error => {
    atlasModule = undefined;
    throw error;
  });
}
$("#app").addEventListener("welcome-finished", () => { void loadAtlas().catch(() => {}); }, {once:true});
function prepareMap() {
  if (maps || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  // Overlap setup with the existing compositor transition. The map is still
  // mounted by the normal entry path, which handles unavailable assets.
  document.querySelector(".tour-map-camera img").loading = "eager";
  void loadAtlas().catch(() => {});
  void import("./animated-ocean.js").then(({warmSea}) => warmSea()).catch(() => {});
}
$("#open-guide").addEventListener("click", prepareMap);
const showMenu = setupNavMotion(async point => {
  const {atlas} = await loadAtlas();
  maps ??= atlas(selectPlace, showVisibleIsland, () => setCardOpen(false), mapAppearance, navigation.changed);
  setCardOpen(false);
  showTab("Map", {restoreCard:false});
  routeOrigin=point || undefined;
  maps.setWaypoint(point);
  navigation.start();
}, populateMenu, prepareMap);
const navigation = guideHistory({
  app: $("#app"), menu: $("#menu-sheet"), dialog, explore, filters, showMenu,
  read() {
    const card = tab === "Map" && explore.hasAttribute("data-card-open");
    const dish = tab === "Handbook" && section === "Food" ? page.lastElementChild?.dataset.dish : undefined;
    return { tab, section, card, dish, activity: tab === "Map" ? activity : "",
      popup: tab === "Map" ? maps.popupId() : "",
      place: card && !serviceCategory ? selected.id : "",
      panel: card && $("#card [aria-selected=true]")?.dataset.detail,
      scroll: page.hidden ? 0 : tab === "Settings" ? settingsScroll.scrollTop : page.scrollTop };
  },
  restore(view) {
    const fromSettings = tab === "Settings";
    if (view.tab !== "Map") {
      if (view.tab === "Handbook" && view.section === "Food" && tab === view.tab && section === view.section) {
        selectDish(page.lastElementChild, view.dish);
        page.scrollTop = view.scroll;
        return;
      }
      section = view.section;
      showTab(view.tab);
      if (view.dish) selectDish(page.lastElementChild, view.dish);
      (tab === "Settings" ? settingsScroll : page).scrollTop = view.scroll;
      const target = tab === "Settings" ? settingsBack : fromSettings ? $("#settings") :
        $("#nav [aria-current]") || $("#menu-button");
      target.focus({preventScroll:true});
      return;
    }
    if (tab !== "Map") showTab("Map");
    const service = view.popup !== "waypoint" && view.popup;
    if (maps.popupId() !== view.popup) maps.dismissPopup();
    if (view.activity !== activity) applyFilter(view.activity, service);
    if (view.place) {
      const place = byId(view.place);
      const cardWasOpen = explore.hasAttribute("data-card-open");
      const refocus = selected !== place || !cardWasOpen;
      selectPlace(place, false, refocus);
      if (refocus) maps.focusPlace(place, cardWasOpen, "search");
      if (view.panel) showCardSection($("#tab-" + view.panel));
    } else setCardOpen(view.card);
    if (view.popup && maps.popupId() !== view.popup) {
      if (service) maps.focusService(service);
      else maps.locate();
    }
    $(fromSettings ? "#settings" : "#map").focus({preventScroll:true});
  },
});
new ResizeObserver(() => {
  if (tab === "Map") maps?.fitOnResize(visibleIsland);
}).observe($("#atlas"));
window.addEventListener("malaga:saved-result", ({detail}) => {
  record("saved", detail.action === "merge" ? "commit" : detail.action, detail.outcome, {ms:Math.round(detail.durationMs), fault:detail.fault});
});
