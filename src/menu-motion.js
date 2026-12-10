// Each pose uses the actual woven strips. The outer two meet at the centre
// of the viewBox while the middle strip slips out of sight.
const styles = [
  "Simple cross", "Fold inward", "Pinch & turn", "Side step", "Spring lock",
  "Scissor hinge", "Ribbon roll", "Shuttle weave", "Compass spin", "Woven knot",
];
const identity = { transform: "none", opacity: 1 };
function poses(style, index) {
  const side = 1 - index;
  const at = (x, y, angle, scale = 1, opacity = 1) => ({
    transform: `translate(${x}px, ${y}px) rotate(${angle}deg) scaleX(${scale})`, opacity,
  });
  const end = at(0, side * 9.5, side * 45, side ? 1 : .06, side ? 1 : 0);
  const towards = (y, angle, scale = 1) => at(0, side*y, side*angle, scale, side ? 1 : scale);
  const middle = [
    [],
    [towards(9.5, 0)],
    [towards(3, 0, .22)],
    [at(side*6, 0, 0, .74), towards(9.5, 18)],
    [towards(11, 58, 1.05), towards(9, 38)],
    [at(-side*4, side*4, side*26, .85), towards(9.5, 64)],
    [towards(2, -22, .55), towards(9.5, 120, .3)],
    [at(side ? -side*9 : 9, 0, 0, .54), at(side*5, side*9, -side*15, .7), towards(9.5, 54)],
    [towards(9.5, 0, .7), towards(9.5, 145, .9), towards(9.5, 260), towards(9.5, 355)],
    [at(side*6, -side*2, -side*18, .7), towards(9.5, -65, .38), at(-side*3, side*10, side*62, .82), towards(9.5, 39)],
  ][style];
  if (style === 8) end.transform = end.transform.replace(`rotate(${side*45}deg)`, `rotate(${side*405}deg)`);
  return [identity, ...middle, end];
}

export function setupMenu(strips) {
  const button = document.querySelector("#menu-button");
  const panel = document.querySelector("#menu-sheet");
  const label = panel.querySelector("#menu-motion-name");
  const key = "malaga-menu-motion";
  let style = 0;
  try {
    const saved = Number(localStorage.getItem(key));
    if (Number.isInteger(saved) && styles[saved]) style = saved;
  } catch {}
  function name() {
    label.textContent = `${style + 1}/10 · ${styles[style]}`;
    label.setAttribute("aria-label", `Replay menu icon animation: ${label.textContent}`);
  }
  function morph(open, preview = false) {
    strips.forEach((strip, i) => {
      const frames = poses(style, i);
      if (!open) frames.reverse();
      const running = strip.getAnimations();
      if (running.length && !preview) {
        const current = getComputedStyle(strip);
        frames[0] = {transform: current.transform, opacity: Number(current.opacity)};
      }
      running.forEach(animation => animation.cancel());
      Object.assign(strip.style, frames.at(-1));
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        strip.animate(frames, {duration: 320 + style*42, easing:"cubic-bezier(.32,.03,.22,1)"});
      }
    });
  }
  function show(open) {
    if (open === !panel.inert) return;
    panel.inert = !open;
    panel.classList.toggle("open", open);
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? "Close menu" : "Menu");
    morph(open);
    if (open) panel.querySelector("[data-tab]").focus({preventScroll:true});
  }
  name();
  button.addEventListener("click", () => show(panel.inert));
  panel.querySelectorAll("[data-menu-step]").forEach(arrow => {
    arrow.onclick = () => {
      style = (style + Number(arrow.dataset.menuStep) + styles.length) % styles.length;
      try { localStorage.setItem(key, String(style)); } catch {}
      name();
      morph(true, true);
    };
  });
  label.onclick = () => morph(true, true);
  document.addEventListener("click", event => {
    if (!panel.inert && !button.contains(event.target) &&
        (!panel.contains(event.target) || event.target.closest("[data-tab]"))) show(false);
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
}
