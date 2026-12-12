import "./character-sheet.css";
import {collections, cuts, goldenCollection, goldenTiming, studies} from "./character-studies.js";
import {mountMovie} from "./character-movie.js";
import {glowCollection, mountGlow, releaseGlowLayers} from "./character-glow.js";

const directory = import.meta.env.BASE_URL + "assets/character/";
const symbols = {
  close:"M6 6l12 12M18 6 6 18", back:"m14 5-7 7 7 7", next:"m10 5 7 7-7 7",
  pause:"M8 5v14m8-14v14", play:"m8 5 10 7-10 7Z", download:"M12 3v12m-5-5 5 5 5-5M5 16v4h14v-4",
};
const glyph = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${symbols[name]}"/></svg>`;
const options = labels => labels.map((name,i) => `<option value="${i}">${name}</option>`).join("");
const spriteUrl = study => `${directory}${study.asset}.webp`;
const categories = [...collections.map(([name]) => name), goldenCollection, glowCollection];
const timings = [...cuts.map(cut => cut.name), goldenTiming];
function mountPlayer(parent,study,options={}) {
  if (study.glow) return mountGlow(parent,study,options);
  return mountMovie(parent,directory+(options.preview ? "previews/" : "")+study.movie,study,options);
}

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
        <label><span class="visually-hidden">Collection</span><select data-collection><option value="">All studies</option>${options(categories)}</select></label>
        <label><span class="visually-hidden">Animation timing</span><select data-cut><option value="">All timings</option>${options(timings)}</select></label>
        <button class="cs-round" data-library-play></button>
      </div>
      <div class="cs-meta"><output data-count aria-live="polite"></output><a href="${directory}master.svg" download="Malaga-o-Samoa-head.svg">${glyph("download")}Head SVG</a></div>
      <div class="cs-grid"></div>
    </section>
    <section class="cs-detail" hidden>
      <div class="cs-detail-heading">
        <button class="cs-return">${glyph("back")}All studies</button>
        <div class="cs-compare" hidden>
          <button class="cs-round" data-glow="-1" aria-label="Previous glow">${glyph("back")}</button>
          <button class="cs-round" data-glow="1" aria-label="Next glow">${glyph("next")}</button>
        </div>
      </div>
      <p class="cs-detail-meta"></p><h3 aria-live="polite"></h3>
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
        <a data-sheet-download download>${glyph("download")}<span>Atlas</span></a>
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
  const previews = new Map();
  let player, ghost;
  function clearPreviews() {
    observer.disconnect();
    visible.clear();
    for (const preview of previews.values()) preview.dispose();
    previews.clear();
  }
  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      const entry = studies[Number(target.dataset.study)], sprite = target.firstElementChild;
      const showing = isIntersecting && target.isConnected && !active;
      if (entry.frameCount) {
        if (showing && !previews.has(target)) {
          sprite.classList.remove("cs-missing");
          const preview = mountPlayer(sprite,entry,{
            preview:true,
            initialFrame: Math.floor(entry.frameCount*.43),
            onError: () => sprite.classList.add("cs-missing"),
          });
          preview.play(playing && !document.hidden);
          previews.set(target,preview);
        } else if (!showing) {
          previews.get(target)?.dispose();
          previews.delete(target);
        }
      } else if (showing) {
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
    if (handle || !dialog.open || document.hidden || active?.frameCount) return;
    if (active ? detailPlaying : playing && visible.size) handle = requestAnimationFrame(animate);
  }
  function halt() { cancelAnimationFrame(handle); handle = 0; lastTime = 0; }
  const category = $("[data-collection]"), timing = $("[data-cut]");
  function render(event) {
    clearPreviews();
    // The 60 fps studies have their own timing. A new selection takes priority
    // when the other filter was set to a different kind of animation.
    if (category.value && timing.value &&
        !studies.some(s => s.collection === categories[category.value] && s.cut === timings[timing.value])) {
      const other = event.target === category ? timing : category;
      other.value = "";
    }
    const buttons = [], films = [], glows = [];
    studies.forEach((study,index) => {
      if (category.value && study.collection !== categories[category.value]) return;
      if (timing.value && study.cut !== timings[timing.value]) return;
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.study = index;
      button.innerHTML = `<span class="cs-cell cs-paper-${categories.indexOf(study.collection)}"></span>
        <span class="cs-caption"><small>${String(index + 1).padStart(3,"0")} <i></i> ${study.fps} fps${study.cols === 6 ? " · 24 drawings" : ""}</small>
        <strong>${study.title}</strong><span>${study.glow || (study.movie ? study.collection : study.cut)}</span></span>`;
      if (study.glow) {
        button.firstElementChild.style.backgroundColor = study.ground;
        glows.push(button);
      } else if (study.movie) films.push(button);
      else buttons.push(button);
    });
    grid.replaceChildren(...glows,...films,...buttons);
    for (const button of grid.children) observer.observe(button);
    $("[data-count]").textContent = `${grid.childElementCount} loops`;
    library.scrollTop = 0;
  }
  function filmFrame(index) {
    range.value = index + 1;
    $("[data-frame]").textContent = `Frame ${index + 1} / ${range.max}`;
  }
  function openPlayer() {
    range.max = active.frameCount;
    for (const sprite of detail.querySelectorAll(".cs-frame")) sprite.style.backgroundImage = "";
    player = mountPlayer($(".cs-current"),active,{
      onFrame:filmFrame,
      onError:() => { $(".cs-unavailable").hidden = false; },
    });
    filmFrame(0);
    player.play(detailPlaying);
    const link = $("[data-sheet-download]");
    if (active.glow) {
      link.download = "glow-" + (Number(activeButton.dataset.study)+1) + ".png";
      link.href = "#";
      link.onclick = () => { link.href = $(".cs-current canvas").toDataURL(); };
    } else link.href = directory + active.movie;
  }
  function showPrevious() {
    const total = active.frameCount;
    const previous = (Number(range.value)-2+total) % total;
    ghost ??= mountPlayer($(".cs-ghost"),active);
    ghost.seek(previous);
  }
  function closePlayer() {
    player?.dispose();
    ghost?.dispose();
    player = ghost = null;
  }
  function openDetail(button) {
    halt();
    if (!active) {
      galleryTime = elapsed;
      detailPlaying = playing;
    }
    activeButton = button; active = studies[Number(button.dataset.study)];
    for (const preview of previews.values()) preview.play(false);
    library.hidden = true; detail.hidden = false;
    detail.scrollTop = 0; tick = 0; elapsed = 0;
    overlay.checked = false; $(".cs-stage").classList.remove("overlay");
    $(".cs-compare").hidden = !active.glow;
    $(".cs-detail-meta").textContent = active.glow
      ? `${Number(button.dataset.study)+1} · ${active.glow} · ${active.fps} fps`
      : active.movie ? `${active.collection} · ${active.fps} fps · ${active.frameCount} frames`
      : `${active.collection} · ${active.cut} · ${active.fps} fps`;
    $(".cs-detail h3").textContent = active.title;
    $(".cs-stage").setAttribute("aria-label", active.title);
    $(".cs-contact").open = false;
    $(".cs-contact").hidden = !!active.frameCount;
    $(".cs-unavailable").hidden = true;
    $("[data-sheet-download]").onclick = null;
    $("[data-sheet-download]").download = "";
    $("[data-sheet-download] span").textContent = active.glow ? "PNG" : active.movie ? "MP4" : "Atlas";
    $("[data-alternate-download]").hidden = active.id !== "wayfinder";
    playIcon($("[data-detail-play]"),detailPlaying,"study");
    $(".cs-return").focus();
    if (active.frameCount) return openPlayer();
    for (const sprite of detail.querySelectorAll(".cs-frame")) prepare(sprite,active);
    range.max = active.cols * active.rows;
    const contact = $(".cs-contact img");
    contact.onerror = () => { $(".cs-unavailable").hidden = false; };
    contact.onload = () => { $(".cs-unavailable").hidden = true; };
    contact.src = spriteUrl(active);
    $("[data-sheet-download]").href = spriteUrl(active);
    expose(0); schedule();
  }
  function back() {
    closePlayer();
    halt(); active = null; elapsed = galleryTime; detail.hidden = true; library.hidden = false;
    activeButton.focus({preventScroll:true});
    activeButton.scrollIntoView({block:"nearest"});
    syncPlayback();
  }
  for (const arrow of detail.querySelectorAll("[data-glow]")) {
    arrow.onclick = () => {
      const options = Array.from(grid.children).filter(b => studies[b.dataset.study].glow);
      const index = (options.indexOf(activeButton)+Number(arrow.dataset.glow)+options.length)%options.length;
      closePlayer();
      openDetail(options[index]);
      arrow.focus({preventScroll:true});
    };
  }
  function scrub(frame) {
    halt(); detailPlaying = false; playIcon($("[data-detail-play]"),false,"study");
    if (player) {
      player.play(false);
      player.seek((frame + active.frameCount) % active.frameCount);
      if (overlay.checked) showPrevious();
      return;
    }
    const total = active.cols * active.rows;
    const drawing = (frame + total) % total;
    tick = Math.max(0, active.frames.indexOf(drawing));
    elapsed = tick * 1000 / active.fps;
    paintDetail(drawing, (drawing + total - 1) % total);
  }
  grid.onclick = event => { const button = event.target.closest("[data-study]"); if (button) openDetail(button); };
  $(".cs-return").onclick = back;
  $("[data-close-sheet]").onclick = () => dialog.close();
  category.onchange = timing.onchange = render;
  $("[data-library-play]").onclick = () => {
    playing = !playing; playIcon($("[data-library-play]"),playing,"previews"); syncPlayback();
  };
  $("[data-detail-play]").onclick = () => {
    detailPlaying = !detailPlaying;
    if (player && detailPlaying) {
      overlay.checked = false;
      $(".cs-stage").classList.remove("overlay");
    }
    playIcon($("[data-detail-play]"),detailPlaying,"study"); syncPlayback();
  };
  range.oninput = () => scrub(Number(range.value)-1);
  for (const button of detail.querySelectorAll("[data-step]")) {
    button.onclick = () => scrub(Number(range.value)-1 + Number(button.dataset.step));
  }
  overlay.onchange = () => {
    $(".cs-stage").classList.toggle("overlay",overlay.checked);
    if (player && overlay.checked) scrub(Number(range.value)-1);
  };
  function syncPlayback() {
    halt();
    for (const preview of previews.values()) preview.play(!active && playing && !document.hidden);
    player?.play(detailPlaying && !document.hidden);
    schedule();
  }
  document.addEventListener("visibilitychange",syncPlayback);
  const reduceMotion = event => {
    if (!event.matches) return;
    playing = false; detailPlaying = false; syncPlayback();
    playIcon($("[data-library-play]"),false,"previews");
    playIcon($("[data-detail-play]"),false,"study");
  };
  motion.addEventListener("change",reduceMotion);
  dialog.oncancel = event => { if (active) {event.preventDefault(); back();} };
  dialog.onclose = () => {
    halt(); clearPreviews(); closePlayer(); releaseGlowLayers();
    document.removeEventListener("visibilitychange",syncPlayback);
    motion.removeEventListener("change",reduceMotion);
    dialog.remove(); if (opener.isConnected) opener.focus({preventScroll:true});
  };
  playIcon($("[data-library-play]"),playing,"previews");
  dialog.showModal(); render();
}
