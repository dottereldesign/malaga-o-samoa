// Draw in CSS pixels so the fibres stay fine on short and tall screens alike.
function deckle(height, seed) {
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const point = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const contour = ["M0 0"];
  const fibres = [];
  let nextTear = 65 + random() * 240;
  let y = 0;
  while (y < height) {
    y += 2 + random() * 7;
    if (y >= nextTear && y + 58 < height) {
      const depth = 3 + random() * 7;
      const length = 9 + random() * 42;
      const tip = .18 + random() * .62;
      // A torn lip climbs in uneven steps, then falls away at a different angle.
      for (let step = 0; step <= 12; step++) {
        const t = step / 12;
        const taper = t < tip ? t / tip : (1 - t) / (1 - tip);
        const x = .8 + taper * depth + random() * 1.3;
        const tearY = y + t * length;
        contour.push(`L${point(x, tearY)}`);
        if (step % 3 === 1) {
          fibres.push(`M${point(x, tearY)}q${point(-random() * 2, .3)} ${point(-1 - random() * 3, 1 + random() * 2)}`);
        }
      }
      y += length;
      nextTear = y + 170 + random() * 590;
    } else {
      contour.push(`L${point(.35 + random() ** 2 * 1.2, Math.min(y, height))}`);
    }
  }
  const edge = contour.join("");
  return `<path d="${edge}H-1V0Z" fill="#a99e89" fill-opacity=".65"/>
    <path d="${edge}" fill="none" stroke="#847861" stroke-opacity=".38" stroke-width="1.3"/>
    <path d="${edge}" transform="translate(.85 0)" fill="none" stroke="#fffaf1" stroke-width=".95"/>
    <path d="${fibres.join("")}" fill="none" stroke="#fff9ea" stroke-width=".64" stroke-linecap="round"/>`;
}

export function addHistoryPaperEdges(page) {
  const timeline = page.querySelector(".history-timeline");
  const edges = ["left", "right"].map(side => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.classList.add("history-paper-edge", `history-paper-edge--${side}`);
    page.append(svg);
    return svg;
  });
  let lastHeight = 0;
  function fit() {
    const height = Math.ceil(timeline.offsetTop + timeline.offsetHeight + parseFloat(getComputedStyle(page).paddingBottom));
    if (height === lastHeight || !timeline.isConnected) return;
    lastHeight = height;
    edges.forEach((svg, index) => {
      svg.setAttribute("height", height);
      svg.setAttribute("viewBox", `0 0 13 ${height}`);
      svg.innerHTML = deckle(height, index ? 40722 : 413);
    });
  }
  fit();
  const observer = new ResizeObserver(fit);
  observer.observe(timeline);
  observer.observe(page);
  observer.observe(page.querySelector(".guide-sections"));
  return () => {
    observer.disconnect();
    edges.forEach(svg => svg.remove());
  };
}
