import {record} from "./diagnostics.js";
import { animateGuideIcon } from "./guide-icons.js";

// Bring the woven rails together, then rotate and extend the outside rails.
function fold(index) {
  const side = 1 - index;
  const centre = `translateY(${side * 9.5}px)`;
  return [
    { transform: "none", opacity: 1 },
    { transform: centre, opacity: 1 },
    { transform: `${centre} rotate(${side * 45}deg) scaleX(${side ? 1.38 : .06})`, opacity: side ? 1 : 0 },
  ];
}

export function setupMenu(strips, populateMenu) {
  const button = document.querySelector("#menu-button");
  const panel = document.querySelector("#menu-sheet");
  function animateItem(event) {
    const item = event.target.closest(".menu-pages button");
    if (item && !item.contains(event.relatedTarget)) animateGuideIcon(item);
  }
  panel.addEventListener("pointerover", animateItem);
  panel.addEventListener("focusin", animateItem);
  function morph(open) {
    strips.forEach((strip, i) => {
      const frames = fold(i);
      if (!open) frames.reverse();
      const running = strip.getAnimations();
      if (running.length) {
        const current = getComputedStyle(strip);
        frames[0] = {transform: current.transform, opacity: Number(current.opacity)};
      }
      running.forEach(animation => animation.cancel());
      Object.assign(strip.style, frames.at(-1));
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        strip.animate(frames, {duration: 362, easing:"cubic-bezier(.32,.03,.22,1)"});
      }
    });
  }
  function show(open) {
    if (open === !panel.inert) return;
    if (open) {
      populateMenu();
      record("menu","open");
    }
    panel.inert = !open;
    panel.classList.toggle("open", open);
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? "Close menu" : "Menu");
    morph(open);
    if (open) panel.querySelector("[data-tab]").focus({preventScroll:true});
    else if (panel.contains(document.activeElement)) button.focus({preventScroll:true});
  }
  button.addEventListener("click", () => show(panel.inert));
  document.addEventListener("click", event => {
    if (!panel.inert && !button.contains(event.target) &&
        (!panel.contains(event.target) || event.target.closest("[data-tab],[data-membership]"))) show(false);
  }, true);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.inert) {
      show(false);
      button.focus();
    }
  });
  document.addEventListener("focusin", event => {
    if (!panel.inert && !panel.contains(event.target) && !button.contains(event.target)) show(false);
  });
  return show;
}
