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
];

function customPage(index) {
  const [image, intro] = customs[index];
  const isMat = image === "mat";
  const item = isMat ? notes.find(n => n.year === 2019) : note(image);
  const title = isMat ? "The fine mat" : item.title;
  return `<article class="custom-story" data-art="${image}">
    ${isMat ? "" : art(image)}
    <div class="custom-copy">
      <div class="book-kicker"><span>Customs</span> ${count(index + 1)} / ${count(customs.length)}</div>
      ${disclosure(item, `<h2>${title}</h2>${isMat ? art(image) : ""}<span>${intro}</span>`)}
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

function dishPage(index) {
  const [image, title, description] = dishes[index];
  const plate = image === "oka" || image === "palusami";
  const counter = `<span class="dish-count"><b>${count(index + 1)}</b> / ${count(dishes.length)}</span>`;
  let content;
  if (plate) {
    content = `<div class="dish-heading"><h2 lang="sm" translate="no">${title}</h2>${counter}</div>
      <div class="food-plate">${art(image)}${ingredients(image)}</div><p>${description}</p>`;
  } else if (image === "umu") {
    content = `${art(image)}<div class="book-kicker"><span>Food</span>${counter}</div>
      <h2>${title}</h2><p>${description}</p>`;
  } else {
    content = `<div class="dish-heading"><h2>Island fruit</h2>${counter}</div>${art(image)}
      <div class="fruit-copy"><h3 lang="sm" translate="no">${title}</h3><strong>Young coconut</strong><p>${description}</p>
        <details><summary>How to order${icon("down")}</summary>
          <span lang="sm">${coconutOrder[1]}</span><span>${coconutOrder[0]}</span>
        </details>
      </div>`;
  }
  return `<article class="dish-story" data-art="${image}">${content}</article>`;
}

// Keep both buttons mounted when changing pages so keyboard focus stays put.
function stories(panel, isFood) {
  const items = isFood ? dishes : customs;
  let index = 0;
  panel.innerHTML = `<div class="chapter-book">
    <div class="chapter" aria-live="polite" aria-atomic="true"></div>
    <div class="chapter-foot">${arrow(-1)}
      ${isFood ? '<button data-turn="1" class="next-dish"></button>' :
        `<div class="chapter-progress" aria-hidden="true">${items.map(() => "<i></i>").join("")}</div>${arrow(1)}`}
    </div>
  </div>`;
  if (isFood) {
    const chapters = ["umu", "oka", "niu"].map(note);
    panel.insertAdjacentHTML("beforeend", `<section class="food-index"><h3>Chapters</h3>${chapters.map(item =>
      disclosure(item, art(item.id) + `<span>${item.title}</span>`)).join("")}</section>`);
  }
  const book = panel.firstElementChild, chapter = book.firstElementChild;
  function turn(step) {
    index = (index + step + items.length) % items.length;
    const [image] = items[index];
    book.dataset.theme = image;
    chapter.innerHTML = isFood ? dishPage(index) : customPage(index);
    if (isFood) {
      const [next, title] = items[(index + 1) % items.length];
      book.querySelector(".next-dish").innerHTML = `${art(next)}<span><small>Next</small><strong${next === "umu" ? "" : ' translate="no"'}>${title}</strong></span>${icon("next", 26)}`;
    } else {
      book.querySelectorAll(".chapter-progress i").forEach((bar, i) => bar.classList.toggle("read", i <= index));
    }
    if (!step) return;
    panel.parentElement.scrollTop = 0;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      chapter.animate([{opacity:.5, transform:`translateX(${5 * step}%)`}, {opacity:1, transform:"none"}],
        {duration:420, easing:"cubic-bezier(.22,.75,.22,1)"});
    }
  }
  turn(0);
  for (const button of book.querySelectorAll("[data-turn]")) button.onclick = () => turn(Number(button.dataset.turn));
  swipe(chapter, turn);
}

// Leave vertical scrolling, zoom and text selection to the browser.
function swipe(surface, turn) {
  let start;
  surface.onpointerdown = e => {
    start = e.isPrimary && e.pointerType !== "mouse" && !e.target.closest("button, a, select, input")
      ? {x:e.clientX, y:e.clientY, id:e.pointerId} : null;
  };
  surface.onpointercancel = () => { start = null; };
  surface.onpointerup = e => {
    if (start?.id !== e.pointerId) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    start = null;
    if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 1.6)) turn(dx < 0 ? 1 : -1);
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

export function showHandbook(panel, section, openMap) {
  switch (section) {
    case "Customs": return stories(panel, false);
    case "Food": return stories(panel, true);
    case "Language": return showPhrasebook(panel, disclosure(note("greetings")));
    case "Essentials": return essentials(panel, openMap);
    case "Currency": return showCurrency(panel);
  }
}
