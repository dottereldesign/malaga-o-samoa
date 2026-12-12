import {span, record} from "./diagnostics.js";
import {prepareField, updateAlpha} from "./flag-field.js";

let cachedField;
const paintDuration = 2600;

export function flagPainter(layer, onReady, alreadyPainted, radioStarted) {
  const canvas = layer.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  let paper;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let frame, start, lastTick;
  let worker, previous = 0, stopped = false, active = false, endPreparation;
  function hasField() {
    return cachedField?.width === width && cachedField.height === height;
  }
  function stopWorker() {
    worker?.terminate();
    worker = undefined;
  }
  function warmField() {
    if (stopped || alreadyPainted || !ctx || reducedMotion.matches || hasField()) return;
    endPreparation = span("welcome","flag-prepare");
    try {
      worker = new Worker(new URL("./flag-field-worker.js", import.meta.url), {type:"module"});
      worker.onmessage = event => {
        if (stopped || !worker) return;
        cachedField = event.data;
        stopWorker();
        endPreparation();
      };
      worker.onerror = stopWorker;
      worker.postMessage({width,height});
    } catch { stopWorker(); }
  }

  function draw(now) {
    const t = now - start;
    if (t <= paintDuration && now-lastTick >= 30) {
      // A small dab under the face sweeps outward, then settles at the edges.
      const progress = 1 - .96 * (1 - t / paintDuration) ** 3;
      updateAlpha(cachedField, paper.data, previous, progress);
      previous = progress;
      ctx.putImageData(paper,0,0);
      lastTick = now;
    }
    if (t > paintDuration) {
      record("welcome","flag-paint","ok",{ms:Math.round(now-start)});
      ctx.clearRect(0,0,width,height);
      onReady();
      return;
    }
    frame = requestAnimationFrame(draw);
  }

  function play() {
    cancelAnimationFrame(frame);
    active = true;
    layer.hidden = false;
    canvas.hidden = alreadyPainted || !ctx || reducedMotion.matches;
    if (!canvas.hidden) {
      stopWorker();
      if (!hasField()) {
        endPreparation ??= span("welcome","flag-prepare");
        cachedField = prepareField(width, height);
        endPreparation();
      }
      paper ??= ctx.createImageData(width, height);
      paper.data.fill(255);
      previous = 0;
      start = performance.now();
      lastTick = -Infinity;
      draw(start);
    } else onReady();
  }
  function onMotionChange() { if (active) play(); }
  reducedMotion.addEventListener("change", onMotionChange);
  let timer;
  radioStarted.then(async mode => {
    if (stopped) return;
    const loader = layer.parentElement;
    loader.classList.add("framing-flag");
    if (alreadyPainted) return play();
    warmField();
    // Keep the existing no-tap lead-in for visitors with the radio turned off.
    if (mode === "automatic") {
      timer = setTimeout(play, 3000);
      return;
    }
    // Wait for both letterbox panels, including if reduced motion cancels
    // their transitions. The flag is ready on the very next paint.
    const bars = loader.querySelector(".loader-letterbox");
    const motions = bars.getAnimations({subtree:true});
    await Promise.allSettled(motions.map(animation => animation.finished));
    if (!stopped) play();
  });
  return {
    stop() {
      stopped = true;
      stopWorker();
      paper = undefined;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      reducedMotion.removeEventListener("change", onMotionChange);
    },
  };
}

