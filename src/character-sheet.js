import "./character-sheet.css";
import {collections, cuts, studies} from "./character-studies.js";

const directory = import.meta.env.BASE_URL + "assets/character/";
const symbols = {
  close:"M6 6l12 12M18 6 6 18", back:"m14 5-7 7 7 7", next:"m10 5 7 7-7 7",
  pause:"M8 5v14m8-14v14", play:"m8 5 10 7-10 7Z", download:"M12 3v12m-5-5 5 5 5-5M5 16v4h14v-4",
};
const glyph = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${symbols[name]}"/></svg>`;
const options = labels => labels.map((name,i) => `<option value="${i}">${name}</option>`).join("");
const spriteUrl = study => `${directory}${study.asset}.webp`;

function prepare(sprite, study) {
  sprite.style.backgroundImage = `url("${spriteUrl(study)}")`;
  sprite.style.backgroundSize = `${study.cols * 100}% ${study.rows * 100}%`;
}
function draw(sprite, study, frame) {
  const x = (frame % study.cols) / (study.cols - 1);
  const y = Math.floor(frame / study.cols) / (study.rows - 1);
  sprite.style.backgroundPosition = `${x * 100}% ${y * 100}%`;
}

export function openCharacterSheet(opener) {
  if (document.querySelector("#character-sheet")) return;
  const dialog = document.createElement("dialog");
  dialog.id = "character-sheet";
  dialog.setAttribute("aria-labelledby","cs-title");
  dialog.innerHTML = `
    <header class="cs-header">
      <div class="cs-heading"><img src="${directory}master.svg" width="32" height="36" alt=""><h2 id="cs-title">Character sheet</h2></div>
      <button class="cs-round" data-close-sheet aria-label="Close character sheet" autofocus>${glyph("close")}</button>
    </header>
    <section class="cs-library">
      <div class="cs-tools">
        <label><span class="visually-hidden">Collection</span><select data-collection><option value="">All studies</option>${options(collections.map(([name])=>name))}</select></label>
        <label><span class="visually-hidden">Animation timing</span><select data-cut><option value="">All timings</option>${options(cuts.map(c=>c.name))}</select></label>
        <button class="cs-round" data-library-play></button>
      </div>
      <div class="cs-meta"><output data-count aria-live="polite"></output><a href="${directory}master.svg" download="Malaga-o-Samoa-head.svg">${glyph("download")}Head SVG</a></div>
      <div class="cs-grid"></div>
    </section>
    <section class="cs-detail" hidden>
      <button class="cs-return">${glyph("back")}All studies</button>
      <p class="cs-detail-meta"></p><h3></h3>
      <div class="cs-stage" role="img"><div class="cs-frame cs-ghost"></div><div class="cs-frame cs-current"></div></div>
      <p class="cs-unavailable" role="status" hidden>This study couldn’t load. Reopen it when connected.</p>
      <div class="cs-transport">
        <button class="cs-round" data-step="-1" aria-label="Previous drawing">${glyph("back")}</button>
        <button class="cs-round" data-detail-play></button>
        <button class="cs-round" data-step="1" aria-label="Next drawing">${glyph("next")}</button>
        <output data-frame aria-live="off"></output>
      </div>
      <label class="cs-scrub"><span class="visually-hidden">Drawing</span><input type="range" min="1" step="1" value="1"></label>
      <div class="cs-inspect">
        <label><input type="checkbox" data-overlay> Overlay previous</label>
        <a data-sheet-download download>${glyph("download")}Atlas</a>
        <a data-alternate-download href="${directory}voyage.svg" download="Malaga-o-Samoa-voyage.svg" hidden>${glyph("download")}Alternate SVG</a>
      </div>
      <details class="cs-contact"><summary>Frame sheet</summary><img alt="Registered drawings in source order, read across each row"></details>
    </section>`;
  document.body.append(dialog);
  const $ = selector => dialog.querySelector(selector);
  const library = $(".cs-library"), grid = $(".cs-grid"), detail = $(".cs-detail");
  const range = $(".cs-scrub input"), overlay = $("[data-overlay]");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let playing = !motion.matches, detailPlaying = playing, active = null, tick = 0, handle = 0;
  let elapsed = 0, galleryTime = 0, lastTime = 0, activeButton;
  const visible = new Map();
  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      const entry = studies[Number(target.dataset.study)], sprite = target.firstElementChild;
      if (isIntersecting && target.isConnected && !active) {
        prepare(sprite, entry);
        const frame = entry.frames[Math.floor(elapsed * entry.fps / 1000) % entry.frames.length];
        draw(sprite, entry, frame);
        visible.set(target,{entry, sprite, previous:frame});
      } else {
        visible.delete(target);
        sprite.style.backgroundImage = "";
      }
    }
    schedule();
  }, {root:library});
  function playIcon(button, on, noun) {
    button.innerHTML = glyph(on ? "pause" : "play");
    button.setAttribute("aria-label", (on ? "Pause " : "Play ") + noun);
    button.title = button.getAttribute("aria-label");
  }
  function paintDetail(frame, previousFrame) {
    draw($(".cs-current"),active,frame);
    draw($(".cs-ghost"),active,previousFrame);
    range.value = frame + 1;
    $("[data-frame]").textContent = `Drawing ${frame + 1} / ${range.max}`;
  }
  function expose(tick) {
    const frames = active.frames;
    // Timings can reverse or hold. Compare against the last different pose
    // on the timeline even when crossing the loop seam.
    let previous = (tick + frames.length - 1) % frames.length;
    while (frames[previous] === frames[tick] && previous !== tick) {
      previous = (previous + frames.length - 1) % frames.length;
    }
    paintDetail(frames[tick], frames[previous]);
  }
  function animate(time) {
    handle = 0;
    elapsed += lastTime ? Math.min(time-lastTime, 100) : 0;
    lastTime = time;
    if (active) {
      const next = Math.floor(elapsed * active.fps / 1000) % active.frames.length;
      if (next !== tick) { tick = next; expose(tick); }
    } else {
      for (const tile of visible.values()) {
        const {entry,sprite} = tile;
        const frame = entry.frames[Math.floor(elapsed * entry.fps / 1000) % entry.frames.length];
        if (frame !== tile.previous) { draw(sprite,entry,frame); tile.previous = frame; }
      }
    }
    schedule();
  }
  function schedule() {
    if (handle || !dialog.open || document.hidden) return;
    if (active ? detailPlaying : playing && visible.size) handle = requestAnimationFrame(animate);
  }
  function halt() { cancelAnimationFrame(handle); handle = 0; lastTime = 0; }
  function render() {
    observer.disconnect(); visible.clear();
    const category = $("[data-collection]").value, timing = $("[data-cut]").value;
    const buttons = [];
    studies.forEach((study,index) => {
      if (category !== "" && study.collection !== collections[category][0]) return;
      if (timing !== "" && study.cut !== cuts[timing].name) return;
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.study = index;
      button.innerHTML = `<span class="cs-cell cs-paper-${collections.findIndex(([name]) => name===study.collection)}"></span>
        <span class="cs-caption"><small>${String(index + 1).padStart(3,"0")} <i></i> ${study.fps} fps${study.cols === 6 ? " · 24 drawings" : ""}</small>
        <strong>${study.title}</strong><span>${study.cut}</span></span>`;
      buttons.push(button);
    });
    grid.replaceChildren(...buttons);
    for (const button of buttons) observer.observe(button);
    $("[data-count]").textContent = `${buttons.length} loops`;
    library.scrollTop = 0;
  }
  function openDetail(button) {
    halt(); galleryTime = elapsed; activeButton = button; active = studies[Number(button.dataset.study)];
    library.hidden = true; detail.hidden = false;
    detail.scrollTop = 0; detailPlaying = playing; tick = 0; elapsed = 0;
    overlay.checked = false; $(".cs-stage").classList.remove("overlay");
    $(".cs-detail-meta").textContent = `${active.collection} · ${active.cut} · ${active.fps} fps`;
    $(".cs-detail h3").textContent = active.title;
    $(".cs-stage").setAttribute("aria-label", active.title);
    for (const sprite of detail.querySelectorAll(".cs-frame")) prepare(sprite,active);
    range.max = active.cols * active.rows;
    $(".cs-contact").open = false;
    $(".cs-unavailable").hidden = true;
    const contact = $(".cs-contact img");
    contact.onerror = () => { $(".cs-unavailable").hidden = false; };
    contact.onload = () => { $(".cs-unavailable").hidden = true; };
    contact.src = spriteUrl(active);
    $("[data-sheet-download]").href = spriteUrl(active);
    $("[data-alternate-download]").hidden = active.id !== "wayfinder";
    playIcon($("[data-detail-play]"),detailPlaying,"study");
    expose(0); $(".cs-return").focus(); schedule();
  }
  function back() {
    halt(); active = null; elapsed = galleryTime; detail.hidden = true; library.hidden = false;
    activeButton.focus({preventScroll:true}); schedule();
  }
  function scrub(frame) {
    halt(); detailPlaying = false; playIcon($("[data-detail-play]"),false,"study");
    const total = active.cols * active.rows;
    const drawing = (frame + total) % total;
    tick = Math.max(0, active.frames.indexOf(drawing));
    elapsed = tick * 1000 / active.fps;
    paintDetail(drawing, (drawing + total - 1) % total);
  }
  grid.onclick = event => { const button = event.target.closest("[data-study]"); if (button) openDetail(button); };
  $(".cs-return").onclick = back;
  $("[data-close-sheet]").onclick = () => dialog.close();
  $("[data-collection]").onchange = $("[data-cut]").onchange = render;
  $("[data-library-play]").onclick = () => {
    halt(); playing = !playing; playIcon($("[data-library-play]"),playing,"previews"); schedule();
  };
  $("[data-detail-play]").onclick = () => {
    halt(); detailPlaying = !detailPlaying; playIcon($("[data-detail-play]"),detailPlaying,"study"); schedule();
  };
  range.oninput = () => scrub(Number(range.value)-1);
  for (const button of detail.querySelectorAll("[data-step]")) {
    button.onclick = () => scrub(Number(range.value)-1 + Number(button.dataset.step));
  }
  overlay.onchange = () => $(".cs-stage").classList.toggle("overlay",overlay.checked);
  const visibility = () => { halt(); schedule(); };
  document.addEventListener("visibilitychange",visibility);
  const reduceMotion = event => {
    if (!event.matches) return;
    halt(); playing = false; detailPlaying = false;
    playIcon($("[data-library-play]"),false,"previews");
    playIcon($("[data-detail-play]"),false,"study");
  };
  motion.addEventListener("change",reduceMotion);
  dialog.oncancel = event => { if (active) {event.preventDefault(); back();} };
  dialog.onclose = () => {
    halt(); observer.disconnect(); document.removeEventListener("visibilitychange",visibility);
    motion.removeEventListener("change",reduceMotion);
    dialog.remove(); if (opener.isConnected) opener.focus({preventScroll:true});
  };
  playIcon($("[data-library-play]"),playing,"previews");
  dialog.showModal(); render();
}
