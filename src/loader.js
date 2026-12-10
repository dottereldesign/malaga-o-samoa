import { flagPainter, paints, revealDelay, paintDuration } from "./flag-paint.js";

// Each strip repeats exactly at its tile width so the loop has no visible seam.
function strip(width, period, drawing, y = 813) {
  const copies = [];
  for (let x = 310 - width; x < 550 + width; x += width) {
    copies.push(`<g transform="translate(${x} ${y})">${drawing}</g>`);
  }
  return `<g class="lens-drift" style="--travel:${width}px;--period:${period}s">${copies.join("")}</g>`;
}

const star = '<path d="M0 -7 Q1 -1 6 0 Q1 1 0 7 Q-1 1 -6 0 Q-1 -1 0 -7Z"/>';
const waves = '<path d="M0 0q8 -6 16 0t16 0t16 0t16 0" fill="none" stroke="white" stroke-width="2"/>';
const palm = '<path d="M1 2Q5 -18 0 -31 M0 -31Q-9 -44 -19 -32Q-9 -36 0 -31Q-16 -32 -20 -19Q-10 -27 0 -31Q14 -36 20 -26Q10 -31 0 -31Q12 -23 12 -13Q8 -24 0 -31" fill="none" stroke="white" stroke-width="2.7"/>';
const effects = [
  ["Glint", strip(94, 2.2, '<path d="M54 -12h5L14 126H9Z"/>')],
  ["Double Gleam", strip(98, 2.6, '<path d="M45 -12h12L15 126H3ZM62 -12h3L23 126h-3Z"/>')],
  ["Sparkles", strip(66, 3.8, [ [12,32], [40,58], [8,91] ].map(([x,y]) => `<g transform="translate(${x} ${y})">${star}</g>`).join(""))],
  ["Sound wave", strip(60, 1.8, '<path d="M0 57h9l4 -8 5 17 6 -40 7 61 6 -39 5 9h18" fill="none" stroke="white" stroke-width="3"/>')],
  ["Rolling surf", strip(64, 3.6, waves, 858) + strip(64, 2.4, waves, 870) + strip(64, 4.2, waves, 882)],
  ["Checkerboard", strip(40, 2.3, '<path d="M0 32h20v16H0zm20 16h20v16H20zM0 64h20v16H0zm20 16h20v16H20z"/>')],
  ["Mountain pass", strip(100, 6, '<path d="m0 64 29 -31 12 11 19 -22 40 42M21 42l8 2 4 -6m17 -3 10 3 4 -9" fill="none" stroke="white" stroke-width="2.5"/>') + strip(64, 3, waves, 887)],
  ["Constellations", strip(90, 7, '<path d="m0 40 18 -12 25 22 27 -9 20 -1m-47 10 9 27 21 9" fill="none" stroke="white" stroke-width="1.4"/>' + [[18,28],[43,50],[70,41],[52,77],[73,86]].map(([x,y]) => `<g transform="translate(${x} ${y}) scale(.7)">${star}</g>`).join(""))],
  ["Moonlit lagoon", strip(110, 8, '<path d="M58 10a11 11 0 1 0 11 16A13 13 0 0 1 58 10Z"/><path d="M0 66q26 -12 52 0t58 0" fill="none" stroke="white" stroke-width="2"/><g transform="translate(24 62)">' + palm + '</g>') + strip(64, 3.2, waves, 891)],
  ["Island voyage", strip(120, 11, '<circle cx="74" cy="26" r="9"/><path d="m0 59 28 -25 14 12 12 -8 34 20q16 -4 32 1" stroke="white" stroke-width="2" fill="none"/><g transform="translate(98 58) scale(.75)">' + palm + '</g>') + strip(94, 5.5, '<path d="m22 73 17 -23v23Zm20 -21 12 21H42ZM15 76h45l-9 6H25Z"/>') + strip(64, 3, waves, 905)],
];

export function startLoader() {
  const loader = document.querySelector("#portrait-loader");
  const action = loader.querySelector("#loader-action");
  const caption = loader.querySelector("#effect-name");
  const art = loader.querySelector("#lens-art");
  const flag = loader.querySelector(".loader-flag");
  const app = document.querySelector("#app");
  const replay = document.querySelector("#replay-welcome");
  let painter;
  let shown;
  let replaying = false;
  const arrows = loader.querySelectorAll("[data-step]");
  const modes = loader.querySelectorAll("[data-mode]");
  const sets = { glasses: effects, flag: paints };
  const keys = { glasses: "malaga-lens", flag: "malaga-flag" };
  const doubleGleam = effects.findIndex(([name]) => name === "Double Gleam");
  const selected = { glasses: doubleGleam, flag: 0 };
  let mode = "glasses";
  let held = false;
  let ready = false;
  let timer;
  try {
    for (const group of Object.keys(sets)) {
      const stored = localStorage.getItem(keys[group]);
      if (stored === null) continue;
      const last = Number(stored);
      if (Number.isInteger(last) && sets[group][last]) selected[group] = last;
    }
  } catch {}

  function renderGlasses() {
    const drawing = '<rect x="310" y="808" width="240" height="130"/><g fill="white">' + effects[selected.glasses][1] + '</g>';
    art.innerHTML = drawing;
    headerArt.innerHTML = drawing;
  }
  const portrait = loader.querySelector(".loader-portrait");
  const headerPortrait = portrait.cloneNode(true);
  headerPortrait.setAttribute("class", "header-portrait");
  headerPortrait.setAttribute("aria-hidden", "true");
  headerPortrait.querySelector("clipPath").id = "header-lenses";
  headerPortrait.querySelector("[clip-path]").setAttribute("clip-path", "url(#header-lenses)");
  const headerArt = headerPortrait.querySelector("#lens-art");
  headerArt.removeAttribute("id");
  document.querySelector(".mast .header-portrait").replaceWith(headerPortrait);
  function renderControls() {
    const index = selected[mode];
    caption.textContent = `${String(index + 1).padStart(2, "0")} / 10 · ${sets[mode][index][0]}`;
    for (const button of modes) button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
    for (const button of arrows) {
      const direction = button.dataset.step === "1" ? "Next" : "Previous";
      button.setAttribute("aria-label", `${direction} ${mode} effect`);
    }
  }
  async function close() {
    if (loader.inert) return;
    const restoreFocus = loader.contains(document.activeElement);
    loader.inert = true;
    painter.stop();
    const motions = [];
    function animate(element, frames, duration, easing = "ease-out") {
      const motion = element.animate(frames, { duration, easing, fill: "forwards" });
      motions.push(motion);
      return motion.finished;
    }
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const controls = loader.querySelector(".effect-controls");
      await Promise.all([
        animate(controls, [{ opacity: 1 }, { opacity: 0 }], 140),
        ...(flag.hidden ? [] : [animate(flag, [{ transform: "none" }, { transform: "translateX(-100vw)" }], 460, "ease-in")]),
      ]);
      const start = portrait.getBoundingClientRect();
      const end = headerPortrait.getBoundingClientRect();
      const dx = end.left + end.width / 2 - start.left - start.width / 2;
      const dy = end.top + end.height / 2 - start.top - start.height / 2;
      const scale = Math.min(end.width / start.width, end.height / start.height);
      await animate(portrait, [{ transform: "none" }, { transform: `translate(${dx}px, ${dy}px) scale(${scale})` }], 600, "cubic-bezier(.4,0,.2,1)");
      await animate(loader, [{ opacity: 1 }, { opacity: 0 }], 280);
    }
    loader.remove();
    for (const motion of motions) motion.cancel();
    loader.inert = false;
    app.inert = false;
    app.dispatchEvent(new Event("welcome-finished"));
    if (replaying) replay.focus();
    else if (restoreFocus) document.querySelector("#search").focus();
  }
  function hold() {
    held = true;
    clearTimeout(timer);
    action.textContent = ready ? "Enter guide" : "Screen held";
    action.disabled = !ready;
  }
  function browse(step) {
    hold();
    const count = sets[mode].length;
    selected[mode] = (selected[mode] + step + count) % count;
    if (mode === "glasses") renderGlasses();
    else painter.select(selected.flag);
    renderControls();
    try { localStorage.setItem(keys[mode], String(selected[mode])); } catch {}
  }
  for (const button of modes) {
    button.onclick = () => {
      hold();
      mode = button.dataset.mode;
      renderControls();
    };
  }
  arrows.forEach(button => {
    button.onclick = () => browse(Number(button.dataset.step));
  });
  action.onclick = () => held && ready ? close() : hold();
  function begin() {
    shown = performance.now();
    mode = "glasses";
    held = false;
    action.disabled = false;
    action.textContent = "Hold screen";
    flag.hidden = true;
    painter = flagPainter(flag);
    painter.select(selected.flag);
    renderGlasses();
    renderControls();
  }
  function guideReady() {
    ready = true;
    if (held) hold();
    else timer = setTimeout(close, Math.max(0, revealDelay + paintDuration + 900 - (performance.now() - shown)));
  }
  replay.onclick = () => {
    if (loader.isConnected) return;
    replaying = true;
    app.inert = true;
    app.before(loader);
    begin();
    guideReady();
    action.focus();
  };
  begin();
  return guideReady;
}
