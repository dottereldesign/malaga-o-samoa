import bounds from "./bounds.json";
import { icon } from "./icons.js";
import { setupMapTips } from "./tour-map-tips.js";

const gentleRise = [
  { opacity: 0, transform: "translateY(10px)" },
  { opacity: 1, transform: "none" },
];

function renderPlanComparison(body) {
  const freeFeatures = ["Offline island maps", "Stories &amp; visitor tips", "Saved stops",
    "Handbook &amp; phrases", "Travel &amp; stays directory"];
  const memberExtras = ["Flight status", "Ferry schedules", "Island weather forecasts", "Local tide times", "Events calendar", "Travel journal"];
  function cell(feature, included) {
    const status = included ? "Included" : "Not included";
    return `<td><span class="benefit"><span class="benefit-mark ${included ? "included" : "excluded"}">
      ${icon(included ? "check" : "close", 16)}<span class="visually-hidden">${status}</span>
      </span><span>${feature}</span></span></td>`;
  }
  body.innerHTML = [...freeFeatures, ...memberExtras].map(feature =>
    `<tr>${cell(feature, freeFeatures.includes(feature))}${cell(feature, true)}</tr>`).join("");
}

export function setupTour({ nav, icons, assemble, motion, revealTitle, openMap }) {
  const byId = id => document.getElementById(id);
  const app = byId("app"), tour = byId("tour"), explore = byId("explore");
  const next = byId("intro-next"), locate = byId("tour-locate");
  const back = byId("tour-back");
  const controls = tour.querySelector(".tour-controls");
  const dots = [...controls.querySelectorAll(".tour-dots i")];
  const nextLabel = controls.querySelector(".tour-next-label");
  const chevron = '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="m7 4 6 6-6 6" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  nextLabel.insertAdjacentHTML("beforeend", chevron);
  back.innerHTML = chevron;
  const steps = [...tour.querySelectorAll(".tour-step")];
  const progress = byId("tour-progress");
  renderPlanComparison(tour.querySelector(".offer-benefits tbody"));
  const example = [-13.829, -171.752];
  let locationShown = false;
  let step = 0;

  const rows = [...tour.querySelectorAll(".tour-rows li")];
  rows.slice(0, -1).forEach(row => {
    const divider = document.createElement("span");
    divider.className = "tour-divider";
    divider.setAttribute("aria-hidden", "true");
    row.append(divider);
  });
  let revealRun = 0;
  function stopReveal() {
    ++revealRun;
    rows.forEach(row => {
      row.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
      row.dataset.reveal = "ready";
    });
  }
  async function revealRows() {
    stopReveal();
    const run = revealRun;
    rows.forEach(row => row.dataset.reveal = "pending");
    for (const [index, row] of rows.entries()) {
      row.dataset.reveal = "icon";
      await assemble(index);
      if (run !== revealRun) return;
      row.dataset.reveal = "heading";
      await motion(row.querySelector("h3"), gentleRise, 720);
      if (run !== revealRun) return;
      row.dataset.reveal = "description";
      await motion(row.querySelector("p"), gentleRise, 900);
      if (run !== revealRun) return;
      const divider = row.querySelector(".tour-divider");
      if (divider) {
        row.dataset.reveal = "divider";
        await motion(divider, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], 680);
        if (run !== revealRun) return;
      }
      row.dataset.reveal = "ready";
    }
  }
  const navButtons = icons.map(item => item.closest("button"));
  for (const label of tour.querySelectorAll("[data-glyph]")) {
    label.insertAdjacentHTML("afterbegin", icon(label.dataset.glyph, 15));
  }
  locate.insertAdjacentHTML("afterbegin", icon("locate", 17));

  const camera = tour.querySelector(".tour-map-camera");
  const mapTips = setupMapTips(byId("tour-location"));
  function markLocation(lat, lon, label) {
    const [[south, west], [north, east]] = bounds;
    const mercator = angle => Math.asinh(Math.tan(angle * Math.PI / 180));
    const dot = byId("tour-dot");
    const x = (lon - west) / (east - west);
    const y = (mercator(north) - mercator(lat)) / (mercator(north) - mercator(south));
    dot.style.left = x * 100 + "%";
    dot.style.top = y * 100 + "%";
    dot.classList.toggle("near-edge", x > .78);
    dot.classList.toggle("near-top", y < .16);
    // At 2×, one frame of travel keeps the image covering the viewport at every edge.
    const offset = fraction => Math.max(-100, Math.min(0, 50 - 200 * fraction)) + "%";
    camera.style.setProperty("--camera-x", offset(x));
    camera.style.setProperty("--camera-y", offset(y));
    byId("tour-pin-label").textContent = label;
  }

  let reminderAnimation;
  function remind() {
    reminderAnimation?.cancel();
    locate.classList.add("needs-location");
    byId("tour-position").textContent = "Choose Use my location to continue.";
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    reminderAnimation = locate.animate({ backgroundColor: ["#fff", "#f9dce0", "#fff"] },
      { duration: 950, easing: "ease-in-out" });
  }
  locate.onclick = () => {
    mapTips.play(!locationShown);
    locationShown = true;
    reminderAnimation?.cancel();
    locate.classList.remove("needs-location");
    byId("tour-dot").hidden = false;
    camera.classList.add("focused");
    byId("tour-position").textContent = "Demo location shown in Apia, Upolu.";
  };

  function showStep(index) {
    if (index === 1 && locationShown) mapTips.play();
    else mapTips.stop();
    step = index;
    controls.dataset.expanded = String(index > 0);
    back.inert = index === 0;
    dots.forEach((dot, i) => dot.dataset.current = String(i === index - 1));
    steps.forEach((panel, i) => panel.hidden = i !== index);
    progress.value = index + 1;
    byId("tour-count").textContent = `Step ${index + 1} of ${steps.length}`;
    const last = index === steps.length - 1;
    nextLabel.firstElementChild.textContent = last ? "Finished" : "Next";
    next.setAttribute("aria-label", index === 0 ? "Get Started" : last ? "Finished" : "Next");
    steps[index].parentElement.scrollTop = 0;
    (steps[index].querySelector("h2") || steps[index]).focus({ preventScroll: true });
  }

  async function dock() {
    const starts = icons.map(item => item.getBoundingClientRect());
    icons.forEach((item, i) => navButtons[i].prepend(item));
    app.dataset.intro = "docking";
    await Promise.all(icons.map((svg, i) => {
      const from = starts[i], to = svg.getBoundingClientRect();
      const dx = from.left + from.width / 2 - to.left - to.width / 2;
      const dy = from.top + from.height / 2 - to.top - to.height / 2;
      return motion(svg, [
        { transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width})` },
        { transform: "none" },
      ], 620, i * 35);
    }));
  }

  async function slideTo(index) {
    const outgoing = steps[step];
    const direction = index > step ? 1 : -1;
    const incoming = steps[index];
    showStep(index);
    if (index === 0) revealRows();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Both pages keep their own layout and scroll position as they cross the viewport.
    outgoing.inert = true;
    outgoing.hidden = false;
    const timing = { duration: 500, easing: "cubic-bezier(.45, 0, .18, 1)", fill: "both" };
    const translate = n => ({ transform: `translateX(${n * 100}%)` });
    const animations = [
      outgoing.parentElement.animate([translate(0), translate(-direction)], timing),
      incoming.parentElement.animate([translate(direction), translate(0)], timing),
    ];
    try {
      await Promise.all(animations.map(animation => animation.finished));
    } finally {
      outgoing.hidden = true;
      outgoing.inert = false;
      animations.forEach(animation => animation.cancel());
    }
  }

  async function finish() {
    tour.hidden = true;
    app.dataset.intro = "map";
    openMap();
    await motion(byId("atlas"), [{opacity:0},{opacity:1}], 460);
    app.dataset.intro = "card";
    await motion(byId("card"), [{transform:"translateY(calc(100% + 16px))"},{transform:"none"}], 620);
    delete app.dataset.intro;
    explore.inert = nav.inert = false;
    byId("replay-welcome").disabled = false;
    nav.querySelector("[aria-current]").focus({preventScroll:true});
  }

  async function advance() {
    if (step === 1 && !locationShown) {
      locate.focus();
      remind();
      return;
    }
    back.disabled = next.disabled = true;
    if (step === steps.length - 1) {
      await finish();
    } else {
      if (step === 0) stopReveal();
      const docking = step === 0 ? dock() : null;
      await Promise.all([docking, slideTo(step + 1)]);
      app.dataset.intro = "tour";
    }
    back.disabled = next.disabled = false;
  }

  next.onclick = advance;
  back.onclick = async () => {
    back.disabled = next.disabled = true;
    if (step === 1) {
      app.dataset.intro = "assembling";
      rows.forEach((row, i) => row.querySelector(".tour-art").append(icons[i]));
    }
    await slideTo(step - 1);
    back.disabled = next.disabled = false;
  };
  app.addEventListener("welcome-finished", async () => {
    next.disabled = true;
    locationShown = false;
    reminderAnimation?.cancel();
    locate.classList.remove("needs-location");
    camera.classList.remove("focused");
    byId("tour-dot").hidden = true;
    markLocation(...example, "Apia");
    byId("tour-position").textContent = "";
    app.dataset.intro = "assembling";
    nav.inert = explore.inert = true;
    byId("replay-welcome").disabled = true;
    await revealTitle();
    rows.forEach((row, i) => {
      row.dataset.reveal = "pending";
      row.querySelector(".tour-art").append(icons[i]);
    });
    tour.hidden = false;
    showStep(0);
    revealRows();
    next.disabled = false;
  });
}
