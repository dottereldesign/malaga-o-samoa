import { createElement, Play, Pause, SkipForward } from "lucide";
import { icon } from "./icons.js";
import "./sou-radio.css";

export const vocalTracks = [
  ["O Aʻu Na Ou Taʻoto", "Vaniah Toloa", "vaniah-toloa-o-au-na-ou-taoto"],
  ["SOSO MAI", "Mr. Kupa, Vera Wilson & Kid99", "mr-kupa-vera-wilson-kid99-soso"],
].map(([title, artist, slug]) => ({title, artist, url: "https://soundcloud.com/precise-samoa/" + slug}));

let widgetApi;
function loadWidgetApi() {
  if (!widgetApi) widgetApi = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://w.soundcloud.com/player/api.js";
    script.onload = () => resolve(window.SC.Widget);
    script.onerror = () => { widgetApi = undefined; script.remove(); reject(new Error("SoundCloud unavailable")); };
    document.head.append(script);
  });
  return widgetApi;
}

const tracks = [...vocalTracks, {
  title: "Sāmoa Tūlaʻi",
  src: "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a6/Samoa_Tula%CA%BBi.ogg/Samoa_Tula%CA%BBi.ogg.mp3",
}];

export function setupRadio(player, enabled) {
  const audio = new Audio();
  audio.preload = "none";
  const play = player.querySelector(".radio-play");
  const status = player.querySelector(".radio-status");
  const counter = player.querySelector("output");
  let index = 0;
  let look = Number(localStorage.getItem("sou-radio-look"));
  if (!Number.isInteger(look) || look < 1 || look > 10) look = 1;
  enabled.checked = localStorage.getItem("sou-radio-enabled") !== "off";

  function renderLook() {
    player.dataset.look = look;
    counter.textContent = look + " / 10";
  }
  for (const button of player.querySelectorAll("[data-look-step]")) {
    const step = Number(button.dataset.lookStep);
    button.innerHTML = icon(step < 0 ? "prev" : "next", 15);
    button.onclick = () => {
      look = (look - 1 + step + 10) % 10 + 1;
      localStorage.setItem("sou-radio-look", look);
      renderLook();
    };
  }
  const skip = player.querySelector(".radio-skip");
  const source = player.querySelector(".radio-source");
  skip.replaceChildren(createElement(SkipForward, {width: 16, height: 16, "aria-hidden": true}));
  let active = false;
  let unavailable = false;
  let frame;
  let widget;
  let streamReady = false;
  let generation = 0;
  let timeout;
  let loading = false;
  let awaitingGesture = false;
  function clearGestureRetry() {
    awaitingGesture = false;
    document.removeEventListener("click", retryOnGesture, true);
  }
  function retryOnGesture(event) {
    if (!event.isTrusted || play.contains(event.target) || skip.contains(event.target) || event.target === enabled) return;
    if (enabled.checked && awaitingGesture) startFromGesture();
  }
  function startFromGesture() {
    if (awaitingGesture) {
      clearGestureRetry();
      // Create the delegated player after the page has received user activation.
      stop();
    }
    start();
  }
  function sync() {
    const track = tracks[index];
    play.disabled = skip.disabled = !enabled.checked;
    play.setAttribute("aria-label", active ? "Pause music" : "Play music");
    play.replaceChildren(createElement(active ? Pause : Play, {width: 17, height: 17, "aria-hidden": true}));
    status.textContent = !enabled.checked ? "Radio off" : unavailable ? "Playback unavailable" : track.title;
    source.hidden = !track.url || !enabled.checked;
    if (track.url) {
      source.href = track.url;
      source.textContent = track.artist + " · SoundCloud";
    }
  }
  function stop() {
    generation++;
    clearTimeout(timeout);
    active = false;
    loading = false;
    audio.pause();
    if (widget) widget.pause();
    if (frame) frame.remove();
    frame = widget = undefined;
    streamReady = false;
    sync();
  }
  async function start(automatic = false) {
    if (!enabled.checked) return;
    if (widget && streamReady) {
      widget.play();
      return;
    }
    if (loading) return;
    loading = true;
    const token = ++generation;
    const track = tracks[index];
    unavailable = false;
    active = !automatic;
    sync();
    function fail() {
      if (token !== generation) return;
      unavailable = true;
      stop();
    }
    try {
      if (track.src) {
        if (audio.getAttribute("src") !== track.src) audio.src = track.src;
        await audio.play();
        if (token === generation) loading = false;
        return;
      }
      timeout = setTimeout(fail, 20000);
      const Widget = await loadWidgetApi();
      if (token !== generation) return;
      frame = document.createElement("iframe");
      frame.className = "radio-stream";
      frame.tabIndex = -1;
      frame.setAttribute("aria-hidden", "true");
      frame.allow = "autoplay";
      frame.src = "https://w.soundcloud.com/player/?auto_play=false&url=" + encodeURIComponent(track.url);
      document.body.append(frame);
      widget = Widget(frame);
      widget.bind(Widget.Events.READY, () => {
        if (token !== generation) return;
        streamReady = true;
        if (awaitingGesture) clearTimeout(timeout);
        widget.play();
      });
      widget.bind(Widget.Events.PLAY, () => {
        if (token !== generation) return;
        loading = false;
        active = true;
        clearGestureRetry();
        clearTimeout(timeout);
        sync();
      });
      widget.bind(Widget.Events.ERROR, fail);
      widget.bind(Widget.Events.FINISH, () => {
        if (token !== generation || !active) return;
        if (index === 0) {
          widget.seekTo(0);
          widget.play();
        } else {
          playTrack(0);
        }
      });
    } catch { fail(); }
  }
  function playTrack(trackIndex) {
    clearGestureRetry();
    stop();
    index = trackIndex;
    audio.currentTime = 0;
    start();
  }
  play.onclick = () => {
    if (!active) return startFromGesture();
    if (!streamReady) return stop();
    active = false;
    clearTimeout(timeout);
    widget.pause();
    sync();
  };
  skip.onclick = () => playTrack((index + 1) % tracks.length);
  audio.onended = () => { if (enabled.checked && active && tracks[index].src) playTrack(0); };
  enabled.onchange = () => {
    localStorage.setItem("sou-radio-enabled", enabled.checked ? "on" : "off");
    clearGestureRetry();
    stop();
    if (enabled.checked) start();
  };
  renderLook();
  sync();
  if (enabled.checked) {
    awaitingGesture = true;
    document.addEventListener("click", retryOnGesture, true);
    start(true);
  }
}
