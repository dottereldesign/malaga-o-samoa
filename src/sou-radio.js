import {record, span} from "./diagnostics.js";
import { readPreference, writePreference } from "./preferences.js";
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
    const unavailable = () => {
      clearTimeout(timer);
      script.onload = script.onerror = null;
      widgetApi = undefined;
      script.remove();
      reject(new Error("SoundCloud unavailable"));
    };
    const timer = setTimeout(unavailable, 20000);
    script.onload = () => {
      if (typeof window.SC?.Widget !== "function") return unavailable();
      clearTimeout(timer);
      resolve(window.SC.Widget);
    };
    script.onerror = unavailable;
    document.head.append(script);
  });
  return widgetApi;
}

const tracks = [...vocalTracks, {
  title: "Sāmoa Tūlaʻi",
  src: "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a6/Samoa_Tula%CA%BBi.ogg/Samoa_Tula%CA%BBi.ogg.mp3",
}];

export function setupRadio(player, enabled, preparePulse) {
  const audio = new Audio();
  audio.preload = "none";
  const play = player.querySelector(".radio-play");
  const status = player.querySelector(".radio-status");
  let index = 0;
  enabled.checked = readPreference("sou-radio-enabled") !== "off";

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
  const logo = document.querySelector(".logo-start");
  const pulse = enabled.checked && preparePulse(logo);
  let pulseDone = Promise.resolve();
  function allowIntro(mode) {
    if (!releaseIntro) return;
    record("radio","ready",enabled.checked ? "ok" : "cancelled");
    logo.disabled = true;
    unlock.inert = true;
    releaseIntro(mode);
    releaseIntro = null;
  }
  unlock.querySelector("[data-radio-silent]").onclick = () => {
    enabled.checked = false;
    stop();
    unlock.inert = true;
    pulseDone.then(() => allowIntro("silent"));
  };
  retry.onclick = () => start();
  logo.classList.toggle("awaiting-tap", enabled.checked);
  const hintTimer = enabled.checked && setTimeout(() => logo.classList.add("show-hint"), 1000);
  logo.onclick = () => {
    record("welcome","logo-tap");
    clearTimeout(hintTimer);
    logo.disabled = true;
    logo.classList.remove("awaiting-tap", "show-hint");
    pulseDone = pulse();
    // Load the player in the tap gesture while the light plays.
    start();
  };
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
  async function start() {
    if (!enabled.checked) return;
    if (widget && streamReady) {
      widget.play();
      return;
    }
    if (loading) return;
    loading = true;
    const playback = span("radio","play");
    const token = ++generation;
    const track = tracks[index];
    unavailable = false;
    retry.hidden = true;
    unlock.inert = true;
    active = true;
    sync();
    function fail(result, fault) {
      if (token !== generation) return;
      playback(result, {fault});
      unavailable = true;
      retry.hidden = false;
      if (releaseIntro) unlock.inert = false;
      stop();
    }
    try {
      if (track.src) {
        if (audio.getAttribute("src") !== track.src) audio.src = track.src;
        await audio.play();
        if (token === generation) { loading = false; playback(); }
        return;
      }
      timeout = setTimeout(() => fail("timeout", streamReady ? "audio-start" : "audio-provider"), 20000);
      frame = document.createElement("iframe");
      frame.className = "radio-stream";
      frame.title = track.title + " · SoundCloud";
      frame.tabIndex = -1;
      frame.setAttribute("aria-hidden", "true");
      frame.allow = "autoplay";
      frame.src = "https://w.soundcloud.com/player/?auto_play=false&show_teaser=false&url=" + encodeURIComponent(track.url);
      document.body.append(frame);
      const Widget = await loadWidgetApi();
      if (token !== generation) return;
      widget = Widget(frame);
      let normalVolume;
      widget.bind(Widget.Events.READY, () => {
        if (token !== generation) return;
        record("radio","audio-ready");
        if (releaseIntro) {
          widget.getVolume(async volume => {
            await pulseDone;
            if (token !== generation) return;
            normalVolume = volume;
            widget.setVolume(0);
            streamReady = true;
            widget.play();
          });
        } else {
          streamReady = true;
          widget.play();
        }
      });
      widget.bind(Widget.Events.PLAY, () => {
        if (token !== generation) return;
        loading = false;
        active = true;

        if (!releaseIntro) { clearTimeout(timeout); playback(); }
        sync();
      });
      if (releaseIntro) {
        widget.bind(Widget.Events.PLAY_PROGRESS, progress => {
          if (token !== generation || normalVolume === undefined || !(progress.currentPosition > 0)) return;
          // The first advancing sample starts the fade and the bars together.
          if (releaseIntro) {
            clearTimeout(timeout);
            record("radio","audio-progress");
            playback();
            allowIntro("music");
          }
          const fraction = Math.min(1, progress.currentPosition / 2400);
          const gain = fraction * fraction * (3 - 2 * fraction);
          widget.setVolume(normalVolume * gain);
          if (fraction === 1 && !releaseIntro) widget.unbind(Widget.Events.PLAY_PROGRESS);
        });
      }
      widget.bind(Widget.Events.ERROR, () => fail("failed", "audio-provider"));
      widget.bind(Widget.Events.FINISH, () => {
        if (token !== generation || !active) return;
        if (index === 0) {
          widget.seekTo(0);
          widget.play();
        } else {
          playTrack(0);
        }
      });
    } catch (error) {
      if (error?.name === "NotAllowedError") fail("denied","audio-start");
      else fail("failed",track.src ? "audio" : "audio-provider");
    }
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
    writePreference("sou-radio-enabled", enabled.checked ? "on" : "off");
    stop();
    if (enabled.checked) start();
  };
  sync();
  if (!enabled.checked) allowIntro("automatic");
  return firstPlayback;
}
