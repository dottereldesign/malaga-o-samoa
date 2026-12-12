// Run with Node, Playwright Chromium and FFmpeg (or set FFMPEG_PATH).
// Optional arguments are study IDs, e.g. node scripts/render-golden-edge.mjs gold-smile
import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {chromium} from "@playwright/test";
import {goldenStudies} from "../src/character-studies.js";

const directory = new URL("../public/assets/character/", import.meta.url);
const previews = new URL("previews/", directory);
await mkdir(previews,{recursive:true});
const master = await readFile(new URL("master.svg", directory), "utf8");
const requested = process.argv.slice(2).filter(arg => arg !== "--previews-only");
const shots = goldenStudies.filter(shot => !requested.length || requested.includes(shot.id));
if (!shots.length) throw new Error("Unknown Golden Edge study");

// This function runs inside Chromium. Work in the original 627 x 639 SVG space.
function setupDrawing(source) {
  const doc = new DOMParser().parseFromString(source, "image/svg+xml");
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 800;
  const ctx = canvas.getContext("2d", {willReadFrequently:true, alpha:false});
  const tau = Math.PI * 2;
  const degree = Math.PI / 180;
  const clamp = x => Math.max(0, Math.min(1,x));
  const ease = x => clamp(x) ** 2 * (3 - 2*clamp(x));

  // Each action has a lead, a peak and a separate release. Delay softer tissue
  // relative to the skull. All movements meet at the same neutral pose.
  function performanceAt(id, t) {
    const beat = (start, crest, end) => t < crest
      ? ease((t-start)/(crest-start)) : ease((end-t)/(end-crest));
    const breath = Math.sin(Math.PI*t) ** 2;
    const wave = (cycles, lag=0) => Math.sin(tau*(cycles*t-lag))*breath;
    let pitch = 0, yaw = 0, roll = 0, x = 0, y = -2.4*breath, scale = 1;
    let smile = 0, lift = 0, wind = 0, jaw = 0, whistle = 0, slip = 0, laugh = 0;
    let turn = t, flare = 0, crest = .46;
    switch (id) {
      case "gold-smile":
        smile = 1.27*beat(.09,.51,.96);
        lift = .23*beat(.02,.30,.67);
        yaw = -2.6*beat(.02,.47,.94);
        roll = -2.2*beat(.15,.64,.99);
        pitch = -1.5*smile;
        flare = beat(.35,.51,.69);
        break;
      case "gold-sun":
        pitch = 1.8*beat(0,.16,.29) - 6.1*beat(.15,.55,1);
        yaw = 3*beat(.16,.57,.94);
        roll = -.94*breath;
        x = -6*breath;
        y = 1.8*pitch;
        jaw = .33*beat(.3,.69,.98);
        wind = .25*wave(1.5,.32);
        turn = 1-t;
        crest = .57;
        break;
      case "gold-brow":
        lift = beat(.08,.27,.83) + .32*beat(.46,.55,.74);
        roll = 5*beat(.12,.4,.91);
        yaw = -4.6*beat(.04,.34,.93);
        scale += .035*breath;
        smile = .38*beat(.42,.69,.94);
        turn = t + .09*wave(1);
        flare = beat(.18,.28,.42);
        crest = .33;
        break;
      case "gold-nod":
        pitch = -1.6*beat(.02,.12,.22) + 6*beat(.14,.33,.5) + 3.3*beat(.44,.62,.84);
        y = pitch*1.7;
        slip = .18*beat(.27,.38,.55) + .12*beat(.57,.66,.8);
        smile = .36*beat(.39,.71,.98);
        turn = t + .065*wave(2,.24);
        flare = beat(.49,.63,.78);
        break;
      case "gold-shades":
        pitch = 4.6*beat(.02,.41,.89) - 1.2*beat(.65,.82,1);
        slip = beat(.16,.43,.79) - .08*beat(.76,.81,.9);
        lift = .7*beat(.22,.53,.76);
        yaw = -1.8*breath;
        scale += .028*breath;
        flare = beat(.5,.69,.78);
        turn = 1-t + .07*wave(2);
        break;
      case "gold-wind":
        wind = 1.3*beat(.04,.31,.58) + .99*beat(.38,.6,.93) + .14*wave(4,.13);
        yaw = 2.9*beat(.07,.46,.98);
        roll = -2.5*beat(.24,.58,.95);
        pitch = -.86*wind;
        turn = 1-t;
        crest = .41;
        break;
      case "gold-listen":
        roll = -6.4*beat(.07,.48,.96);
        yaw = 6.6*beat(.04,.36,.93);
        pitch = 2.6*beat(.18,.53,.93);
        x = 11*breath;
        y = 5*breath;
        lift = .44*beat(.2,.46,.8);
        turn = t + .18*wave(1,.55);
        crest = .6;
        break;
      case "gold-whistle":
        whistle = beat(.08,.32,.5) + .87*beat(.4,.61,.92);
        jaw = .52*whistle;
        pitch = -2.1*whistle;
        roll = 2.5*wave(1.45,.17);
        lift = .35*beat(.16,.39,.68);
        flare = beat(.23,.31,.39) + beat(.5,.61,.72);
        break;
      case "gold-laugh":
        smile = 1.16*beat(.02,.43,.98);
        laugh = .86*beat(.19,.42,.72) + .57*beat(.49,.61,.78);
        jaw = laugh;
        pitch = -3.4*beat(.11,.4,.79) + 1.45*wave(4,.18);
        y += 4*wave(4,.21);
        yaw = -2.6*breath;
        wind = .18*wave(4,.36);
        flare = beat(.36,.45,.53);
        turn = 1-t;
        break;
      case "gold-groove":
        roll = 4.3*wave(1.5,.05);
        yaw = 4.5*wave(1.5,.29);
        pitch = 2.9*wave(3,.1);
        y += 6*wave(3,.13);
        x = 10*wave(1.5,.09);
        smile = .56*breath;
        wind = .30*wave(3,.31);
        turn = t + .13*wave(1.5,.23);
        flare = wave(1.5,.24) ** 2;
        break;
    }
    const intensity = beat(0,crest,1);
    return {id, pitch, yaw, roll, x, y, scale, smile, lift, wind, jaw, whistle, slip, laugh, turn, flare, intensity};
  }

  // The head, visible ear and bridge sit at different depths. Project the
  // original Bézier controls, keeping the frames rigid over the cheekbones.
  function point(x,y,eyebrow = false) {
    const bell = (cx,cy,rx,ry) => Math.exp(-(((x-cx)/rx)**2 + ((y-cy)/ry)**2));
    const face = bell(445,318,205,232);
    const depth = 194*face + 69*bell(481,316,66,66) - 113*bell(157,372,99,129);
    const corner = bell(406,403,54,53);
    const lips = bell(475,395,64,32);
    const cheek = bell(362,362,89,75);
    const chin = ease((y-380)/123)*ease((x-225)/144);
    const brow = eyebrow ? ease((401-x)/38) : 0;
    const quiff = ease((147-y)/106);
    const temple = ease((285-x)/148)*ease((271-y)/180);
    const glasses = eyebrow ? 0 : ease((x-151)/185)*ease((y-160)/54)*ease((351-y)/62);
    const hair = quiff * (1 + .21*Math.sin(x*.046));
    const farCorner = bell(536,386,28,34);
    return p => [
      x + p.yaw*degree*depth - p.smile*(12*corner+5*cheek) + p.whistle*(17*corner+5*lips)
        - p.wind*(26*hair+17*temple) + p.slip*6*glasses - p.jaw*5*chin,
      y + p.pitch*degree*depth - p.smile*(23*corner+5*cheek+7*farCorner)
        + p.whistle*7*corner + p.jaw*13*chin - p.lift*21*brow
        - p.wind*(12*hair+7*temple*Math.sin(x*.04)) + p.slip*18*glasses,
    ];
  }
  function rig(data) {
    // In the master the near eyebrow and glasses meet at the bridge in
    // one contour. Split the two sides there for the raised-brow pose.
    const browStart = data.indexOf("L398.25 228.09");
    const browEnd = data.indexOf("C403.53 224.4");
    const curves = [];
    for (const match of data.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
      const [,op,coords] = match;
      const eyebrow = browStart >= 0 && match.index >= browStart && match.index < browEnd;
      const numbers = coords.match(/-?[\d.]+/g)?.map(Number) ?? [];
      const stride = {M:2, L:2, Q:4, C:6}[op];
      if (op === "Z") curves.push({op});
      for (let first=0; first<numbers.length; first+=stride) {
        const anchors = [];
        for (let i=first; i<first+stride; i+=2) anchors.push(point(numbers[i],numbers[i+1],eyebrow));
        curves.push({op,anchors});
      }
    }
    return pose => {
      const shape = new Path2D();
      for (const {op,anchors} of curves) {
        if (op === "Z") shape.closePath();
        if (op === "M") shape.moveTo(...anchors[0](pose));
        if (op === "L") shape.lineTo(...anchors[0](pose));
        if (op === "Q") shape.quadraticCurveTo(...anchors[0](pose),...anchors[1](pose));
        if (op === "C") shape.bezierCurveTo(...anchors[0](pose),...anchors[1](pose),...anchors[2](pose));
      }
      return shape;
    };
  }
  const fromMaster = selector => rig(doc.querySelector(selector).getAttribute("d"));
  const silhouette = fromMaster("#silhouette"), ink = fromMaster("#ink");
  const nearLens = fromMaster("#near-lens path"), farLens = fromMaster("#far-lens path");
  const cheekLine = rig("M383 376 Q353 389 361 409 Q364 388 383 376Z");
  const smileLine = rig("M400 446 Q408 428 418 427 Q407 434 400 446Z");
  const filaments = rig([
    "M238 31 Q278 4 316 23 Q280 11 238 31Z",
    "M286 25 Q326 32 333 63 Q319 37 286 25Z",
    "M317 26 Q363 20 370 71 Q355 28 317 26Z",
    "M369 53 Q394 60 398 82 Q386 65 369 53Z",
    "M165 66 Q183 37 207 34 Q188 43 165 66Z",
    "M115 106 Q129 72 166 68 Q140 71 115 106Z",
    "M81 148 Q102 115 124 119 Q97 122 81 148Z",
    "M60 244 Q64 219 80 209 Q67 223 60 244Z",
    "M390 321 Q409 310 416 285 Q410 314 390 321Z",
    "M345 228 Q373 216 399 231 Q372 221 345 228Z",
    "M457 211 Q478 190 507 192 Q476 195 457 211Z",
    "M340 35 Q357 49 355 66 Q350 45 340 35Z",
    "M384 79 Q396 90 389 105 Q393 92 384 79Z",
    "M319 49 Q341 74 323 93 Q336 73 319 49Z",
    "M539 523 Q555 494 549 480 Q550 499 539 523Z",
    "M566 441 Q583 492 555 531 Q574 489 566 441Z",
    "M556 493 Q544 539 515 549 Q539 535 556 493Z",
    "M530 522 Q497 564 452 563 Q499 559 530 522Z",
  ].join(""));
  function glow(x,y,radius,stops) {
    const gradient = ctx.createRadialGradient(x,y,0,x,y,radius);
    stops.forEach(([at,colour]) => gradient.addColorStop(at,colour));
    ctx.fillStyle = gradient;
    ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
  }

  function light(p, outline) {
    const angle = Math.PI * (-.51 + 1.76*p.turn);
    const cx = 320 + 261*Math.cos(angle), cy = 302 + 287*Math.sin(angle);
    // A narrow, hot core and two falloffs, one reflected from the opposite
    // edge. Keep glow inside the ink, with just a fine line outside.
    ctx.save();
    const topLight = p.id === "gold-wind" ? .98 : .72;
    const earLight = p.id === "gold-listen" ? .93 : .60;
    for (const [x,y,power,radius] of [[cx,cy,1,320],[625-cx,610-cy,earLight,260],[376,69,topLight,255]]) {
      ctx.save();
      ctx.globalAlpha = power*p.intensity;
      const gradient = ctx.createRadialGradient(x,y,0,x,y,radius);
      gradient.addColorStop(0,"#ffd278");
      gradient.addColorStop(.53,"#f6982aca");
      gradient.addColorStop(1,"#ff7c0000");
      ctx.strokeStyle = gradient;
      ctx.lineJoin = "round";
      ctx.lineWidth = 3.7;
      ctx.stroke(outline);
      ctx.clip(outline);
      ctx.globalCompositeOperation = "lighter";
      for (const [width,blur,opacity] of [[45,23,.52],[18,6,.58],[6,1,.95]]) {
        ctx.lineWidth = width;
        ctx.filter = "blur(" + blur + "px)";
        ctx.globalAlpha = opacity*power*p.intensity;
        ctx.stroke(outline);
      }
      ctx.filter = "none";
      ctx.globalAlpha = power*p.intensity;
      ctx.fillStyle = gradient;
      ctx.fill(filaments(p));
      ctx.restore();
    }
    const shine = 331 + 216*p.turn;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const lenses = nearLens(p);
    lenses.addPath(farLens(p));
    ctx.clip(lenses);
    ctx.globalAlpha = p.intensity*.8;
    glow(shine,233,100,[[0,"#ffc564d9"],[.4,"#f88d0045"],[1,"#cf5d0000"]]);
    ctx.translate(shine,239);
    ctx.transform(1,0,-.4,1,0,0);
    ctx.fillStyle = "#ffd88865";
    ctx.fillRect(0,-70,11,155);
    ctx.fillRect(16,-70,2.5,155);
    ctx.restore();
    const glint = {
      "gold-brow":[306,259], "gold-wind":[362,57], "gold-groove":[399,232],
      "gold-listen":[136,321], "gold-whistle":[484,214], "gold-laugh":[355,235],
    }[p.id] || [538,205];
    const [gx,gy] = point(...glint)(p);
    const shinePower = Math.exp(-(((p.turn-.39)/.17)**2));
    ctx.globalAlpha = clamp(.95*p.flare + p.intensity*shinePower*.66);
    glow(gx,gy,37,[[0,"#fff9b7"],[.12,"#ffc349cf"],[.48,"#ff8b0026"],[1,"#ed6c0000"]]);
    ctx.translate(gx,gy);
    ctx.rotate(-.25);
    ctx.fillStyle = "#fff6d6";
    ctx.fill(new Path2D("M-24 0Q-1 -1 -1 -2L0 -14L1 -2Q2 -1 24 0Q2 1 1 2L0 14L-1 2Q-2 1 -24 0Z"));
    ctx.restore();
  }

  function animate(id,t) {
    const p = performanceAt(id,t);
    ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle = "#ebe6de";
    ctx.fillRect(0,0,800,800);
    ctx.translate(400,400);
    ctx.scale(1.145*p.scale,1.145*p.scale);
    ctx.translate(p.x,p.y);
    ctx.rotate((p.roll+p.pitch*.65)*degree);
    ctx.translate(-318,-305);
    const outline = silhouette(p);
    ctx.fillStyle = "white";
    ctx.fill(outline);
    ctx.fillStyle = "black";
    ctx.fill(ink(p),"evenodd");
    if (p.smile > 0) {
      ctx.globalAlpha = clamp(p.smile ** 2);
      ctx.fill(cheekLine(p));
      ctx.fill(smileLine(p));
      ctx.globalAlpha = 1;
    }
    if (p.slip > .5) {
      const [x,y] = point(349,237,true)(p);
      ctx.save();
      ctx.translate(x,y);
      ctx.globalAlpha = ease((p.slip-.5)*2);
      ctx.fill(new Path2D("M-22 13 Q-1 -7 22 0 Q3 -2 -22 13ZM-1 2 Q7 11 10 0Z"));
      ctx.restore();
    }
    if (p.laugh > 0) {
      ctx.save();
      ctx.globalAlpha = ease(p.laugh*4);
      const h = p.laugh*23;
      ctx.fill(rig(`M405 406 Q455 387 495 383 Q528 370 539 383 Q488 ${405+h} 405 406Z`)(p));
      ctx.fillStyle = "#fff";
      ctx.fill(rig(`M413 405 Q463 388 494 387 Q523 375 533 383 Q487 ${400+h*.78} 413 405Z`)(p));
      ctx.restore();
    }
    if (p.whistle > 0) {
      const [x,y] = point(496,385)(p);
      ctx.beginPath();
      ctx.ellipse(x,y,13*p.whistle,11*p.whistle,-.27,0,tau);
      ctx.fill();
    }
    light(p,outline);
  }
  window.drawFrame = (id,t) => {
    animate(id,t);
    return canvas.toDataURL("image/png").split(",")[1];
  };
}

async function render(browser, shot) {
  const page = await browser.newPage();
  await page.evaluate(setupDrawing,master);
  const sample = frame => page.evaluate(({id,t}) => window.drawFrame(id,t), {id:shot.id, t:frame/shot.frameCount});
  if (process.env.GOLDEN_PROOF) {
    for (let i=0;i<6;i++) {
      const frame = await sample(Math.floor(shot.frameCount*i/6));
      await writeFile(process.env.GOLDEN_PROOF + "/" + shot.id + "-" + i + ".png",Buffer.from(frame,"base64"));
    }
  } else if (!process.argv.includes("--previews-only")) {
    const ffmpeg = spawn(process.env.FFMPEG_PATH || "ffmpeg", [
      "-loglevel","error","-y","-f","image2pipe","-framerate",String(shot.fps),"-i","pipe:0",
      "-an","-c:v","libx264","-pix_fmt","yuv420p","-crf","13","-preset","fast","-threads","3",
      "-g","30","-movflags","+faststart", fileURLToPath(new URL(shot.movie,directory)),
    ],{stdio:["pipe","ignore","inherit"]});
    const done = once(ffmpeg,"close");
    for (let f=0;f<shot.frameCount;f++) {
      const png = Buffer.from(await sample(f),"base64");
      if (!ffmpeg.stdin.write(png)) await once(ffmpeg.stdin,"drain");
    }
    ffmpeg.stdin.end();
    const [code] = await done;
    if (code !== 0) throw new Error("Encoding failed for " + shot.id);
  }
  if (!process.env.GOLDEN_PROOF) {
    // A phone can show six loops at once. Give previews smaller decode
    // surfaces while keeping every frame of the full resolution film.
    const preview = spawn(process.env.FFMPEG_PATH || "ffmpeg", [
      "-loglevel","error","-y","-i",fileURLToPath(new URL(shot.movie,directory)),
      "-vf","scale=352:352:flags=lanczos","-c:v","libx264","-crf","17","-threads","3",
      "-movflags","+faststart",fileURLToPath(new URL(shot.movie,previews)),
    ],{stdio:"inherit"});
    const [code] = await once(preview,"close");
    if (code !== 0) throw new Error("Preview failed for " + shot.id);
  }
  await page.close();
  console.log(shot.id, shot.frameCount, "frames");
}

const browser = await chromium.launch();
try {
  const queue = shots.values();
  async function work() {
    for (const shot of queue) await render(browser,shot);
  }
  await Promise.all([work(),work()]);
} finally {
  await browser.close();
}
