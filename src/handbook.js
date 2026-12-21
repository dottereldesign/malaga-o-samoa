import { notes } from "./content.js";
import { showCurrency } from "./currency.js";
import { showPhrasebook, coconutOrder } from "./phrasebook.js";
import { icon } from "./icons.js";
import "./handbook.css";

const art = name => `<img src="${import.meta.env.BASE_URL}assets/handbook/${name}.webp" alt="" draggable="false">`;
const note = id => notes.find(item => item.id === id);
const count = number => String(number).padStart(2, "0");
const arrow = direction => `<button type="button" data-turn="${direction}" aria-label="${direction < 0 ? "Previous page" : "Next page"}">${icon(direction < 0 ? "prev" : "next", 24)}</button>`;

function disclosure(item, summary = item.title, content = "") {
  return `<details class="handbook-note" name="handbook-notes"><summary>${summary}${icon("down")}</summary>
    <p>${item.body}</p>${content}</details>`;
}

const customs = [
  ["evening", "When the bell sounds, pause for evening prayers."],
  ["mat", "The gift of an ʻie Samoa connects families across generations."],
  ["village", "Let your host show you where to sit."],
  ["coast", "A story from the western tip of Savaiʻi."],
  ["sunday"], ["photos", null, "places/fugalei"], ["beach", null, "places/lalomanu"], ["tipping", null, "handbook/basket"],
];

function customPage(index) {
  const [image, intro, asset] = customs[index];
  const isMat = image === "mat";
  const item = isMat ? notes.find(n => n.year === 2019) : note(image);
  const title = isMat ? "The fine mat" : item.title;
  return `<article class="custom-story" data-art="${image}">
    ${isMat ? "" : asset ? `<img src="${import.meta.env.BASE_URL}assets/${asset}.webp" alt="" draggable="false">` : art(image)}
    <div class="custom-copy">
      <div class="book-kicker"><span>Customs</span> ${count(index + 1)} / ${count(customs.length)}</div>
      ${disclosure(item, `<h2>${title}</h2>${isMat ? art(image) : ""}<span>${intro ?? item.intro}</span>`)}
    </div>
  </article>`;
}

const dishes = [
  ["oka", "Oka", "Fresh fish, lime and coconut cream, served chilled."],
  ["palusami", "Palusami", "Tender taro leaves wrapped around coconut cream."],
  ["umu", "Inside the umu", "Hot stones and broad leaves turn an outdoor oven into a feast."],
  ["niu", "Niu", "Drink the cool water, then scoop out the soft flesh."],
];

function ingredients(image) {
  const points = image === "oka" ? [
    ["Tuna", 14, 14, 30, 34], ["Lime", 84, 9, 70, 28], ["Coconut cream", 83, 90, 70, 75],
  ] : [["Taro leaves", 17, 15, 35, 34], ["Coconut cream", 83, 90, 58, 57]];
  return points.map(([label, x, y, endX, endY]) => `
    <svg class="food-leader" viewBox="0 0 100 100" aria-hidden="true">
      <line x1="${x}" y1="${y}" x2="${endX}" y2="${endY}" />
      <circle cx="${endX}" cy="${endY}" r="1" />
    </svg><span class="food-label" style="--x:${x}%;--y:${y}%">${label}</span>`).join("");
}

function dishPage(image) {
  const [, title, description] = dishes.find(([id]) => id === image);
  const heading = `<h2 lang="sm" translate="no">${title}</h2>`;
  let content;
  if (image === "umu") {
    content = `<h2>${title}</h2>${art(image)}<p>${description}</p>`;
  } else if (image === "niu") {
    content = `<div class="dish-heading">${heading}</div>${art(image)}
      <div class="fruit-copy"><strong>Young coconut</strong><p>${description}</p>
        <details><summary>How to order${icon("down")}</summary>
          <span lang="sm">${coconutOrder[1]}</span><span>${coconutOrder[0]}</span>
        </details>
      </div>`;
  } else {
    content = `<div class="dish-heading">${heading}</div>
      <div class="food-plate">${art(image)}${ingredients(image)}</div><p>${description}</p>`;
  }
  const item = note(image);
  return `<button class="dish-back">${icon("prev",22)}<span>Back</span></button>
    ${content}${item ? disclosure(item) : ""}`;
}

export function selectDish(panel, image) {
  const [list, detail] = panel.firstElementChild.children;
  const previous = panel.dataset.dish;
  if (image && detail.dataset.art !== image) {
    detail.dataset.art = image;
    detail.innerHTML = dishPage(image);
  }
  if (image) panel.dataset.dish = image;
  else delete panel.dataset.dish;
  list.inert = !!image;
  detail.inert = !image;
  panel.parentElement.scrollTop = 0;
  const target = image ? detail.firstElementChild : list.querySelector(`[data-food="${previous}"]`);
  target?.focus({preventScroll:true});
}

function food(panel, navigation) {
  panel.innerHTML = `<div class="food-frame"><div class="food-list">${dishes.map(([id,title]) =>
    `<button data-food="${id}">${art(id)}<strong${id === "umu" ? "" : ' lang="sm" translate="no"'}>${title}</strong>
      ${id === "niu" ? "<small>Young coconut</small>" : ""}${icon("next",26)}</button>`
  ).join("")}</div><article class="dish-story" inert></article></div>`;
  function change(id) {
    if (id) navigation.remember();
    selectDish(panel,id);
    navigation.changed();
  }
  panel.onclick = e => {
    const row = e.target.closest("[data-food]");
    if (row && !panel.dataset.dish) change(row.dataset.food);
    else if (e.target.closest(".dish-back") && panel.dataset.dish) change();
  };
  swipe(panel, (step, row) => {
    if (step === 1 && row && !panel.dataset.dish) change(row.dataset.food);
    if (step === -1 && panel.dataset.dish) change();
  });
}

// Keep the controls mounted and only draw the neighbouring page during a drag.
function stories(panel) {
  panel.innerHTML = `<div class="chapter-book">
    <div class="chapter-stage"><div class="chapter" aria-live="polite" aria-atomic="true"></div></div>
    <div class="chapter-foot">${arrow(-1)}
      <div class="chapter-progress" aria-hidden="true">${customs.map(() => "<i></i>").join("")}</div>${arrow(1)}
    </div>
  </div>`;
  const book = panel.firstElementChild, stage = book.firstElementChild, chapter = stage.firstElementChild;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const bars = book.querySelectorAll(".chapter-progress i");
  let index = 0, drag, preview;
  const wrap = i => (i + customs.length) % customs.length;
  function update() {
    book.dataset.theme = customs[index][0];
    bars.forEach((bar, i) => bar.classList.toggle("read", i <= index));
  }
  function clearPreview() {
    preview?.remove();
    preview = null;
    chapter.style.transform = "";
  }
  const timing = {duration:380, easing:"cubic-bezier(.22,.75,.22,1)"};
  const translation = fraction => `translateX(${fraction*100}%)`;
  function slideOut(node, from, to) {
    node.animate([{transform:translation(from)}, {transform:translation(to)}], timing).onfinish = () => node.remove();
  }
  function turn(step, fraction = 0) {
    const incoming = preview;
    preview = null;
    chapter.style.transform = "";
    chapter.getAnimations().forEach(a => a.cancel());
    const moving = !reduced.matches && (step || fraction);
    if (step) {
      if (moving) {
        const old = chapter.firstElementChild;
        old.classList.add("chapter-away");
        old.inert = true;
        stage.append(old);
        slideOut(old, fraction, -step);
      }
      index = wrap(index + step);
      if (incoming && incoming.dataset.art === customs[index][0]) {
        incoming.classList.remove("chapter-away");
        incoming.inert = false;
        incoming.style.transform = "";
        chapter.replaceChildren(incoming);
      } else {
        incoming?.remove();
        chapter.innerHTML = customPage(index);
      }
      panel.parentElement.scrollTop = 0;
      update();
    }
    if (!step && incoming) {
      const side = Math.sign(-fraction);
      slideOut(incoming, side + fraction, side);
    }
    if (moving) chapter.animate([{transform:translation(step + fraction)}, {transform:"none"}], timing);
  }
  chapter.innerHTML = customPage(0);
  update();
  for (const button of book.querySelectorAll("[data-turn]")) button.onclick = () => turn(Number(button.dataset.turn));
  book.onpointerdown = e => {
    if (drag || !e.isPrimary || e.button !== 0 || e.target.closest("button,a")) return;
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY, width:book.clientWidth, offset:0};
  };
  book.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.locked) {
      if (Math.max(Math.abs(dx),Math.abs(dy)) < 9) return;
      if (Math.abs(dx) < Math.abs(dy)*1.25) { drag = null; return; }
      drag.locked = true;
      if (e.isTrusted) book.setPointerCapture(e.pointerId);
    }
    if (reduced.matches) return;
    const step = dx < 0 ? 1 : -1;
    if (drag.step !== step) {
      clearPreview();
      stage.insertAdjacentHTML("beforeend",customPage(wrap(index+step)));
      preview = stage.lastElementChild;
      preview.classList.add("chapter-away");
      preview.inert = true;
      drag.step = step;
    }
    drag.offset = Math.max(-1,Math.min(1,dx/drag.width));
    chapter.style.transform = translation(drag.offset);
    preview.style.transform = translation(step + drag.offset);
  };
  function finish(e) {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    const advance = e.type === "pointerup" && Math.abs(dx) >= Math.min(54,drag.width*.15) && (drag.locked || Math.abs(dx)>Math.abs(dy)*1.25);
    const offset = drag.offset;
    drag = null;
    if (advance || offset) turn(advance ? (dx < 0 ? 1 : -1) : 0,offset);
    else clearPreview();
  }
  book.onpointerup = book.onpointercancel = finish;
  book.onlostpointercapture = e => { if (e.target === book) finish(e); };
}

// Leave vertical scrolling, zoom and text selection to the browser.
function swipe(surface, turn) {
  let start;
  surface.onpointerdown = e => {
    start = e.isPrimary && e.pointerType !== "mouse" && !e.target.closest("button:not([data-food]), a, select, input")
      ? {x:e.clientX, y:e.clientY, id:e.pointerId, time:e.timeStamp, row:e.target.closest("[data-food]")} : null;
  };
  surface.onpointercancel = () => { start = null; };
  surface.onpointerup = e => {
    if (start?.id !== e.pointerId) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    const {row, time} = start;
    start = null;
    // After a fast swipe some touch browsers consume the next click to stop inertia.
    // Let the native click run first, then handle an otherwise missed stationary tap.
    if (row && Math.hypot(dx, dy) < 8 && e.timeStamp - time < 450) {
      requestAnimationFrame(() => {
        if (row.isConnected && !row.closest("[inert]")) row.click();
      });
    } else if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 1.6)) {
      turn(dx < 0 ? 1 : -1, row);
    }
  };
}

function essentials(panel, openMap) {
  const emergency = note("emergency");
  const services = [["medical", "Medical care"], ["shield", "Police stations"], ["info", "Visitor information"]];
  panel.innerHTML = `<div class="help-guide">
    <h2>Quick help</h2>
    ${disclosure(emergency, `${icon("phone", 40)}<span>${emergency.title}</span>`, '<a href="tel:+685911" translate="no">+685 911</a>')}
    <div class="help-grid">${services.map(([glyph, name]) =>
      `<button data-map-filter="${name}">${icon(glyph,52)}<span>${name}</span></button>`).join("")}
      <button data-tab="Getting Around">${icon("bus",52)}<span>Getting Around</span></button>
    </div>
    <button class="help-map" data-map-filter="">${icon("pin",26)}<span>Visitor services</span>${icon("next",24)}</button>
    ${disclosure(note("fees"))}
    ${disclosure(note("ferry"))}
  </div>`;
  for (const button of panel.querySelectorAll("[data-map-filter]")) button.onclick = () => openMap(button.dataset.mapFilter);
}

export function showHandbook(panel, section, openMap, navigation) {
  switch (section) {
    case "Customs": return stories(panel);
    case "Food": return food(panel, navigation);
    case "Language": return showPhrasebook(panel, disclosure(note("greetings")));
    case "Essentials": return essentials(panel, openMap);
    case "Currency": return showCurrency(panel);
  }
}
