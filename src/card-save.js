import { locale } from "./i18n.js";
const states = { idle: "e", saving: "ing", saved: "ed" };
const timers = new WeakMap();
const letters = suffix => [...suffix].map(letter => `<i>${letter}</i>`).join("");
const title = saved => saved ? "Remove from saved places" : "Save this place";

export function cardSaveButton(saved) {
  const phase = saved ? "saved" : "idle";
  return `<button type="button" class="card-save" data-save data-phase="${phase}" aria-pressed="${saved}"
    aria-label="${saved ? "Saved" : "Save"}" title="${title(saved)}">
    <span class="save-pill" aria-hidden="true">
      <span class="save-word">${locale() === "en-NZ" ? `Sav<span class="save-ending">${letters(states[phase])}</span>` : saved ? "Saved" : "Save"}</span>
      <span class="save-badge"><span class="save-ring"></span>
        <svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="8" fill="white"/><path d="m4.8 8 2.1 2.1 4.3-4.6" fill="none" stroke="#262626" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </span>
    </span></button>`;
}

function changeWord(button, phase, animate) {
  const word = button.querySelector(".save-word");
  const ending = word.querySelector(".save-ending");
  if (locale() !== "en-NZ" || !ending) {
    button.dataset.phase = phase;
    word.textContent = { idle: "Save", saving: "Saving", saved: "Saved" }[phase];
    return;
  }
  const previousWidth = word.offsetWidth;
  const previous = ending.textContent;
  button.dataset.phase = phase;
  ending.innerHTML = letters(states[phase]);
  if (!animate) return;
  word.animate([{ transform: `translateX(${(word.offsetWidth - previousWidth) / 2}px)` },
    { transform: "none" }], { duration: 240, easing: "ease-out" });
  // Keep the shared stem sharp while the old and new endings crossfade.
  ending.dataset.previous = previous;
  ending.classList.remove("changing");
  void ending.offsetWidth;
  ending.classList.add("changing");
}

export function toggleCardSave(button, saved) {
  clearTimeout(timers.get(button));
  const animate = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  button.setAttribute("aria-pressed", String(saved));
  button.setAttribute("aria-label", saved ? "Saved" : "Save");
  button.title = title(saved);
  changeWord(button, saved ? (animate ? "saving" : "saved") : "idle", animate);
  if (saved && animate) {
    timers.set(button, setTimeout(() => {
      if (button.isConnected) changeWord(button, "saved", true);
    }, 1800));
  }
}
