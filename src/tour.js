import bounds from "./bounds.json";
import { icon } from "./icons.js";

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
  back.insertAdjacentHTML("afterbegin", icon("prev", 18));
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

  const reminderStyles = {
    "Soft pulse": { transform: ["scale(1)", "scale(1.045)", "scale(1)"] },
    "Side nudge": { transform: ["none", "translateX(-4px)", "translateX(3px)", "none"] },
    "Gentle lift": { transform: ["none", "translateY(-5px)", "none"] },
    "Ripple": { boxShadow: ["0 0 0 0 #ce112652", "0 0 0 9px #ce112600"] },
    "Warm glow": { boxShadow: ["0 0 0 transparent", "0 0 14px #ce11265c", "0 0 0 transparent"] },
    "Colour wash": { backgroundColor: ["#fff", "#f9dce0", "#fff"] },
    "Soft tilt": { transform: ["none", "rotate(-2deg)", "rotate(1deg)", "none"] },
    "Outline echo": { outline: ["2px solid #ce112680", "2px solid #ce112600"], outlineOffset: ["1px", "7px"] },
    "Press and release": { transform: ["none", "scale(.965)", "none"] },
    "Compass turn": { transform: ["rotate(0deg)", "rotate(32deg)", "rotate(-8deg)", "rotate(0deg)"] },
  };
  const reminderPicker = byId("location-reminder");
  for (const name of Object.keys(reminderStyles)) reminderPicker.add(new Option(name, name));
  try {
    const saved = localStorage.getItem("malaga-location-reminder");
    if (Object.hasOwn(reminderStyles, saved)) reminderPicker.value = saved;
  } catch {}
  let reminderAnimation;
  function remind() {
    reminderAnimation?.cancel();
    locate.classList.add("needs-location");
    byId("tour-position").textContent = "Choose Use my location to continue.";
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const target = reminderPicker.value === "Compass turn" ? locate.querySelector("svg") : locate;
    reminderAnimation = target.animate(reminderStyles[reminderPicker.value],
      { duration: 950, easing: "ease-in-out" });
  }
  reminderPicker.onchange = () => {
    try { localStorage.setItem("malaga-location-reminder", reminderPicker.value); } catch {}
    remind();
  };
  locate.onclick = () => {
    locationShown = true;
    reminderAnimation?.cancel();
    locate.classList.remove("needs-location");
    byId("tour-dot").hidden = false;
    camera.classList.add("focused");
    byId("tour-position").textContent = "Demo location shown in Apia, Upolu.";
    byId("reminder-choice").style.visibility = "hidden";
  };

  function showStep(index) {
    step = index;
    back.hidden = index === 0;
    steps.forEach((panel, i) => panel.hidden = i !== index);
    progress.value = index + 1;
    byId("tour-count").textContent = `Step ${index + 1} of ${steps.length}`;
    const last = index === steps.length - 1;
    next.innerHTML = (last ? "Finished" : "Next") + icon("next", 18);
    const body = tour.querySelector(".tour-body");
    body.scrollTop = 0;
    (steps[index].querySelector("h2") || steps[index]).focus({ preventScroll: true });
  }

  async function dock() {
    const starts = icons.map(item => item.getBoundingClientRect());
    icons.forEach((item, i) => navButtons[i].prepend(item));
    steps[0].style.visibility = "hidden";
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
    steps[0].style.visibility = "";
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
    if (step === 0) {
      stopReveal();
      await dock();
    }
    if (step === steps.length - 1) {
      await finish();
    } else {
      app.dataset.intro = "tour";
      showStep(step + 1);
    }
    back.disabled = next.disabled = false;
  }

  next.onclick = advance;
  back.onclick = () => {
    if (step === 1) {
      app.dataset.intro = "assembling";
      rows.forEach((row, i) => row.querySelector(".tour-art").append(icons[i]));
    }
    showStep(step - 1);
    if (step === 0) revealRows();
  };
  app.addEventListener("welcome-finished", async () => {
    next.disabled = true;
    locationShown = false;
    reminderAnimation?.cancel();
    locate.classList.remove("needs-location");
    camera.classList.remove("focused");
    byId("tour-dot").hidden = true;
    byId("reminder-choice").style.visibility = "";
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
