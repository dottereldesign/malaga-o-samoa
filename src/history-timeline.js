import { historyEvents } from "./history-events.js";
import { icon } from "./icons.js";
import { t } from "./i18n.js";
import "./history-timeline.css";

// Split the translated date so the day, era and qualifiers keep their local order.
// The complete date stays in the reading order, independent of the poster lettering.
function dateArt(date) {
  const label = t(date);
  const match = label.match(/\d{3,4}(?:\s*[-–~～]\s*\d{3,4}|s\b)?/);
  if (!match) {
    // "Today" ranges from two ideographs to eleven Latin characters.
    const width = Math.max(2350, 340 * label.length);
    return `<svg class="history-year history-today" viewBox="0 -55 ${width} 1120" focusable="false">
      <text x="0" y="875" font-size="1000" textLength="${width}" lengthAdjust="spacingAndGlyphs">${label.toUpperCase()}</text>
    </svg>`;
  }

  const before = label.slice(0, match.index).trim();
  const after = label.slice(match.index + match[0].length).trim();
  const year = match[0].replace(/\s*[-–~～]\s*/, "–");
  // Anton's figures run from 875 above the baseline to 16 below at 1000 units.
  // Fixed proportions reserve space even before the local typeface has loaded.
  const range = year.includes("–");
  const width = range ? 3540 : year.length === 3 ? 1770 : 2120;
  return `${before || after ? `<div class="history-era"><span>${before}</span><span>${after}</span></div>` : ""}
    <svg class="history-year${range ? " history-range" : ""}" viewBox="0 0 ${width} 900" focusable="false">
      <text x="0" y="875" font-size="1000" textLength="${width}" lengthAdjust="spacingAndGlyphs">${year}</text>
    </svg>`;
}

function entry(event, index) {
  return `<li class="history-event" data-year="${event.year}">
    <article class="history-entry">
      <h2>${event.title}</h2>
      <span class="visually-hidden">${event.date}</span>
      <figure class="history-illustration">
        <div class="history-date" translate="no" aria-hidden="true">
          ${dateArt(event.date)}
          <img src="${import.meta.env.BASE_URL}assets/${event.art}.webp" alt="" width="648" height="240"
            loading="${index === 0 ? "eager" : "lazy"}" decoding="async">
        </div>
        <figcaption>${event.artCaption}</figcaption>
      </figure>
      <p>${event.body}</p>
      <a class="history-source" target="_blank" rel="noopener" href="${event.source}">${event.sourceName} ${icon("external", 12)}</a>
    </article>
  </li>`;
}

export function showHistory(page) {
  page.insertAdjacentHTML("beforeend", `
    <section class="history-timeline" aria-label="Samoan history, earliest first">
      <ol class="history-events" role="list">${historyEvents.map(entry).join("")}</ol>
      <div class="history-jump"><button type="button" hidden>${icon("prev",16)}<span>Topics</span></button></div>
    </section>`);
  const topics = page.querySelector(".guide-sections");
  const jump = page.querySelector(".history-jump button");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const cue = new IntersectionObserver(([entry]) => {
    jump.hidden = entry.isIntersecting;
  }, {root:page, rootMargin:"120px 0px 0px"});
  cue.observe(topics);
  jump.onclick = () => {
    topics.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
    page.scrollTo({top:0, behavior:reduced.matches ? "instant" : "smooth"});
  };
  if (reduced.matches) return () => cue.disconnect();
  const observer = new IntersectionObserver(changes => {
    for (const change of changes) {
      if (!change.isIntersecting) continue;
      change.target.classList.add("is-revealed");
      observer.unobserve(change.target);
    }
  }, { root: page });
  page.querySelectorAll(".history-date").forEach(date => observer.observe(date));
  return () => { observer.disconnect(); cue.disconnect(); };
}
