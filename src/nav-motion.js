import { setupTour } from "./tour.js";
import { icon } from "./icons.js";
import map from "../public/assets/island-map.svg?raw";
import flower from "../public/assets/frangipani.svg?raw";
import book from "../public/assets/island-handbook.svg?raw";
import { setupMenu } from "./menu-motion.js";
import menu from "../public/assets/woven-menu.svg?raw";

const art = { "island-map": map, "island-handbook": book, "woven-menu": menu };
export function navIcon(name) {
  if (name === "frangipani") return icon(name, 30);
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
  const angle = part * Math.PI * 2 / count;
  const sign = (part % 2 ? 1 : -1);
  return [
      [`translateX(${sign*12}px) skewY(${sign*30}deg) scaleX(.12)`, "scaleX(.7)", "scaleX(1.1)", "none"],
      ["translateY(-8px) skewY(-25deg) scaleX(.1)", "skewY(10deg) scaleX(.65)", "translateY(1px)", "none"],
      count > 1 ? [
        `translate(${5*Math.sin(angle)}px,${-5*Math.cos(angle)}px) rotate(-100deg) scale(.1)`,
        "rotate(-32deg) scale(.72)", "rotate(8deg) scale(1.1)", "none",
      ] : ["rotate(-15deg) scale(.82)", "rotate(-5deg) scale(.96)", "rotate(3deg) scale(1.06)", "none"],
      [`translateX(${sign*15}px) scaleX(.12)`, `translateX(${sign*4}px) scaleX(.8)`, "scaleX(1.12)", "none"],
    ][icon];
}


const reduced = matchMedia("(prefers-reduced-motion: reduce)");
async function motion(node, frames, duration, delay = 0) {
  if (reduced.matches) return;
  const animation = node.animate(frames, { duration, delay, fill: "backwards", easing: "cubic-bezier(.22,.74,.28,1)" });
  await animation.finished.catch(() => {});
}

export function setupNavMotion(openMap, populateMenu, prepareMap) {
  const $ = id => document.getElementById(id);
  const app = $("app"), nav = $("nav");
  const title = app.querySelector(".header-wordmark");
  const icons = [...nav.querySelectorAll("button > :is(svg, img)")];
  // The tour moves the standalone image. Keep the layered SVG in the navbar
  // so its gradient and petal references stay in place during docking.
  const savedButton = nav.querySelector('[data-tab="Saved"]');
  savedButton.insertAdjacentHTML("afterbegin", flower.replace("<svg ", '<svg class="saved-bloom" aria-hidden="true" focusable="false" '));
  const navFlower = savedButton.querySelector(".saved-bloom");
  const tourFlower = navFlower.cloneNode(true);
  // The tour and navbar both exist during docking. Keep their SVG references local.
  tourFlower.innerHTML = tourFlower.innerHTML.replaceAll("gold", "tour-gold").replaceAll("petal", "tour-petal");
  const tourIcons = icons.map((item, i) => i === 2 ? tourFlower : item);
  const parts = tourIcons.map((item, i) => layers(item, selectors[i]));
  const petals = layers(navFlower, selectors[2]);
  function assemble(index, artwork = parts[index]) {
    artwork.forEach(part => part.getAnimations().forEach(animation => animation.cancel()));
    return Promise.all(artwork.map((part,i) => motion(part,
        entrance(index,i,artwork.length).map((transform,step) => ({transform, opacity:step ? 1 : 0})), 460, i*80)));
  }
  icons.slice(0, 3).forEach((svg, index) => {
    svg.closest("button").addEventListener("click", () => assemble(index, index === 2 ? petals : parts[index]));
  });
  const showMenu = setupMenu(parts[3], populateMenu);
  async function revealTypesetter() {
    if (reduced.matches) return;
    const heading = title.parentElement;
    const count = 12;
    title.style.visibility = "hidden";
    const pieces = Array.from({length:count}, (_, i) => {
      const image = title.cloneNode();
      image.alt = "";
      image.classList.add("word-fragment");
      image.style.visibility = "visible";
      const start = i * 100/count, end = 100 - (i+1)*100/count;
      image.style.clipPath = `inset(0 ${end}% 0 ${start}%)`;
      heading.append(image);
      return image;
    });
    await Promise.all(pieces.map((image,i) => motion(image, [
      {opacity:0, transform: "translateY(9px) rotate(3deg)"},
      {opacity:1, transform:"none"},
    ], 420, i * 55)));
    title.style.visibility = "visible";
    pieces.forEach(node => node.remove());
  }

  setupTour({ nav, icons, tourIcons, assemble, motion, revealTitle: revealTypesetter, openMap, prepareMap });
  return showMenu;
}
