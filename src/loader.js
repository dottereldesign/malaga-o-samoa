import {record} from "./diagnostics.js";
import { flagPainter } from "./flag-paint.js";
import {left, top, side, portraitSource, welcomeMasks, pulseSeconds, warmPulse} from "./portrait-light.js";
import {welcomeSpan} from "./welcome-clock.js";
import {readPreference} from "./preferences.js";

// Each strip repeats exactly at its tile width so the loop has no visible seam.
function strip(width, period, drawing, y = 813) {
  const copies = [];
  for (let x = 310 - width; x < 550 + width; x += width) {
    copies.push(`<g transform="translate(${x} ${y})">${drawing}</g>`);
  }
  return `<g class="lens-drift" style="--travel:${width}px;--period:${period}s">${copies.join("")}</g>`;
}

const doubleGleam = strip(98, 2.6, '<path d="M45 -12h12L15 126H3ZM62 -12h3L23 126h-3Z"/>');

async function prepareMasks() {
  const end = welcomeSpan("welcome","pulse-prepare");
  const portrait = portraitSource();
  let worker;
  try {
    // Start module loading alongside the SVG request. Rasterize all nine
    // blurred strokes before the tap, outside the main rendering thread.
    if (typeof OffscreenCanvas !== "undefined" && typeof Worker !== "undefined") {
      try {
        worker = new Worker(new URL("./pulse-worker.js",import.meta.url),{type:"module"});
      } catch { /* Use the same 2D paths on this thread. */ }
    }
    if (worker) {
      const layers = await new Promise((resolve,reject) => {
        worker.onerror = event => { event.preventDefault(); resolve(null); };
        worker.onmessageerror = () => resolve(null);
        worker.onmessage = ({data}) => resolve(data);
        portrait.then(({paths})=>worker.postMessage(paths)).catch(reject);
      });
      if (layers) {
        for (const [name,image] of Object.entries(layers)) {
          const canvas = document.createElement("canvas");
          canvas.width=image.width;
          canvas.height=image.height;
          canvas.getContext("2d").drawImage(image,0,0);
          image.close();
          layers[name] = canvas;
        }
        end();
        return layers;
      }
    }
    const layers = welcomeMasks(await portrait);
    end();
    return layers;
  } catch {
    end("unavailable",{fault:"asset"});
    return null;
  } finally { worker?.terminate(); }
}

function prepareWarmPulse(logo) {
  const portrait = logo.querySelector(".loader-portrait");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  // Prepare only the three masks used by #219 while the logo awaits a tap.
  const source = motion.matches ? null : prepareMasks();
  return async () => {
    if (motion.matches) return;
    // The tap just released the CSS gleam. Anchor all light masks
    // to this same tap even if the SVG takes another frame to load.
    const tapTime = performance.now();
    const end = welcomeSpan("welcome","pulse-play");
    const masks = [], animations = [];
    const stop = () => animations.forEach(animation => animation.cancel());
    let timeout, fallback = false;
    try {
      const [gleam] = portrait.querySelector(".lens-drift").getAnimations();
      if (gleam) gleam.startTime = tapTime;
      // A slow or unavailable SVG fetch must not skip the pulse or let
      // the bars start early. Use the visible portrait for a lighter glow.
      const layers = await Promise.race([source, new Promise(resolve => {
        timeout = setTimeout(() => resolve(null), 300);
      })]);
      if (motion.matches) return;
      motion.addEventListener("change",stop);
      if (!layers) {
        fallback = true;
        const glow = portrait.animate([
          {filter:"drop-shadow(0 1px 1px #0002)"},
          {filter:"drop-shadow(0 0 4px #ff9217a0)",offset:.29},
          {filter:"drop-shadow(0 0 2px #ff9612a0)",offset:.4},
          {filter:"drop-shadow(0 0 7px #ffac24)",offset:.55},
          {filter:"drop-shadow(0 1px 1px #0002)"},
        ],pulseSeconds*1000);
        glow.startTime = tapTime;
        animations.push(glow);
        await glow.finished;
        return;
      }
      const {width,height} = portrait.viewBox.baseVal;
      const frames = Math.round(pulseSeconds*60);
      for (const [name,canvas] of Object.entries(layers)) {
        canvas.className = "welcome-pulse";
        canvas.setAttribute("aria-hidden","true");
        Object.assign(canvas.style,{
          left:left/width*100+"%", top:top/height*100+"%",
          width:side/width*100+"%", height:side/height*100+"%",
        });
        masks.push(canvas);
        logo.append(canvas);
        const opacity = Array.from({length:frames+1},(_,i) => {
          const t = i/frames;
          // Ease the looping study's resting gold into and out of plain ink.
          return warmPulse(t)[name] * Math.min(1,t/.09,(1-t)/.15);
        });
        const animation = canvas.animate({opacity},pulseSeconds*1000);
        animation.startTime = tapTime;
        animations.push(animation);
      }
      await Promise.allSettled(animations.map(animation => animation.finished));
    } catch {
      // The original SVG and gleam also work without canvas acceleration.
      stop();
    } finally {
      end(motion.matches ? "cancelled" : fallback ? "unavailable" : "ok");
      clearTimeout(timeout);
      motion.removeEventListener("change",stop);
      for (const canvas of masks) {
        canvas.remove();
        canvas.width = canvas.height = 0;
      }
    }
  };
}

export function startLoader(prepareRadio) {
  const guideLoaded = welcomeSpan("welcome","guide-ready");
  let tapped;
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
    if (ready && radioRevealed && start.hidden) {
      start.hidden = false;
      tapped?.();
      tapped = undefined;
    }
  }

  art.insertAdjacentHTML("beforeend", '<g fill="white">' + doubleGleam + '</g>');
  const portrait = loader.querySelector(".loader-portrait");
  const logo = loader.querySelector(".logo-start");
  const directButton = loader.querySelector("#open-guide");
  let tapGate;
  function waitForTap() {
    tapGate = new AbortController();
    const {signal} = tapGate;
    const pulse = prepareWarmPulse(logo);
    const playIntro = prepareRadio();
    logo.classList.add("awaiting-tap");
    logo.disabled = false;
    return new Promise(resolve => {
      const hintTimer = setTimeout(() => logo.classList.add("show-hint"),1000);
      signal.addEventListener("abort", () => {
        clearTimeout(hintTimer);
        directButton.hidden = true;
        logo.disabled = true;
        logo.classList.remove("awaiting-tap","show-hint");
      }, {once:true});
      logo.addEventListener("click", () => {
        tapped = welcomeSpan("welcome","continue-ready");
        record("welcome","logo-tap");
        tapGate.abort();
        resolve(playIntro(pulse()));
      }, {once:true, signal});
    });
  }
  const headerPortrait = portrait.cloneNode(true);
  headerPortrait.setAttribute("class", "header-portrait");
  headerPortrait.setAttribute("aria-hidden", "true");
  headerPortrait.querySelector("clipPath").id = "header-lenses";
  headerPortrait.querySelector("[clip-path]").setAttribute("clip-path", "url(#header-lenses)");
  headerPortrait.querySelector("#lens-art").removeAttribute("id");
  document.querySelector(".mast .header-portrait").replaceWith(headerPortrait);
  async function close(direct) {
    if (loader.inert) return;

    loader.inert = true;
    tapGate?.abort();
    start.disabled = true;
    if (!direct) app.dispatchEvent(new Event("welcome-started"));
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
    app.dispatchEvent(new CustomEvent("welcome-finished", {detail:{direct}}));

  }
  directButton.onclick = () => close(true);
  app.addEventListener("welcome-continue", () => close(false));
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
    }, alreadyPainted, alreadyPainted ? Promise.resolve() : waitForTap());
  }
  function guideReady() {
    guideLoaded();
    ready = true;
    directButton.hidden = !logo.classList.contains("awaiting-tap") || readPreference("malaga-tour-complete") !== "yes";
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
