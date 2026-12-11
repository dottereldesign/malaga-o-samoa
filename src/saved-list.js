import { icon } from "./icons.js";

export function showSaved(page, places, placeRow, storeOrder) {
  if (!places.length) {
    page.innerHTML = '<div class="list"><p>Tap Save on a place card to keep it here for your trip.</p><button class="primary" data-tab="Map">Explore the islands</button></div>';
    return;
  }
  page.innerHTML = `<ol class="saved-list" aria-label="Saved places">${places.map(place =>
    `<li data-id="${place.id}"><div class="saved-line">${placeRow(place)}
      ${places.length > 1 ? `<button class="saved-grip" aria-label="Reorder ${place.name}" aria-expanded="false" title="Reorder ${place.name}">${icon("grip")}</button>` : ""}
    </div></li>`).join("")}</ol><span class="visually-hidden" role="status"></span>`;
  if (places.length < 2) return;
  const list = page.querySelector("ol");
  const status = page.querySelector('[role="status"]');
  let held = false;
  function closeMoves() {
    list.querySelector(".saved-moves")?.remove();
    list.querySelector('[aria-expanded="true"]')?.setAttribute("aria-expanded", "false");
  }
  async function persist(item) {
    const rows = [...list.children];
    if (!await storeOrder(item.dataset.id, rows.map(row => row.dataset.id)) || !item.isConnected) return;
    status.textContent = `${item.querySelector("strong").textContent}, position ${rows.indexOf(item) + 1} of ${rows.length}.`;
  }
  list.addEventListener("pointerdown", () => { held = false; }, true);
  list.addEventListener("click", event => {
    if (held && event.detail) {
      event.preventDefault();
      event.stopPropagation();
      held = false;
      return;
    }
    const grip = event.target.closest(".saved-grip");
    const move = event.target.closest("[data-move]");
    if (!grip && !move) return;
    const item = event.target.closest("li");
    const wasOpen = grip?.getAttribute("aria-expanded") === "true";
    closeMoves();
    if (move) {
      const up = move.dataset.move === "up";
      const neighbor = up ? item.previousElementSibling : item.nextElementSibling;
      if (!neighbor) return;
      const order = [...list.children].map(row => row.dataset.id);
      const index = order.indexOf(item.dataset.id);
      const target = index + (up ? -1 : 1);
      [order[index], order[target]] = [order[target], order[index]];
      storeOrder(item.dataset.id, order).then(ok => {
        const row = page.querySelector(`li[data-id="${CSS.escape(item.dataset.id)}"]`);
        if (!row || !ok) return;
        row.querySelector(".saved-grip")?.focus();
        const position = [...row.parentElement.children].indexOf(row) + 1;
        page.querySelector('[role="status"]').textContent =
          `${row.querySelector("strong").textContent}, position ${position} of ${row.parentElement.children.length}.`;
      });
    } else if (!wasOpen) {
      grip.setAttribute("aria-expanded", "true");
      item.insertAdjacentHTML("beforeend", `<div class="saved-moves">
        <button data-move="up" ${item.previousElementSibling ? "" : "disabled"}>Move up</button>
        <button data-move="down" ${item.nextElementSibling ? "" : "disabled"}>Move down</button></div>`);
    }
  }, true);
  let sort, disposed = false;
  // The accessible move controls work while drag support is loading, including
  // on the first visit to Saved on a slow connection.
  import("sortablejs").then(({ default: Sortable }) => {
    if (disposed) return;
    sort = Sortable.create(list, {
      draggable: "li", direction: "vertical", delay: 320, touchStartThreshold: 5,
      forceFallback: true, supportPointer: false, fallbackTolerance: 3,
      filter: ".saved-moves", preventOnFilter: false,
      animation: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 160,
      onChoose() { held = true; closeMoves(); },
      onEnd({item, oldIndex, newIndex}) {
        if (oldIndex !== newIndex) persist(item);
      },
    });
  }).catch(() => { /* Move up/down remain available offline. */ });
  return () => { disposed = true; sort?.destroy(); };
}
