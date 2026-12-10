import map from "../public/assets/island-map.svg?raw";
import book from "../public/assets/island-handbook.svg?raw";
import flower from "../public/assets/frangipani.svg?raw";
import menu from "../public/assets/woven-menu.svg?raw";

const art = { "island-map": map, "island-handbook": book, frangipani: flower, "woven-menu": menu };
export function navIcon(name) {
  return art[name].replace("<svg ", '<svg aria-hidden="true" focusable="false" width="30" height="30" ');
}

const styles = [
  "First light", "Gentle rise", "Touchdown", "Trade winds", "Unfold",
  "Island swell", "Piece by piece", "Compass turn", "Ripple trail", "Hand assembled",
];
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

function entrance(style, icon, part, count) {
  const sign = (part % 2 ? 1 : -1);
  const angle = part * Math.PI * 2 / count;
  switch (style) {
    case 0: return ["none", "none"];
    case 1: return ["translateY(7px)", "none"];
    case 2: return ["scale(.25)", "scale(1.16)", "scale(.95)", "none"];
    case 3: return [`translateX(${sign * 9}px) rotate(${sign * 14}deg)`, "none"];
    case 4: return [[ "scaleX(.04)", "skewY(-12deg) scaleX(.4)", "none" ],
      [ "scaleX(.04)", "skewY(8deg) scaleX(.75)", "none" ],
      [ "rotate(-38deg) scale(.1)", "scale(1.08)", "none" ],
      [ "scaleX(.05)", "scaleX(1.08)", "none" ]][icon];
    case 5: return [`translateY(8px) rotate(${sign * 15}deg)`, "translateY(-3px) scaleY(1.1)", "translateY(1px)", "none"];
    case 6: return [`translate(${Math.cos(angle)*10}px,${Math.sin(angle)*10}px) scale(.18)`, "scale(1.08)", "none"];
    case 7: return [`rotate(${[90,-75,135,-40][icon] * sign}deg) scale(.28)`, `rotate(${-sign*10}deg)`, "none"];
    case 8: return ["scale(.08)", "scale(1.28,.82)", "scale(.89,1.12)", "scale(1.04,.98)", "none"];
    default: return [
      [`translateX(${sign*12}px) skewY(${sign*30}deg) scaleX(.12)`, "scaleX(.7)", "scaleX(1.1)", "none"],
      ["translateY(-8px) skewY(-25deg) scaleX(.1)", "skewY(10deg) scaleX(.65)", "translateY(1px)", "none"],
      [`translate(${5*Math.sin(angle)}px,${-5*Math.cos(angle)}px) rotate(-100deg) scale(.1)`, "rotate(-32deg) scale(.72)", "rotate(8deg) scale(1.1)", "none"],
      [`translateX(${sign*15}px) scaleX(.12)`, `translateX(${sign*4}px) scaleX(.8)`, "scaleX(1.12)", "none"],
    ][icon];
  }
}

export function setupNavMotion() {
  const icons = [...document.querySelectorAll("#nav svg")];
  const parts = icons.map((svg, i) => layers(svg, selectors[i]));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const key = "malaga-nav-motion";
  let style = 0;
  try {
    const saved = Number(localStorage.getItem(key));
    if (Number.isInteger(saved) && styles[saved]) style = saved;
  } catch {}
  let run = 0;
  let playing = [];
  const label = document.querySelector("#motion-name");
  function updateLabel() {
    label.textContent = `${String(style + 1).padStart(2, "0")} / 10 · ${styles[style]}`;
  }
  async function play() {
    const id = ++run;
    playing.forEach(animation => animation.cancel());
    playing = [];
    icons.forEach(svg => { svg.style.opacity = reduced.matches ? "" : "0"; });
    if (reduced.matches) return;
    for (const [index, svg] of icons.entries()) {
      svg.style.opacity = "";
      const targets = style < 3 ? [svg] : parts[index];
      playing = targets.map((target, i) => {
        const transforms = entrance(style, index, i, targets.length);
        return target.animate(transforms.map((transform, step) => ({
          transform, opacity: step ? 1 : 0,
        })), {
          duration: style < 3 ? 300 : 460,
          delay: i * (style >= 6 ? 80 : 30),
          easing: "cubic-bezier(.22,.72,.26,1)", fill: "backwards",
        });
      });
      await Promise.allSettled(playing.map(animation => animation.finished));
      if (run !== id) return;
    }
    playing = [];
  }
  function change(step) {
    style = (style + step + styles.length) % styles.length;
    try { localStorage.setItem(key, String(style)); } catch {}
    updateLabel();
    play();
  }
  updateLabel();
  document.querySelector("#motion-prev").onclick = () => change(-1);
  document.querySelector("#motion-next").onclick = () => change(1);
  document.querySelector("#motion-replay").onclick = play;
  document.querySelector("#app").addEventListener("welcome-finished", play);
  reduced.addEventListener("change", play);
}
