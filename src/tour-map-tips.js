const styles = [
  ["Field note", { transform: "translateY(9px)" }],
  ["Tide line", { transform: "translateX(14px)" }],
  ["Postcard", { transform: "translateY(5px) rotate(-4deg)" }],
  ["Spotlight", { filter: "blur(5px)" }],
  ["Ribbon", { clipPath: "inset(0 0 0 100%)" }],
  ["Island stamp", { transform: "scale(1.12) rotate(3deg)" }],
  ["Foldout", { transform: "perspective(420px) rotateX(-44deg)" }],
  ["Lantern", { filter: "brightness(.65)", transform: "scale(.97)" }],
  ["Margin note", { clipPath: "inset(0 0 100% 0)", transform: "translateY(-5px)" }],
  ["Speech bubble", { transform: "scale(.85) translateX(8px)" }],
];

export function setupMapTips(panel) {
  const tips = panel.querySelector("#tour-map-tips");
  const picker = panel.querySelector("#tour-tip-style");
  const rows = ["location", "filter"].map(name => tips.querySelector(`[data-tip="${name}"]`));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let run = 0, timer, animation;
  for (const [i, [name]] of styles.entries()) picker.add(new Option(`${i + 1}. ${name}`, name));
  try {
    const saved = localStorage.getItem("malaga-map-tip-style");
    if (styles.some(([name]) => name === saved)) picker.value = saved;
  } catch {}

  function stop() {
    run++;
    clearTimeout(timer);
    animation?.cancel();
    tips.hidden = picker.hidden = true;
    for (const row of rows) {
      row.hidden = true;
      row.querySelector(".tip-caption").hidden = true;
    }
  }

  function play(afterZoom = false) {
    stop();
    const current = run;
    const [name, entrance] = styles[picker.selectedIndex];
    tips.dataset.style = name;
    const animate = async (el, frames, duration) => {
      if (reduced.matches) return;
      animation = el.animate(frames, { duration, easing: "cubic-bezier(.25,.7,.25,1)" });
      await animation.finished.catch(() => {});
    };
    async function reveal(index) {
      const row = rows[index];
      row.hidden = false;
      await animate(row.querySelector(".tip-control"), [{transform: "translateX(105%)"}, {transform: "none"}], 620);
      if (current !== run) return;
      const caption = row.querySelector(".tip-caption");
      caption.hidden = false;
      await animate(caption, [{opacity: 0, ...entrance}, {opacity: 1, transform: "none", filter: "none", clipPath: "inset(0)"}], 780);
      if (current === run && index === 0) timer = setTimeout(() => reveal(1), 1800);
    }
    timer = setTimeout(() => {
      picker.hidden = tips.hidden = false;
      reveal(0);
    }, afterZoom && !reduced.matches ? 1500 : 0);
  }
  picker.onchange = () => {
    try { localStorage.setItem("malaga-map-tip-style", picker.value); } catch {}
    play();
    picker.hidden = false;
    picker.focus({preventScroll:true});
  };
  return { play, stop };
}
