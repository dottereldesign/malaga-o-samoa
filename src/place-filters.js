import {icon} from "./icons.js";
import {animateGuideIcon, guideIcon} from "./guide-icons.js";
import {normalizeSearch} from "./guide-rules.js";
import {t} from "./i18n.js";
import "./place-filters.css";

// Keep the data keys used by pins, search and history independent of their labels.
const quick = [
  ["", "island-map"], ["Swimming", "swim", "beach pool snorkel"],
  ["Walks & views", "hills", "hike lookout waterfall"], ["Culture & heritage", "fale", "history museum"],
  ["Food & markets", "market", "eat"], ["Accommodation", "bed", "hotel stay resort fale"],
  ["Tours & activities", "tickets"],
];
const groups = [
  ["Getting Around", "car", [
    ["Transport", "ship", "boat port ferry"], ["Airports", "plane", "flight"],
    ["Bus stops", "bus"], ["Taxi stands", "taxi", "cab"], ["Fuel stations", "fuel", "petrol gas"],
  ]],
  ["Essentials", "luggage", [
    ["Banks & ATMs", "wallet", "cash money"], ["Internet access", "wifi", "wi-fi wifi"],
    ["Public toilets", "wc", "wc restroom bathroom"], ["Visitor information", "information", "tourist"],
  ]],
  ["Health & safety", "shield", [
    ["Medical care", "aid", "hospital pharmacy clinic doctor emergency"],
    ["Police stations", "shield", "emergency"],
  ]],
  ["More places", "sign", [
    ["Sports facilities", "ball", "stadium"], ["Other places", "marker"],
  ]],
];
export function filterLabel(key) {
  return key === "Transport" ? "Ferry terminals" : key || "All guide places";
}

export function setupPlaceFilters(explore, trigger, getSelection, select) {
  const root = explore.querySelector("#place-filters");
  const drawer = root.querySelector(".filter-drawer");
  const close = root.querySelector("[data-dismiss-filters]");
  const search = root.querySelector("input");
  const list = root.querySelector(".filter-list");
  const atlas = explore.querySelector("#atlas");
  const card = explore.querySelector("#card");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const keywords = new Map();
  const options = new Map();
  let noMatches, drag;
  close.innerHTML = icon("close", 19);
  search.insertAdjacentHTML("beforebegin", icon("search",18));

  function choice([key, drawing, aliases = ""], group = "") {
    keywords.set(key, [filterLabel(key), key, group, aliases]);
    const art = key ? guideIcon(drawing) : icon(drawing, 32);
    return `<button type="button" data-filter="${key}">${art}<span>${filterLabel(key)}</span></button>`;
  }
  function build() {
    list.innerHTML = `<div class="filter-quick">${quick.map(item => choice(item)).join("")}</div>
      ${groups.map(([title, drawing, items]) => {
        const examples = items.slice(0, 2).map(([key]) => filterLabel(key)).join(" · ");
        return `<details>
          <summary>${guideIcon(drawing)}<span><strong>${title}</strong><small>${examples}</small></span>${icon("chevronRight", 17)}</summary>
          <div>${items.map(item => choice(item, title)).join("")}</div>
        </details>`;
      }).join("")}
      <p role="status" hidden>No matching filters</p>`;
    noMatches = list.querySelector("[role=status]");
    for (const option of list.querySelectorAll("[data-filter]")) options.set(option.dataset.filter, option);
    for (const group of list.querySelectorAll("details")) {
      group.addEventListener("toggle", () => {
        if (!group.open || root.inert || list.hasAttribute("data-searching")) return;
        for (const other of list.querySelectorAll("details[open]"))
          if (other !== group) other.open = false;
        // An expanded group at the foot of the drawer must reveal its choices.
        group.scrollIntoView({block:"nearest", behavior:reduced.matches ? "instant" : "smooth"});
      });
    }
  }
  function searchChoices() {
    const terms = normalizeSearch(search.value).split(/\s+/);
    const searching = !!terms[0];
    list.toggleAttribute("data-searching", searching);
    const selected = options.get(getSelection());
    for (const group of list.querySelectorAll("details")) group.open = searching || group.contains(selected);
    let count = 0;
    for (const [key, option] of options) {
      const labels = keywords.get(key);
      const words = searching && normalizeSearch([...labels, ...labels.map(t)].join(" "));
      option.hidden = searching && !terms.every(term => words.includes(term));
      if (!option.hidden) count++;
    }
    noMatches.hidden = count !== 0;
    list.scrollTop = 0;
  }
  function show(open, focus = true) {
    if (open === !root.inert) return;
    if (open) {
      if (!options.size) build();
      search.value = "";
      searchChoices();
      const current = getSelection();
      for (const [key, option] of options) option.setAttribute("aria-pressed", String(current === key));
    }
    root.inert = !open;
    explore.toggleAttribute("data-filters-open", open);
    trigger.setAttribute("aria-expanded", String(open));
    atlas.inert = open;
    card.inert = open || !explore.hasAttribute("data-card-open");
    if (open) {
      close.focus({preventScroll:true});
      options.get(getSelection())?.scrollIntoView({block:"nearest"});
    } else if (focus) trigger.focus({preventScroll:true});
  }
  search.oninput = searchChoices;
  search.onkeydown = event => {
    if (event.key !== "Enter" || event.isComposing) return;
    const found = list.querySelectorAll("[data-filter]:not([hidden])");
    if (found.length === 1) {
      // Selecting returns focus to the map trigger. Consume Enter here so
      // its native click cannot immediately open the drawer a second time.
      event.preventDefault();
      found[0].click();
    }
  };
  trigger.onclick = () => {
    animateGuideIcon(trigger);
    show(true);
  };
  root.addEventListener("click", event => {
    if (root.inert) return;
    const button = event.target.closest("[data-filter]");
    if (button) {
      show(false);
      select(button.dataset.filter);
    } else if (event.target === root || close.contains(event.target)) show(false);
  });
  document.addEventListener("click", event => {
    if (!root.inert && !root.contains(event.target)) show(false, false);
  }, true);
  document.addEventListener("keydown", event => {
    if (root.inert || event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    show(false);
  }, true);
  function animate(event) {
    const item = event.target.closest("summary, [data-filter]");
    if (item && !item.contains(event.relatedTarget)) animateGuideIcon(item);
  }
  list.addEventListener("pointerover", animate);
  list.addEventListener("focusin", animate);

  // Let the browser own vertical scrolling and text selection. Capture only
  // deliberate rightward pulls so taps activate once, even on a moving list.
  drawer.addEventListener("pointerdown", event => {
    if (event.isPrimary && event.button === 0 && !event.target.closest("input"))
      drag = {id:event.pointerId, x:event.clientX, y:event.clientY};
  });
  drawer.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = Math.abs(event.clientY - drag.y);
    if (!drag.active) {
      if (dy > 8 || dx < -8) { drag = null; return; }
      if (dx < 10 || dx < dy * 1.35) return;
      drag.active = true;
      drawer.setPointerCapture(event.pointerId);
      drawer.setAttribute("data-pulling", "");
    }
    if (!reduced.matches) drawer.style.transform = `translateX(${Math.max(dx,0)}px)`;
  });
  function release(event) {
    if (event.pointerId !== drag?.id) return;
    const dismiss = drag.active && event.type === "pointerup" && event.clientX - drag.x > drawer.clientWidth * .22;
    drag = null;
    drawer.removeAttribute("data-pulling");
    drawer.style.removeProperty("transform");
    if (dismiss) show(false);
  }
  for (const event of ["pointerup","pointercancel","lostpointercapture"]) drawer.addEventListener(event, release);
  return { show, get open() { return !root.inert; } };
}
