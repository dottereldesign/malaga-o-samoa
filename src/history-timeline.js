import { historyEvents } from "./history-events.js";
import { historyIcon } from "./history-icons.js";
import { icon } from "./icons.js";
import "./history-timeline.css";

const styles = [
  ["simple", "Thread"], ["margin", "Marginalia"], ["ledger", "Island ledger"],
  ["tide", "Tidal line"], ["stamps", "Postmarks"], ["constellation", "Southern sky"],
  ["botanical", "Botanical study"], ["gallery", "Sketch gallery"],
  ["atlas", "Field atlas"], ["exhibition", "Museum collection"],
];
const preference = "malaga-history-style";
let styleIndex = 0;
try {
  styleIndex = Math.max(0, styles.findIndex(([id]) => id === localStorage.getItem(preference)));
} catch {}

export function showHistory(page) {
  page.insertAdjacentHTML("beforeend", `
    <div class="history-picker" role="group" aria-label="Timeline style">
      <button type="button" data-style-step="-1" aria-label="Previous timeline style">${icon("prev", 18)}</button>
      <label><span>Timeline style</span><select aria-label="Choose timeline style">
        ${styles.map(([id, name], i) => `<option value="${id}">${i + 1}/${styles.length} · ${name}</option>`).join("")}
      </select></label>
      <button type="button" data-style-step="1" aria-label="Next timeline style">${icon("next", 18)}</button>
    </div>
    <section class="history-timeline" aria-label="Samoan history, earliest first">
      <ol class="history-events" role="list"></ol>
    </section>`);
  const picker = page.querySelector(".history-picker");
  const select = picker.querySelector("select");
  const timeline = page.querySelector(".history-timeline");
  const list = timeline.querySelector("ol");
  list.innerHTML = historyEvents.map(event => `
    <li class="history-event"><span class="history-node" aria-hidden="true">${historyIcon(event.icon)}</span>
      <article class="history-entry"><div class="history-date">${event.date}</div>
        <h3>${event.title}</h3><p>${event.body}</p>
        <a class="history-source" target="_blank" rel="noopener" href="${event.source}">${event.sourceName} ${icon("external", 12)}</a>
      </article>
    </li>`).join("");
  const entries = [...list.children];
  const observer = new IntersectionObserver(changes => {
    for (const change of changes) {
      if (!change.isIntersecting) continue;
      change.target.classList.add("is-revealed");
      observer.unobserve(change.target);
    }
  }, { root: page, threshold: 0 });

  function applyStyle(index, keepPosition) {
    // Keep the same event at the reading edge when card heights change.
    const edge = picker.getBoundingClientRect().bottom;
    const anchor = keepPosition && timeline.getBoundingClientRect().top < edge
      ? entries.find(entry => entry.getBoundingClientRect().bottom > edge) : null;
    const previousTop = anchor?.getBoundingClientRect().top;
    styleIndex = (index + styles.length) % styles.length;
    const [id] = styles[styleIndex];
    select.value = timeline.dataset.style = id;
    const illustrated = ["gallery", "atlas", "exhibition"].includes(id);
    observer.disconnect();
    entries.forEach((entry, i) => {
      const event = historyEvents[i];
      const figure = entry.querySelector("figure");
      if (illustrated && event.art && !figure) {
        const image = document.createElement("img");
        image.src = `${import.meta.env.BASE_URL}assets/${event.art}.webp`;
        [image.width, image.height] = event.artSize ?? [768, 960];
        image.alt = "";
        image.loading = "lazy";
        const caption = document.createElement("figcaption");
        caption.textContent = event.artCaption;
        const illustration = document.createElement("figure");
        illustration.className = "history-illustration";
        illustration.append(image, caption);
        entry.querySelector("h3").after(illustration);
      } else if (!illustrated && figure) figure.remove();
      entry.classList.remove("is-revealed");
    });
    if (anchor) page.scrollTop += anchor.getBoundingClientRect().top - previousTop;
    entries.forEach(entry => observer.observe(entry));
    if (keepPosition) {
      try { localStorage.setItem(preference, id); } catch {}
    }
  }
  select.onchange = () => applyStyle(select.selectedIndex, true);
  picker.onclick = event => {
    const button = event.target.closest("[data-style-step]");
    if (button) applyStyle(styleIndex + Number(button.dataset.styleStep), true);
  };
  applyStyle(styleIndex, false);
  return () => observer.disconnect();
}
