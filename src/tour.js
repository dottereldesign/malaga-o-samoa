import bounds from "./bounds.json";
import { icon } from "./icons.js";

const greens = [
  ["Jade", "#007356"], ["Pine", "#184539"], ["Emerald", "#00834d"],
  ["Fern", "#427536"], ["Moss", "#5e6b30"], ["Eucalyptus", "#588c78", "dark"],
  ["Sage", "#a7be99", "dark"], ["Palm", "#78ac52", "dark"], ["Mint", "#97dfbb", "dark"], ["Lime", "#bcdb60", "dark"],
];

function setupTourColours(tour, picker) {
  const key = "malaga-tour-green";
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  const options = picker.querySelector("fieldset");
  function apply([name, colour, ink]) {
    tour.style.setProperty("--tour-green", colour);
    tour.style.setProperty("--tour-button-ink", ink === "dark" ? "#07120a" : "#fff");
    picker.querySelector("summary").setAttribute("aria-label", `Tour colour, ${name}`);
  }
  const initial = greens.find(([name]) => name === saved) || greens[0];
  for (const green of greens) {
    const [name, colour] = green;
    const label = document.createElement("label");
    label.style.setProperty("--swatch", colour);
    label.innerHTML = `<input type="radio" name="tour-green" value="${name}"><span>${name}</span>`;
    const input = label.querySelector("input");
    input.checked = name === initial[0];
    input.onchange = () => {
      apply(green);
      try { localStorage.setItem(key, name); } catch {}
    };
    options.append(label);
  }
  apply(initial);
  picker.onkeydown = event => {
    if (event.key === "Escape" && picker.open) {
      picker.open = false;
      picker.querySelector("summary").focus();
    }
  };
  document.addEventListener("pointerdown", event => {
    if (picker.open && !picker.contains(event.target)) picker.open = false;
  });
}

function renderPlanComparison(body) {
  const freeFeatures = ["Offline island maps", "Place stories", "Visitor info", "Saved stops",
    "Handbook", "Samoan phrases", "Travel &amp; accommodation directory"];
  const memberExtras = ["Flight status", "Ferry schedules", "Island weather forecasts", "Local tide times"];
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
  const next = byId("intro-next"), skip = byId("tour-skip"), locate = byId("tour-locate");
  const back = byId("tour-back");
  back.insertAdjacentHTML("afterbegin", icon("prev", 18));
  const steps = [...tour.querySelectorAll(".tour-step")];
  const progress = byId("tour-progress");
  const picker = byId("tour-colours");
  setupTourColours(tour, picker);
  renderPlanComparison(tour.querySelector(".offer-benefits tbody"));
  const example = [-13.829, -171.752];
  let sharedPoint;
  let previousLocationStatus;
  let step = 0, locationRequest = 0, previewed = false;

  const rows = [...tour.querySelectorAll(".tour-rows li")];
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
    // At 2�, one frame of travel keeps the image covering the viewport at every edge.
    const offset = fraction => Math.max(-100, Math.min(0, 50 - 200 * fraction)) + "%";
    camera.style.setProperty("--camera-x", offset(x));
    camera.style.setProperty("--camera-y", offset(y));
    byId("tour-pin-label").textContent = label;
  }

  function findLocation() {
    const request = ++locationRequest;
    const status = byId("tour-position");
    if (!navigator.geolocation) {
      status.textContent = "Location is unavailable. The map shows Apia as an example.";
      return;
    }
    locate.disabled = true;
    previousLocationStatus = status.textContent;
    status.textContent = "Finding your location…";
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (request !== locationRequest) return;
      camera.style.setProperty("--camera-delay", "0ms");
      const { latitude, longitude } = coords;
      const [[south, west], [north, east]] = bounds;
      if (latitude < south || latitude > north || longitude < west || longitude > east) {
        sharedPoint = undefined;
        markLocation(...example, "Apia");
        status.textContent = "You’re outside this map of Samoa. The marker shows Apia as an example.";
      } else {
        sharedPoint = [latitude, longitude];
        markLocation(latitude, longitude, "You are here");
        status.textContent = "The blue dot marks your approximate location.";
      }
      locate.disabled = false;
    }, () => {
      if (request !== locationRequest) return;
      sharedPoint = undefined;
      status.textContent = "Your location is unavailable. The marker shows Apia as an example.";
      markLocation(...example, "Apia");
      locate.disabled = false;
    }, { timeout: 10000, maximumAge: 60000 });
  }
  locate.onclick = findLocation;

  function showStep(index) {
    if (locate.disabled) {
      ++locationRequest;
      byId("tour-position").textContent = previousLocationStatus;
      locate.disabled = false;
    }
    picker.open = false;
    step = index;
    back.hidden = index === 0;
    steps.forEach((panel, i) => panel.hidden = i !== index);
    camera.classList.remove("focused");
    const visit = ++locationRequest;
    if (index === 1) {
      camera.style.setProperty("--camera-delay", "300ms");
      camera.getBoundingClientRect(); // Commit the overview before starting the flight.
      camera.classList.add("focused");
      // A returning visitor who already granted access can fly straight to their location.
      if (!sharedPoint && navigator.permissions) {
        navigator.permissions.query({ name: "geolocation" }).then(permission => {
          if (permission.state === "granted" && visit === locationRequest) findLocation();
        }).catch(() => {});
      }
    }
    progress.value = index + 1;
    byId("tour-count").textContent = `Step ${index + 1} of ${steps.length}`;
    const last = index === steps.length - 1;
    next.innerHTML = (last ? "Preview plan" : "Next") + icon("next", 18);
    skip.textContent = last ? "Skip for now" : "Skip tour";
    const body = tour.querySelector(".tour-body");
    body.scrollTop = 0;
    steps[index].querySelector("h2").focus({ preventScroll: true });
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
    ++locationRequest;
    tour.hidden = true;
    app.dataset.intro = "map";
    openMap(sharedPoint);
    await motion(byId("atlas"), [{opacity:0},{opacity:1}], 460);
    app.dataset.intro = "card";
    await motion(byId("card"), [{transform:"translateY(calc(100% + 16px))"},{transform:"none"}], 620);
    delete app.dataset.intro;
    explore.inert = nav.inert = false;
    byId("replay-welcome").disabled = false;
    nav.querySelector("[aria-current]").focus({preventScroll:true});
  }

  async function advance(skipping) {
    back.disabled = next.disabled = skip.disabled = true;
    if (step === 0) await dock();
    if (skipping || previewed) {
      await finish();
    } else if (step < steps.length - 1) {
      app.dataset.intro = "tour";
      showStep(step + 1);
    } else {
      previewed = true;
      byId("offer-note").textContent = "This is a preview of the monthly plan. No payment has been taken.";
      next.innerHTML = "Enter guide" + icon("next", 18);
      skip.hidden = true;
    }
    back.disabled = next.disabled = skip.disabled = false;
    if (previewed && !tour.hidden) next.focus();
  }

  next.onclick = () => advance(false);
  skip.onclick = () => advance(true);
  back.onclick = () => {
    if (previewed) {
      previewed = false;
      skip.hidden = false;
      byId("offer-note").textContent = offerDescription;
      showStep(step);
      return;
    }
    if (step === 1) {
      app.dataset.intro = "assembling";
      rows.forEach((row, i) => row.querySelector(".tour-art").append(icons[i]));
    }
    showStep(step - 1);
  };
  const offerDescription = byId("offer-note").textContent;
  app.addEventListener("welcome-finished", async () => {
    next.disabled = skip.disabled = true;
    sharedPoint = undefined;
    previewed = false;
    skip.hidden = false;
    locate.disabled = false;
    markLocation(...example, "Apia");
    byId("tour-position").textContent = "Example location · Apia, Upolu";
    byId("offer-note").textContent = offerDescription;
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
    for (const [i, row] of rows.entries()) {
      row.dataset.reveal = "icon";
      await assemble(i);
      row.dataset.reveal = "ready";
    }
    next.disabled = skip.disabled = false;
  });
}
