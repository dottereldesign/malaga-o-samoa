import { historyEvents } from "./history-events.js";
import { icon } from "./icons.js";
import { addHistoryPaperEdges } from "./history-paper-edges.js";
import "./history-timeline.css";
import "./history-paper-edges.css";

function illustration(event) {
  if (!event.art) return "";
  const [width, height] = event.artSize ?? [768, 960];
  return `<figure class="history-illustration">
    <img src="${import.meta.env.BASE_URL}assets/${event.art}.webp" alt="" loading="lazy" width="${width}" height="${height}">
    <figcaption>${event.artCaption}</figcaption>
  </figure>`;
}

export function showHistory(page) {
  page.insertAdjacentHTML("beforeend", `
    <section class="history-timeline" aria-label="Samoan history, earliest first">
      <ol class="history-events" role="list">${historyEvents.map(event => `
        <li class="history-event"><article class="history-entry">
          <div class="history-date">${event.date}</div>
          <h2>${event.title}</h2>${illustration(event)}<p>${event.body}</p>
          <a class="history-source" target="_blank" rel="noopener" href="${event.source}">${event.sourceName} ${icon("external", 12)}</a>
        </article></li>`).join("")}
      </ol>
    </section>`);
  const removeEdges = addHistoryPaperEdges(page);
  const observer = new IntersectionObserver(changes => {
    for (const change of changes) {
      if (!change.isIntersecting) continue;
      change.target.classList.add("is-revealed");
      observer.unobserve(change.target);
    }
  }, { root: page });
  page.querySelectorAll(".history-event").forEach(entry => observer.observe(entry));
  return () => {
    observer.disconnect();
    removeEdges();
  };
}
