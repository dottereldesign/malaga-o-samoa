import { createElement, Play, Pause, SkipForward } from "lucide";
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
  let index = 0;
  enabled.checked = localStorage.getItem("sou-radio-enabled") !== "off";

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
  const unlock = document.querySelector("#radio-unlock");
  const retry = unlock.querySelector("[data-radio-retry]");
  let releaseIntro;
  const firstPlayback = new Promise(resolve => { releaseIntro = resolve; });
  const promptTimer = setTimeout(() => { if (releaseIntro) unlock.inert = false; }, 1500);
  function allowIntro() {
    if (!releaseIntro) return;
    clearTimeout(promptTimer);
    unlock.inert = true;
    releaseIntro();
    releaseIntro = null;
  }
  unlock.querySelector("[data-radio-silent]").onclick = () => {
    enabled.checked = false;
    stop();
    allowIntro();
  };
  retry.onclick = () => start();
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
    retry.hidden = true;
    active = !automatic;
    sync();
    function fail() {
      if (token !== generation) return;
      unavailable = true;
      retry.hidden = false;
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
      frame.title = track.title + " · SoundCloud";
      if (!releaseIntro) {
        frame.tabIndex = -1;
        frame.setAttribute("aria-hidden", "true");
      }
      frame.allow = "autoplay";
      frame.src = "https://w.soundcloud.com/player/?auto_play=false&url=" + encodeURIComponent(track.url);
      (releaseIntro ? unlock.querySelector(".radio-native") : document.body).append(frame);
      widget = Widget(frame);
      widget.bind(Widget.Events.READY, () => {
        if (token !== generation) return;
        streamReady = true;
        if (releaseIntro) clearTimeout(timeout);
        widget.play();
      });
      widget.bind(Widget.Events.PLAY, () => {
        if (token !== generation) return;
        loading = false;
        active = true;

        clearTimeout(timeout);
        sync();
      });
      if (releaseIntro) {
        widget.bind(Widget.Events.PLAY_PROGRESS, progress => {
          if (token !== generation || !(progress.currentPosition > 0)) return;
          allowIntro();
          widget.unbind(Widget.Events.PLAY_PROGRESS);
        });
      }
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
    stop();
    index = trackIndex;
    audio.currentTime = 0;
    start();
  }
  play.onclick = () => {
    if (!active) return start();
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
    stop();
    if (enabled.checked) start();
  };
  sync();
  if (enabled.checked) start(true);
  else allowIntro();
  return firstPlayback;
}
