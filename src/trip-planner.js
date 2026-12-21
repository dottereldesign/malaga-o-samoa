import { icon } from "./icons.js";
import { t } from "./i18n.js";
import { stopOrder } from "./trip-store.js";

export const shareButtons = `<div class="trip-share">
  <button data-copy disabled aria-label="Copy itinerary">${icon("copy",18)}<span>Copy</span></button>
  <button data-pdf disabled aria-label="Export PDF">${icon("download",18)}<span>Export PDF</span></button>
</div>`;

export function plannerView(root, list, signal, prettyDate, lookup, change, refresh) {
  const copy = root.querySelector("[data-copy]"), pdf = root.querySelector("[data-pdf]");
  const vacated = new Set();
  let items = [], sorts = [], held = false, dragging = false, pending = false;
  function days() {
    const groups = new Map();
    for (const row of items) {
      if (!groups.has(row.date)) groups.set(row.date, []);
      groups.get(row.date).push(lookup(row.place));
    }
    return [...groups].map(([date, stops]) => ({
      day: prettyDate(date),
      stops: stops.map(place => place ? [place.name, place.region + " · " + place.island] : [t("Saved stop"), ""])
    }));
  }

  const message = document.createElement("div");
  message.className = "share-result";
  message.setAttribute("aria-live","polite");
  root.querySelector(".trip-title").after(message);
  copy.onclick = async () => {
    const text = ["Malaga o Samoa · " + t("Trip Planner"), ...days().map(({day,stops}) =>
      day + "\n" + stops.map(([place,region],i) => `${i+1}. ${place}${region ? " — "+region : ""}`).join("\n")
    )].join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      message.textContent = "Itinerary copied";
    } catch {
      const box = document.createElement("textarea");
      box.readOnly = true;
      box.value = text;
      box.setAttribute("aria-label", t("Copy itinerary"));
      message.replaceChildren(box);
      box.focus();
      box.select();
    }
  };
  pdf.onclick = async () => {
    const snapshot = days();
    pdf.disabled = true;
    try {
      const { downloadPlan } = await import("./trip-pdf.js");
      await downloadPlan(snapshot, t("Trip Planner"));
    } catch {
      message.textContent = "PDF unavailable. Try copying instead.";
    } finally { pdf.disabled = !items.length; }
  };

  function move(id,date,index) {
    const base = items.find(r => r.id === id);
    const destination = items.filter(r => r.date === date && r !== base);
    if (base.date !== date) vacated.add(base.date);
    return change({base,move:{date,index,destination}});
  }
  function destroy() {
    for (const sort of sorts) sort.destroy();
    sorts = [];
  }
  signal.addEventListener("abort",destroy,{once:true});
  list.addEventListener("pointerdown", e => {
    held = false;
    const group = e.target.closest("[data-day]");
    // Pointerdown precedes Sortable's touchstart/mousedown listeners.
    const quick = e.pointerType === "mouse" || e.target.closest("[data-grip]");
    if (group) Sortable?.get(group)?.option("delay",quick ? 150 : 350);
  }, {capture:true,signal});
  list.addEventListener("click", e => {
    if (held && e.detail) {
      e.preventDefault();
      e.stopImmediatePropagation();
      held = false;
      return;
    }
    const handle = e.target.closest("[data-grip]"), step = e.target.closest("[data-shift]");
    if (!handle && !step) return;
    const row = e.target.closest("article");
    const id = Number(row.dataset.stop);
    const open = handle?.getAttribute("aria-expanded") === "true";
    list.querySelector(".saved-moves")?.remove();
    list.querySelector('[aria-expanded="true"]')?.setAttribute("aria-expanded","false");
    const i = items.findIndex(r => r.id === id);
    if (step) {
      const dir = Number(step.dataset.shift);
      const neighbor = items[i+dir];
      const day = items.filter(r => r.date === neighbor.date && r.id !== id);
      const index = day.indexOf(neighbor) + (dir > 0 ? 1 : 0);
      move(id,neighbor.date,index)?.then(() => list.querySelector(`[data-stop="${id}"] [data-grip]`)?.focus());
    } else if (!open) {
      handle.setAttribute("aria-expanded","true");
      row.insertAdjacentHTML("beforeend", `<div class="saved-moves">
        <button data-shift="-1" ${i ? "" : "disabled"}>Move up</button>
        <button data-shift="1" ${i+1 < items.length ? "" : "disabled"}>Move down</button></div>`);
    }
  }, {capture:true,signal});

  let Sortable;
  function bind() {
    if (!Sortable || signal.aborted) return;
    sorts = [...list.querySelectorAll("[data-day]")].map(group => Sortable.create(group,{
      group:"planner", draggable:"article", direction:"vertical", delay:350,
      touchStartThreshold:6, fallbackTolerance:3, forceFallback:true, supportPointer:false,
      filter:".trip-actions,.saved-moves", preventOnFilter:false,
      animation:matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 160,
      onChoose() { held = true; },
      onStart() { dragging = true; },
      onEnd({item,from,to,oldIndex,newIndex,originalEvent}) {
        dragging = false;
        if (signal.aborted) return;
        if (originalEvent?.type === "touchcancel" || (from === to && oldIndex === newIndex)) {
          if (pending || originalEvent?.type === "touchcancel") void refresh();
        } else void move(Number(item.dataset.stop),to.dataset.day,newIndex);
      }
    }));
  }
  import("sortablejs").then(module => { Sortable = module.default; bind(); }).catch(() => {});
  return (rows, renderRow) => {
    if (dragging) { pending = true; return; }
    pending = false;
    destroy();
    items = [...rows].sort(stopOrder);
    copy.disabled = pdf.disabled = !items.length;
    message.replaceChildren();
    if (!items.length) { vacated.clear(); return; }
    // Retain a vacated date as a drop target while exchanging two days.
    const groups = new Map();
    for (const row of items) {
      vacated.delete(row.date);
      if (!groups.has(row.date)) groups.set(row.date,[]);
      groups.get(row.date).push(renderRow(row));
    }
    list.innerHTML = '<p class="drag-tip">Hold a stop, then drag to reorder or change days.</p>' +
      [...groups.keys(),...vacated].sort().map(date => `<h3 class="trip-day">${prettyDate(date)}</h3><div data-day="${date}">${groups.get(date)?.join("") || ""}</div>`).join("");
    bind();
  };
}
