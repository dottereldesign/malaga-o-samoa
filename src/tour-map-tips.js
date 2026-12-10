export function setupMapTips(panel) {
  const tips = panel.querySelector("#tour-map-tips");
  const rows = ["location", "filter"].map(name => tips.querySelector(`[data-tip="${name}"]`));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let run = 0, timer, animation;
  function stop() {
    run++;
    clearTimeout(timer);
    animation?.cancel();
    tips.hidden = true;
    for (const row of rows) {
      row.hidden = true;
      row.querySelector(".tip-caption").hidden = true;
    }
  }

  function play(afterZoom = false) {
    stop();
    const current = run;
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
      await animate(caption, [{opacity: 0, transform: "scale(.85) translateX(8px)"}, {opacity: 1, transform: "none"}], 780);
      if (current === run && index === 0) timer = setTimeout(() => reveal(1), 1800);
    }
    timer = setTimeout(() => {
      tips.hidden = false;
      reveal(0);
    }, afterZoom && !reduced.matches ? 1500 : 0);
  }
  return { play, stop };
}
