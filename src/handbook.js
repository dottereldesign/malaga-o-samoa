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
  ["sunday"], ["photos"], ["beach"], ["tipping"],
];

function customPage(index) {
  const [image, intro] = customs[index];
  const isMat = image === "mat";
  const item = isMat ? notes.find(n => n.year === 2019) : note(image);
  const title = isMat ? "The fine mat" : item.title;
  return `<article class="custom-story" data-art="${image}">
    <div class="custom-art" data-number="${count(index + 1)} / ${count(customs.length)}">${art(image)}</div>
    <div class="custom-copy">
      <div class="book-kicker"><span>Customs</span> ${count(index + 1)} / ${count(customs.length)}</div>
      <h2>${title}</h2>
      <div class="custom-intro">${intro ?? item.intro}</div>
      <p>${item.body}</p>
    </div>
  </article>`;
}

const englishTitles = new Set(["puaa","german-buns","taro-chips","banana-chips"]);
const dishLanguage = id => englishTitles.has(id) ? "" : ' lang="sm" translate="no"';

const dishes = [
  ["banana-chips", "Banana chips", "Crunchy slices of fried banana with a touch of salt."],
  ["faalifu-fai", "Faʻalifu faʻi", "Green bananas cooked in coconut cream as a savoury side."],
  ["faalifu-talo", "Faʻalifu talo", "Tender pieces of taro in a rich coconut sauce."],
  ["faapapa", "Faʻapāpā", "Dense coconut bread with grated coconut in the dough."],
  ["faausi", "Faʻausi", "Pieces of coconut bread coated in a glossy coconut caramel."],
  ["faiai-elegi", "Faiʻai elegi", "Fish in coconut cream with onion. Try scooping it up with taro."],
  ["faiai-fee", "Faiʻai feʻe", "Octopus simmered in coconut cream, sometimes served in a coconut shell."],
  ["german-buns", "German buns", "Soft buns with a filling of sweet caramelised coconut."],
  ["keke-puaa", "Keke puaʻa", "A soft steamed bun filled with savoury pork and soy sauce."],
  ["keke-saiga", "Keke saiga", "Firm, flower-shaped biscuits made from two different doughs."],
  ["koko-alaisa", "Koko alaisa", "A breakfast bowl of rice cooked with Samoan cocoa and coconut milk."],
  ["koko-samoa", "Koko Samoa", "A hot cocoa drink made from roasted and ground Samoan cacao beans."],
  ["masi-popo", "Masi popo", "Crisp coconut biscuits, often sold by the bag."],
  ["niu", "Niu", "Drink the cool water, then scoop out the soft flesh."],
  ["oka", "Oka", "Fresh fish, lime and coconut cream, served chilled."],
  ["paifala", "Paifala", "A half-moon pastry filled with sweet pineapple."],
  ["palolo", "Palolo", "A seasonal reef worm delicacy gathered in October or November. Try it fried with eggs."],
  ["palusami", "Palusami", "Tender taro leaves wrapped around coconut cream."],
  ["panikeke", "Panikeke", "Round fried pancakes with a golden crust and a fluffy centre."],
  ["pani-popo", "Pani popo", "Soft bread rolls baked in a pool of sweet coconut sauce."],
  ["sapasui", "Sapasui", "Glass noodles tossed with meat, vegetables, ginger and soy sauce."],
  ["siamu-popo", "Siamu popo", "A thick coconut jam to spread on bread."],
  ["sua-fai", "Sua faʻi", "Ripe bananas give this thick soup of sago and coconut milk its sweetness."],
  ["supo-esi", "Supo esi", "Sweet papaya soup with coconut milk, often served at breakfast."],
  ["taro-chips", "Taro chips", "Thin slices of taro fried crisp and sprinkled with salt."],
  ["ulu", "ʻUlu", "Breadfruit, baked until tender or fried in crisp slices."],
  ["puaa", "Umu pork", "Pork roasted over hot stones in the umu."],
  ["vaisalo", "Vaisalo", "A sweet, chilled porridge made with young coconut."],
];

// The first two columns are the paper and ink. The last two select a
// cutout tile and the type size fitted to the longest word (in cqw).
const foodArt = {
  "banana-chips": ["#ffab85", "#53052d", 6, 11.6],
  "faalifu-fai": ["#176655", "#ffebcc", 11, 11.5],
  "faalifu-talo": ["#fbc653", "#511434", 26, 11.5],
  faapapa: ["#b73148", "#ffedcf", 8, 9.5],
  faausi: ["#f895a0", "#580626", 27, 12.5],
  "faiai-elegi": ["#095064", "#fff0cf", 17, 14],
  "faiai-fee": ["#88d8c1", "#173b45", 19, 15],
  "german-buns": ["#ffc378", "#690d30", 14, 11.5],
  "keke-puaa": ["#753759", "#ffebcc", 13, 14],
  "keke-saiga": ["#ff8592", "#54032a", 20, 14],
  "koko-alaisa": ["#f5bc71", "#53052d", 24, 14],
  "koko-samoa": ["#502138", "#ffe4bd", 22, 13],
  "masi-popo": ["#78c8ba", "#103d45", 12, 15],
  niu: ["#ffa27f", "#500029", 1, 22],
  oka: ["#ed4700", "#ffebcf", 2, 23],
  paifala: ["#ff8299", "#530428", 4, 13],
  palolo: ["#dc465b", "#fff0d3", 21, 14.5],
  palusami: ["#b9d56b", "#193e31", 9, 9.7],
  panikeke: ["#154e47", "#ffe8bd", 25, 9.6],
  "pani-popo": ["#ffb652", "#601031", 10, 15],
  sapasui: ["#922244", "#ffedcf", 3, 11.7],
  "siamu-popo": ["#ffc0a2", "#5f1831", 5, 14],
  "sua-fai": ["#78d3c3", "#173753", 23, 17],
  "supo-esi": ["#ff9565", "#5d1232", 16, 15],
  "taro-chips": ["#67426b", "#ffedcf", 18, 14.5],
  ulu: ["#b6dc83", "#143f3b", 15, 21],
  puaa: ["#ffbd92", "#67142b", 30, 15],
  vaisalo: ["#19737b", "#fff0d1", 28, 12.5],
};

function motif(tile, extra = "") {
  const x = (tile % 4) * 100 / 3, y = (Math.floor(tile / 4) % 4) * 100 / 3;
  return `<i aria-hidden="true" class="cutout ${tile >= 16 ? "island" : ""} ${extra}" style="background-position:${x}% ${y}%"></i>`;
}

function wave(flip = false) {
  return `<svg class="food-wave" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
    <path ${flip ? 'transform="translate(100) scale(-1 1)"' : ""} d="M0 9C23 7 17 15 54 5S88 4 100 5V12H0Z"/>
  </svg>`;
}

function foodTheme(id) {
  const [paper, ink] = foodArt[id];
  return `--paper-food:${paper};--ink-food:${ink}`;
}

function ingredients(image) {
  const points = image === "oka" ? [
    ["Tuna", 20, 10, 26, 48], ["Lime", 88, 11, 77, 30], ["Coconut cream", 82, 90, 76, 67],
  ] : [["Taro leaves", 20, 10, 40, 34], ["Coconut cream", 82, 89, 68, 62]];
  return points.map(([label, x, y, endX, endY]) => `
    <svg class="food-leader" viewBox="0 0 100 100" aria-hidden="true">
      <line x1="${x}" y1="${y}" x2="${endX}" y2="${endY}" />
      <circle cx="${endX}" cy="${endY}" r="1" />
    </svg><span class="food-label" style="--x:${x}%;--y:${y}%">${label}</span>`).join("");
}

function dishPage(image) {
  const [, title, description] = dishes.find(([id]) => id === image);
  const item = note(image);
  const labels = image === "oka" || image === "palusami" ? ingredients(image) : "";
  const order = image === "niu" ? `<div class="dish-order"><h3>How to order</h3>
    <strong lang="sm">${coconutOrder[1]}</strong><span>${coconutOrder[0]}</span></div>` : "";
  const size = Math.min(33, 138 / title.length);
  return `<button class="dish-back">${icon("prev",24)}<span>Food</span></button>
    <h2${dishLanguage(image)} style="--title-size:${size}cqw">${title}</h2>
    <div class="dish-art">${wave()}<div class="food-plate">${art(image)}${labels}</div></div>
    <div class="dish-copy"><p>${description}</p>
      ${item ? `<h3>${item.title}</h3><p>${item.body}</p>` : ""}
      ${order}
    </div>
    <div class="dish-foot" aria-hidden="true">${wave()}${motif(3)}${motif(image === "oka" ? 1 : foodArt[image][2])}</div>`;
}

// Leave the offline thumbnail in place until the full image has loaded.
function loadDishPhoto(thumbnail, id) {
  const photo = new Image();
  photo.alt = "";
  photo.draggable = false;
  photo.onload = () => thumbnail.replaceWith(photo);
  photo.src = `${import.meta.env.BASE_URL}assets/handbook/food/${id}.webp`;
}

export function selectDish(panel, image) {
  const [list, detail] = panel.querySelector(".food-frame").children;
  const previous = panel.dataset.dish;
  if (image && detail.dataset.art !== image) {
    detail.dataset.art = image;
    detail.style.cssText = foodTheme(image);
    detail.innerHTML = dishPage(image);
    loadDishPhoto(detail.querySelector("img"), image);
  }
  if (image) panel.dataset.dish = image;
  else delete panel.dataset.dish;
  const page = panel.parentElement;
  if (image && !previous) {
    list.dataset.scroll = page.scrollTop;
    // Keep the outgoing page aligned with the viewport during both slide directions.
    panel.style.setProperty("--list-scroll", `${page.scrollTop}px`);
  }
  list.inert = !!image;
  detail.inert = !image;
  page.scrollTop = image ? 0 : Number(list.dataset.scroll || 0);
  const target = image ? detail.firstElementChild : list.querySelector(`[data-food="${previous}"]`);
  target?.focus({preventScroll:true});
}

function food(panel, navigation) {
  panel.innerHTML = `<div class="food-frame"><div class="food-list">
    <div class="food-cover"><span>Handbook</span><h2>Food</h2>${motif(0)}</div>
    ${dishes.map(([id,title],i) => `<button data-food="${id}" class="${title.includes(" ") ? "two-line" : ""}" style="${foodTheme(id)};--name-size:${foodArt[id][3]}cqw">
      ${wave(i % 2 === 1)}${motif(foodArt[id][2])}${id === "niu" ? motif(4, "sprig") : ""}
      ${art(id)}<strong${dishLanguage(id)}>${title}</strong>
    </button>`).join("")}</div><article class="dish-story" inert></article></div>`;
  const photos = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      photos.unobserve(target);
      loadDishPhoto(target.querySelector("img"), target.dataset.food);
    }
  }, {root: panel.parentElement, rootMargin: "160px 0px"});
  panel.querySelectorAll("[data-food]").forEach(row => photos.observe(row));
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
  return () => photos.disconnect();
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
