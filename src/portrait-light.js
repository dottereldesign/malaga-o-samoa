// Register the light masks against the original head, with a little extra
// room around its 627 × 639 viewBox for the glow to fall off naturally.
export const side = 720, left = -42, top = -55;
export const pulseSeconds = 1.6;
export const bell = (t,peak,width) => Math.exp(-((Math.sin(Math.PI*(t-peak))/width)**2));

export function warmPulse(t) {
  const a=.58*bell(t,.29,.39)+bell(t,.55,.48);
  return {rim:.17+.82*a, etched:.72*a, aura:.31*a};
}

let source;
export function portraitSource() {
  source ??= readPortrait().catch(error => {
    source = undefined;
    throw error;
  });
  return source;
}

async function readPortrait() {
  const response = await fetch(import.meta.env.BASE_URL + "assets/character/master.svg");
  if (!response.ok) throw new Error("Missing character master");
  const svg = new DOMParser().parseFromString(await response.text(),"image/svg+xml");
  const curve = selector => svg.querySelector(selector).getAttribute("d");
  const silhouette = svg.querySelector("#silhouette");
  const paths = [curve("#silhouette"),curve("#ink"),curve("#near-lens path"),curve("#far-lens path")];
  return {silhouette, paths, ...portraitPaths(paths)};
}

export function portraitPaths(paths) {
  const [outline,linework,lenses,far] = paths.map(path=>new Path2D(path));
  lenses.addPath(far);
  return {outline,linework,lenses};
}

export function surface(size) {
  const canvas = typeof document === "undefined" ? new OffscreenCanvas(size,size) : document.createElement("canvas");
  if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  g.scale(size/side,size/side);
  g.translate(-left,-top);
  g.lineCap = g.lineJoin = "round";
  return g;
}

export function luminous(size,path,passes,clip) {
  const g = surface(size);
  g.save();
  if (clip) g.clip(clip,"evenodd");
  for (const [width,color,blur,alpha] of passes) {
    g.globalAlpha = alpha;
    g.lineWidth = width;
    g.strokeStyle = g.shadowColor = color;
    g.shadowBlur = blur * size/side;
    g.stroke(path);
  }
  g.restore();
  return g.canvas;
}

export function pulseLayers(size,{outline,linework}) {
  const rim = luminous(size,outline,[[12,"#ff850b",24,.49],[7,"#ff9711",9,.76],[3.6,"#ffc452",4,1],[1.6,"#fffbd3",0,1]]);
  const etched = luminous(size,linework,[[4,"#ff8013",10,.65],[1.8,"#ffcf66",3,1]]);
  const aura = luminous(size,outline,[[23,"#fb8908",60,.39],[14,"#ffb322",26,.64],[6,"#ffdb79",10,.9]]);
  return {rim,etched,aura};
}

export function welcomeMasks(portrait) {
  const layers = pulseLayers(480,portrait);
  for (const canvas of Object.values(layers)) {
    // Leave the lenses clear so the live SVG reflections show through.
    const ctx = canvas.getContext("2d");
    ctx.globalCompositeOperation = "destination-out";
    ctx.fill(portrait.lenses);
  }
  return layers;
}
