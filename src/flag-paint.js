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

export const revealDelay = 3000;
export const paintDuration = 2600;
const displayDuration = 2600;
const resetDuration = 600;

export function flagPainter(layer) {
  const canvas = layer.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  const paper = ctx?.createImageData(width, height);
  paper?.data.fill(255);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let frame, start, lastTick;
  let field;
  let active = false;

  function prepare() {
    field = new Float32Array(width * height);
    let peak = 0;
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const x = (col + .5 - width/2) / (height/2);
        const y = (row + .5 - height/2) / (height/2);
        const r = hypot(x,y);
        const grain = .055 * hash(col, row) + .08 * noise(40*x,40*y);
        const arrival = min(1,r*5) * (tidalRibbons(x,y) + grain);
        field[row*width+col] = arrival;
        peak = max(peak,arrival);
      }
    }
    for (let i = 0; i < field.length; i++) field[i] /= peak;
  }

  function draw(now) {
    const t = (now-start) % (paintDuration + displayDuration + resetDuration);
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
      ctx.clearRect(0,0,width,height);
      if (t > paintDuration + displayDuration) {
        ctx.fillStyle = `rgba(255,255,255,${(t-paintDuration-displayDuration)/resetDuration})`;
        ctx.fillRect(0,0,width,height);
      }
    }
    frame = requestAnimationFrame(draw);
  }

  function play() {
    cancelAnimationFrame(frame);
    active = true;
    canvas.hidden = !ctx || reducedMotion.matches;
    if (!canvas.hidden) {
      if (!field) prepare();
      start = performance.now();
      lastTick = -Infinity;
      draw(start);
    }
    layer.hidden = false;
  }
  function onMotionChange() { if (active) play(); }
  reducedMotion.addEventListener("change", onMotionChange);
  const timer = setTimeout(play, revealDelay);
  if (ctx && !reducedMotion.matches) prepare();
  return {
    stop() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      reducedMotion.removeEventListener("change", onMotionChange);
    },
  };
}

