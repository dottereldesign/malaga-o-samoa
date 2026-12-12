import {record} from "./diagnostics.js";
import { flagPainter } from "./flag-paint.js";

// Each strip repeats exactly at its tile width so the loop has no visible seam.
function strip(width, period, drawing, y = 813) {
  const copies = [];
  for (let x = 310 - width; x < 550 + width; x += width) {
    copies.push(`<g transform="translate(${x} ${y})">${drawing}</g>`);
  }
  return `<g class="lens-drift" style="--travel:${width}px;--period:${period}s">${copies.join("")}</g>`;
}

const doubleGleam = strip(98, 2.6, '<path d="M45 -12h12L15 126H3ZM62 -12h3L23 126h-3Z"/>');

export function startLoader(radioStarted) {
  const loader = document.querySelector("#portrait-loader");
  const art = loader.querySelector("#lens-art");
  const flag = loader.querySelector(".loader-flag");
  const radio = loader.querySelector(".sou-radio");
  const app = document.querySelector("#app");
  const replay = document.querySelector("#replay-welcome");
  let painter;
  const start = document.querySelector("#intro-next");
  const tour = document.querySelector("#tour");
  let ready = false;
  let radioRevealed = false;
  function revealStart() {
    if (ready && radioRevealed && start.hidden) { start.hidden = false; record("welcome","continue-ready","ok",{ms:Math.round(performance.now())}); }
  }

  art.innerHTML = '<rect x="310" y="808" width="240" height="130"/><g fill="white">' + doubleGleam + '</g>';
  const portrait = loader.querySelector(".loader-portrait");
  const headerPortrait = portrait.cloneNode(true);
  headerPortrait.setAttribute("class", "header-portrait");
  headerPortrait.setAttribute("aria-hidden", "true");
  headerPortrait.querySelector("clipPath").id = "header-lenses";
  headerPortrait.querySelector("[clip-path]").setAttribute("clip-path", "url(#header-lenses)");
  headerPortrait.querySelector("#lens-art").removeAttribute("id");
  document.querySelector(".mast .header-portrait").replaceWith(headerPortrait);
  async function close() {
    if (loader.inert) return;

    loader.inert = true;
    start.disabled = true;
    app.dispatchEvent(new Event("welcome-started"));
    painter.stop();
    const motions = [];
    function animate(element, frames, duration, easing = "ease-out") {
      const motion = element.animate(frames, { duration, easing, fill: "forwards" });
      motions.push(motion);
      return motion.finished;
    }
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (!flag.hidden) {
        await animate(flag, [{ transform: "none" }, { transform: "translateX(-100cqw)" }], 460, "ease-in");
      }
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
    app.querySelector("header").inert = false;
    app.dispatchEvent(new Event("welcome-finished"));

  }
  app.addEventListener("welcome-continue", close);
  function begin(alreadyPainted = false) {
    loader.classList.remove("framing-flag");
    tour.hidden = false;
    tour.querySelector(".tour-body").inert = true;
    tour.querySelector(".tour-controls").dataset.expanded = "false";
    document.querySelector("#tour-back").inert = true;
    app.querySelector("header").inert = true;
    start.hidden = true;
    start.disabled = false;
    start.removeAttribute("lang");
    start.setAttribute("aria-label", "Get Started");
    radioRevealed = false;
    flag.hidden = true;
    radio.hidden = true;
    painter = flagPainter(flag, async () => {
      if (!radio.hidden) return;
      record("welcome","radio-reveal");
      radio.hidden = false;
      await Promise.allSettled(radio.getAnimations().map(animation => animation.finished));
      radioRevealed = true;
      revealStart();
      if (alreadyPainted) start.focus({ preventScroll: true });
    }, alreadyPainted, radioStarted);
  }
  function guideReady() {
    ready = true;
    revealStart();
  }
  function reopen(alreadyPainted) {
    if (loader.isConnected) return;
    app.dataset.intro = "waiting";
    app.prepend(loader);
    begin(alreadyPainted);
  }
  replay.onclick = () => {
    // A fresh welcome also resets the audio gate and any in-flight tour animations.
    if (app.hasAttribute("data-intro")) location.reload();
    else reopen(false);
  };
  app.addEventListener("welcome-back", () => reopen(true));
  begin();
  return guideReady;
}
