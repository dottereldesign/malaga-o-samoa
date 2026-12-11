import {span, record} from "./diagnostics.js";
// Each field gives the time at which pigment reaches a point on the paper.
// Coordinates share a scale on both axes so brush marks keep their shape.
const { abs, floor, hypot, max, min, sin } = Math;
function hash(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y) {
  const i = floor(x), j = floor(y);
  let u = x - i, v = y - j;
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  const a = hash(i, j) * (1 - u) + hash(i + 1, j) * u;
  const b = hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u;
  return a + (b - a) * v;
}

function tidalRibbons(x, y) {
  return abs(x) * .45 + abs(y + .2 * sin(x * 8)) * .95 + .17 * noise(x * 2, y * 42);
}

let cachedField;
const paintDuration = 2600;

export function flagPainter(layer, onReady, alreadyPainted, radioStarted) {
  const canvas = layer.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  const paper = ctx?.createImageData(width, height);
  paper?.data.fill(255);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let frame, start, lastTick;
  let field = cachedField?.width === width && cachedField.height === height ? cachedField.field : null;
  let pixels, row = 0, peak = 0, prepTimer, stopped = false;
  let active = false;

  let endPreparation;
  function prepare(deadline = Infinity) {
    if (field || stopped) return;
    endPreparation ??= span("welcome","flag-prepare");
    pixels ??= new Float32Array(width * height);
    for (; row < height; row++) {
      if (row % 4 === 0 && performance.now() >= deadline) {
        prepTimer = setTimeout(() => prepare(performance.now() + 4), 0);
        return;
      }
      for (let col = 0; col < width; col++) {
        const x = (col + .5 - width/2) / (height/2);
        const y = (row + .5 - height/2) / (height/2);
        const r = hypot(x,y);
        const grain = .055 * hash(col, row) + .08 * noise(40*x,40*y);
        const arrival = min(1,r*5) * (tidalRibbons(x,y) + grain);
        pixels[row*width+col] = arrival;
        peak = max(peak,arrival);
      }
    }
    field = pixels;
    for (let i = 0; i < field.length; i++) field[i] /= peak;
    cachedField = {width, height, field};
    endPreparation();
  }

  function draw(now) {
    const t = now - start;
    if (t <= paintDuration && now-lastTick >= 30) {
      // A small dab under the face sweeps outward, then settles at the edges.
      const progress = 1 - .96 * (1 - t / paintDuration) ** 3;
      for (let i = 0; i < field.length; i++) {
        paper.data[i*4+3] = min(255,max(0,(field[i]-progress)*10000));
      }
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
      clearTimeout(prepTimer);
      if (!field) prepare();
      start = performance.now();
      lastTick = -Infinity;
      draw(start);
    } else onReady();
  }
  function onMotionChange() { if (active) play(); }
  reducedMotion.addEventListener("change", onMotionChange);
  let timer;
  radioStarted.then(delay => { if (!stopped) timer = setTimeout(play, alreadyPainted ? 0 : delay); });
  if (!alreadyPainted && ctx && !reducedMotion.matches) prepTimer = setTimeout(() => prepare(performance.now() + 4), 0);
  return {
    stop() {
      stopped = true;
      clearTimeout(prepTimer);
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      reducedMotion.removeEventListener("change", onMotionChange);
    },
  };
}

