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
    <div class="custom-art">${art(image)}</div>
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
    <div class="dish-art"><div class="food-plate">${art(image)}${labels}</div></div>
    <div class="dish-copy"><p>${description}</p>
      ${item ? `<h3>${item.title}</h3><p>${item.body}</p>` : ""}
      ${order}
    </div>
    <div class="dish-foot" aria-hidden="true"></div>`;
}

// Leave the offline thumbnail in place until the full image has loaded.
function loadPhoto(thumbnail, id, folder = "food") {
  const photo = new Image();
  photo.alt = "";
  photo.draggable = false;
  photo.onload = () => thumbnail.replaceWith(photo);
  photo.src = `${import.meta.env.BASE_URL}assets/handbook/${folder}/${id}.webp`;
}

export function selectDish(panel, image) {
  const [list, detail] = panel.querySelector(".food-frame").children;
  const previous = panel.dataset.dish;
  if (image && detail.dataset.art !== image) {
    detail.dataset.art = image;
    detail.innerHTML = dishPage(image);
    loadPhoto(detail.querySelector("img"), image);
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
    <div class="food-cover"><span>Handbook</span><h2>Food</h2></div>
    ${dishes.map(([id,title]) => `<button data-food="${id}">
      ${art(id)}<strong${dishLanguage(id)}>${title}</strong>
    </button>`).join("")}</div><article class="dish-story" inert></article></div>`;
  const photos = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      photos.unobserve(target);
      loadPhoto(target.querySelector("img"), target.dataset.food);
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
  return () => photos.disconnect();
}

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

  let index = 0;
  function draw() {
    chapter.innerHTML = customPage(index);
    loadPhoto(chapter.querySelector("img"), customs[index][0], "fog-fern");
    bars.forEach((bar, i) => bar.classList.toggle("read", i <= index));
  }
  draw();
  book.onclick = e => {
    if (e.target.closest("a")) return;
    const arrow = e.target.closest("[data-turn]");
    const {left, width} = book.getBoundingClientRect();
    const step = arrow ? Number(arrow.dataset.turn) : (e.clientX < left + width / 2 ? -1 : 1);
    const old = chapter.firstElementChild;
    index = (index + step + customs.length) % customs.length;
    draw();
    panel.parentElement.scrollTop = 0;
    if (reduced.matches) return;
    chapter.getAnimations().forEach(a => a.cancel());
    old.classList.add("chapter-away");
    old.inert = true;
    stage.append(old);
    const timing = {duration:380, easing:"cubic-bezier(.22,.75,.22,1)"};
    const shift = n => ({transform:"translateX(" + n*100 + "%)"});
    old.animate([shift(0), shift(-step)], timing).onfinish = () => old.remove();
    chapter.animate([shift(step), shift(0)], timing);
  };
}

// Use the same navigation path as a topic tap, including scroll and focus reset.
export function enableTopicSwipes(page, renderTopic) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let start, suppressClick, pendingTap, preview, dispose, settling, underline;
  function reset() {
    settling?.cancel();
    settling = start = pendingTap = null;
    dispose?.();
    dispose = null;
    preview?.remove();
    preview = null;
    underline?.remove();
    underline = null;
  }
  // Interpolate the actual button bounds so longer labels widen the line as it moves.
  function lineTransform(progress) {
    const {distance, scale} = start;
    return `translateX(${distance * progress}px) scaleX(${1 + (scale - 1) * progress})`;
  }
  function move(dx) {
    const {active, width, panels} = start;
    const side = dx < 0 ? 1 : -1;
    const next = side > 0 ? active.nextElementSibling : active.previousElementSibling;
    if (start.next !== next) {
      dispose?.();
      dispose = null;
      preview?.remove();
      preview = null;
      start.next = next;
      const from = active.getBoundingClientRect();
      const to = next?.getBoundingClientRect() ?? from;
      start.distance = to.left - from.left;
      start.scale = to.width / from.width;
      if (next) {
        preview = document.createElement("div");
        preview.className = "topic-preview";
        preview.inert = true;
        preview.style.top = page.scrollTop + "px";
        page.prepend(preview);
        dispose = renderTopic(preview, next.dataset.section);
      }
    }
    start.offset = -side * Math.min(width, Math.abs(dx)) * (next ? 1 : .16);
    underline.style.transform = lineTransform(Math.abs(start.offset) / width);
    for (const panel of panels) panel.style.translate = start.offset + "px";
    if (preview) preview.style.translate = (start.offset + side * width) + "px";
  }
  function settle(commit) {
    const {panels, offset, width, next} = start;
    const side = offset < 0 ? 1 : -1;
    const end = commit && next ? -side * width : 0;
    const timing = {duration:180 + 110 * Math.abs(end - offset) / width, easing:"cubic-bezier(.2,.7,.25,1)"};
    const fromLine = underline.style.transform;
    underline.style.transform = lineTransform(end ? 1 : 0);
    underline.animate([{transform:fromLine}, {transform:underline.style.transform}], timing);
    start = null;
    for (const panel of preview ? [...panels, preview] : panels) {
      const from = panel.style.translate;
      panel.style.translate = (end + (panel === preview ? side * width : 0)) + "px";
      settling = panel.animate([{translate:from},{translate:panel.style.translate}], timing);
    }
    settling.onfinish = () => {
      reset();
      for (const panel of panels) panel.style.translate = "";
      if (end) next.click();
    };
  }
  page.addEventListener("pointerdown", e => {
    if (settling) return;
    if (start?.panels) { settle(false); return; }
    start = null;
    pendingTap = null;
    suppressClick = false;
    if (!e.isPrimary || e.button !== 0 || e.target.closest("input,textarea")) return;
    const surface = e.target.closest(".handbook-view,.history-timeline,.guide-sections");
    if (!surface || (surface.matches(".guide-sections") && surface.scrollWidth > surface.clientWidth)) return;
    const tap = e.target.closest("[data-food],[data-turn],.chapter-book");
    start = {surface, x:e.clientX, y:e.clientY, id:e.pointerId, time:e.timeStamp, tap};
  });
  page.addEventListener("pointermove", e => {
    if (start?.id !== e.pointerId || reduced.matches) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!start.panels) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.5) { start = null; suppressClick = true; return; }
      if (e.isTrusted) page.setPointerCapture(e.pointerId);
      start.active = page.querySelector('[data-section][aria-pressed="true"]');
      underline = document.createElement("span");
      underline.className = "topic-underline";
      underline.setAttribute("aria-hidden", "true");
      start.active.append(underline);
      start.width = page.clientWidth;
      start.panels = page.querySelectorAll(":scope > :not(.guide-sections)");
      suppressClick = true;
    }
    move(dx);
  });
  page.addEventListener("pointercancel", () => {
    if (start?.panels) settle(false);
    else start = null;
  });
  page.addEventListener("pointerup", e => {
    if (start?.id !== e.pointerId) return;
    const {surface, x, y, time, tap} = start;
    const dx = e.clientX - x, dy = e.clientY - y;
    if (start.panels) {
      move(dx);
      settle(Math.abs(dx) > Math.min(96, start.width * .24) ||
        (Math.abs(dx) > 38 && Math.abs(dx) > (e.timeStamp - time) * .45));
      return;
    }
    start = null;
    if (!surface.isConnected) return;
    suppressClick = Math.hypot(dx, dy) > 12;
    if (Math.abs(dx) > Math.max(48, Math.abs(dy) * 1.5)) {
      const active = page.querySelector('[data-section][aria-pressed="true"]');
      (dx < 0 ? active.nextElementSibling : active.previousElementSibling)?.click();
    } else if (tap && e.pointerType !== "mouse" && !suppressClick && e.timeStamp - time < 450) {
      // A tap that stops momentum scrolling can arrive without a native click.
      pendingTap = e;
      requestAnimationFrame(() => {
        if (pendingTap !== e || !tap.isConnected || tap.closest("[inert]")) return;
        suppressClick = true;
        // Preserve the tap position for the two halves of a Customs story.
        if (tap.matches(".chapter-book")) {
          tap.dispatchEvent(new MouseEvent("click", {bubbles:true, clientX:e.clientX}));
        } else tap.click();
      });
    }
  });
  // A drag can still produce a click, including at either end of the topic list.
  page.addEventListener("click", e => {
    pendingTap = null;
    if (suppressClick && e.detail) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  return reset;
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
