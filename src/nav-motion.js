import map from "../public/assets/island-map.svg?raw";
import book from "../public/assets/island-handbook.svg?raw";
import flower from "../public/assets/frangipani.svg?raw";
import { setupMenu } from "./menu-motion.js";
import menu from "../public/assets/woven-menu.svg?raw";

const art = { "island-map": map, "island-handbook": book, frangipani: flower, "woven-menu": menu };
export function navIcon(name) {
  return art[name].replace("<svg ", '<svg aria-hidden="true" focusable="false" width="30" height="30" ');
}

const selectors = [
  ":scope > path, :scope > g > path",
  ":scope > path, :scope > g",
  ":scope > g > use, :scope > circle",
  ":scope > use",
];

// Animate wrappers so each original path keeps its rotation and paint attributes.
function layers(svg, selector) {
  return [...svg.querySelectorAll(selector)].map(node => {
    const group = document.createElementNS(svg.namespaceURI, "g");
    node.before(group);
    group.append(node);
    group.style.transformBox = "fill-box";
    group.style.transformOrigin = "center";
    return group;
  });
}

function entrance(icon, part, count) {
  const sign = (part % 2 ? 1 : -1);
  const angle = part * Math.PI * 2 / count;
  return [
      [`translateX(${sign*12}px) skewY(${sign*30}deg) scaleX(.12)`, "scaleX(.7)", "scaleX(1.1)", "none"],
      ["translateY(-8px) skewY(-25deg) scaleX(.1)", "skewY(10deg) scaleX(.65)", "translateY(1px)", "none"],
      [`translate(${5*Math.sin(angle)}px,${-5*Math.cos(angle)}px) rotate(-100deg) scale(.1)`, "rotate(-32deg) scale(.72)", "rotate(8deg) scale(1.1)", "none"],
      [`translateX(${sign*15}px) scaleX(.12)`, `translateX(${sign*4}px) scaleX(.8)`, "scaleX(1.12)", "none"],
    ][icon];
}


const reveals = [
  "Soft ink", "Rise", "From the portrait", "Focus", "Unroll",
  "Centre opening", "Diagonal sweep", "Two voices", "Ribbon weave", "Typesetter",
];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
async function motion(node, frames, duration, delay = 0) {
  if (reduced.matches) return;
  const animation = node.animate(frames, { duration, delay, fill: "backwards", easing: "cubic-bezier(.22,.74,.28,1)" });
  await animation.finished.catch(() => {});
}

export function setupNavMotion(openMap) {
  const $ = id => document.getElementById(id);
  const app = $("app"), nav = $("nav"), footer = nav.parentElement;
  const title = app.querySelector(".header-wordmark");
  const icons = [...nav.querySelectorAll("svg")];
  const names = [...nav.querySelectorAll("button span")];
  const parts = icons.map((svg, i) => layers(svg, selectors[i]));
  function assemble(index) {
    parts[index].forEach(part => part.getAnimations().forEach(animation => animation.cancel()));
    return Promise.all(parts[index].map((part,i) => motion(part,
        entrance(index,i,parts[index].length).map((transform,step) => ({transform, opacity:step ? 1 : 0})), 460, i*80)));
  }
  icons.slice(0, 3).forEach((svg, index) => {
    svg.closest("button").addEventListener("click", () => assemble(index));
  });
  setupMenu(parts[3]);
  const copy = $("intro-copy"), picker = $("wordmark-picker");
  const key = "malaga-wordmark-style";
  let style = 0;
  try {
    const stored = Number(localStorage.getItem(key));
    if (Number.isInteger(stored) && reveals[stored]) style = stored;
  } catch {}

  async function revealTitle() {
    const heading = title.parentElement;
    heading.getAnimations({subtree:true}).forEach(a => a.cancel());
    heading.querySelectorAll(".word-fragment").forEach(node => node.remove());
    title.style.visibility = "visible";
    if (reduced.matches) return;
    const simple = [
      [{opacity:0}, {opacity:1}],
      [{opacity:0, transform:"translateY(10px)"}, {opacity:1, transform:"none"}],
      [{clipPath:"inset(0 100% 0 0)"}, {clipPath:"inset(0)"}],
      [{filter:"blur(6px)", opacity:0}, {filter:"blur(0px)", opacity:1}],
      [{transform:"perspective(300px) rotateX(-82deg)", opacity:0}, {transform:"perspective(300px) rotateX(9deg)", opacity:1}, {transform:"none"}],
      [{clipPath:"inset(0 50%)", transform:"scale(.88)"}, {clipPath:"inset(0)", transform:"none"}],
      [{clipPath:"polygon(-30% 0,0 0,-30% 100%,-60% 100%)"}, {clipPath:"polygon(-30% 0,135% 0,105% 100%,-60% 100%)"}],
    ];
    if (simple[style]) return motion(title, simple[style], 680);
    const variant = style;
    const count = [2, 5, 12][variant-7];
    title.style.visibility = "hidden";
    const pieces = Array.from({length:count}, (_, i) => {
      const image = title.cloneNode();
      image.alt = "";
      image.classList.add("word-fragment");
      image.style.visibility = "visible";
      const start = i * 100/count, end = 100 - (i+1)*100/count;
      image.style.clipPath = variant === 7 ? (i ? "inset(70% 0 0)" : "inset(0 0 30%)")
        : variant === 8 ? `inset(${start}% 0 ${end}% 0)` : `inset(0 ${end}% 0 ${start}%)`;
      heading.append(image);
      return image;
    });
    await Promise.all(pieces.map((image,i) => motion(image, [
      {opacity:0, transform: variant === 9 ? "translateY(9px) rotate(3deg)" : `translateX(${i%2 ? 16 : -16}px)`},
      {opacity:1, transform:"none"},
    ], 420, i*(variant===7 ? 230 : 55))));
    if (pieces[0].isConnected) title.style.visibility = "visible";
    pieces.forEach(node => node.remove());
  }

  function select(step) {
    style = (style + step + reveals.length) % reveals.length;
    $("word-style").textContent = `${style+1}/10 · ${reveals[style]}`;
    try { localStorage.setItem(key, String(style)); } catch {}
    return revealTitle();
  }
  $("word-prev").onclick = () => select(-1);
  $("word-next").onclick = () => select(1);
  $("word-style").onclick = () => select(0);

  app.addEventListener("welcome-finished", async () => {
    app.dataset.intro = "assembling";
    nav.inert = true;
    $("explore").inert = true;
    $("replay-welcome").disabled = true;
    [...icons, ...names].forEach(node => node.style.visibility = "hidden");
    await select(0);
    for (const [index, svg] of icons.entries()) {
      svg.style.visibility = "visible";
      await assemble(index);
    }
    for (const name of names) {
      name.style.visibility = "visible";
      await motion(name, [{opacity:0, transform:"translateY(4px)"}, {opacity:1, transform:"none"}], 180);
    }
    copy.hidden = picker.hidden = false;
    await motion(copy, [{opacity:0},{opacity:1}], 240);
    $("intro-next").focus({preventScroll:true});
  });

  $("intro-next").onclick = async () => {
    if (app.dataset.intro !== "assembling") return;
    copy.hidden = picker.hidden = true;
    const start = getComputedStyle(footer).transform;
    app.dataset.intro = "docking";
    await motion(footer, [{transform:start},{transform:"none"}], 650);
    const line = document.createElement("div");
    line.className = "nav-rule";
    footer.append(line);
    await motion(line, [{transform:"scaleX(0)"},{transform:"scaleX(1)"}], 360);
    openMap();
    app.dataset.intro = "map";
    await motion($("atlas"), [{opacity:0},{opacity:1}], 460);
    app.dataset.intro = "card";
    await motion($("card"), [{transform:"translateY(calc(100% + 16px))"},{transform:"none"}], 620);
    delete app.dataset.intro;
    line.remove();
    $("explore").inert = false;
    nav.inert = false;
    $("replay-welcome").disabled = false;
    nav.querySelector("[aria-current]").focus({preventScroll:true});
  };
}
