import {isRecording,record} from "./diagnostics.js";
import {welcomeSpan,interruptWelcome} from "./welcome-clock.js";
import {audioOutput,warmAudioOutput} from "./audio-output.js";
import {readPreference, writePreference} from "./preferences.js";
import {createElement, Play, Pause, SkipForward} from "lucide";
import "./sou-radio.css";

// Measured cue points in seconds. Keep the original files intact and skip
// the silent lead-ins and tails at playback. Match the three listening levels.
export const vocalTracks = [
  {title:"O Aʻu Na Ou Taʻoto", artist:"Vaniah Toloa", file:"o-au-na-ou-taoto.m4a", cue:2.20, end:129.1, level:.64},
  {title:"SOSO MAI", artist:"Mr. Kupa, Vera Wilson & Kid99", file:"soso-mai.m4a", cue:.025, end:205.8, level:.30},
];
const tracks = [...vocalTracks,
  {title:"Sāmoa Tūlaʻi", artist:"Sauni Iiga Kuresa", file:"samoa-tulai.mp3", cue:2, end:69.4, level:1},
];
const trackURL = index => import.meta.env.BASE_URL + "assets/radio/" + tracks[index].file;

function mediaController() {
  try { return navigator.serviceWorker?.controller; }
  catch { return null; } // Storage can be unavailable in a private tab.
}

export function setupRadio(player, enabled) {
  const audio = new Audio();
  audio.hidden = true;
  audio.preload = "auto";
  audio.className = "sou-audio";
  document.body.append(audio);
  const play = player.querySelector(".radio-play");
  const skip = player.querySelector(".radio-skip");
  const status = player.querySelector(".radio-status");
  const artist = player.querySelector(".radio-artist");
  const unlock = document.querySelector("#radio-unlock");
  const retry = unlock.querySelector("[data-radio-retry]");
  skip.replaceChildren(createElement(SkipForward, {width:16, height:16, "aria-hidden":true}));
  enabled.checked = readPreference("sou-radio-enabled") !== "off";
  let pulseDone = Promise.resolve();
  let releaseIntro;
  let index = 0, generation = 0, active = false, loading = false, unavailable = false;
  let context, gain, timer, fadeFrame, clockFrame, preloadController;
  warmAudioOutput(()=>enabled.checked || readPreference("malaga-nav-sound") !== "off");

  function sync() {
    play.disabled = skip.disabled = !enabled.checked;
    play.setAttribute("aria-label", active ? "Pause music" : "Play music");
    play.replaceChildren(createElement(active ? Pause : Play, {width:17, height:17, "aria-hidden":true}));
    status.textContent = !enabled.checked ? "Radio off" : unavailable ? "Playback unavailable" : tracks[index].title;
    artist.hidden = !enabled.checked || unavailable;
    artist.textContent = tracks[index].artist;
  }

  function allowIntro(mode) {
    if (!releaseIntro) return;
    record("radio","ready",mode === "music" ? "ok" : "cancelled");
    unlock.inert = true;
    releaseIntro();
    releaseIntro = null;
  }

  // Keep one streaming element for the whole session. A gain node provides
  // a smooth fade even on phones where HTMLMediaElement.volume is read-only.
  function prepareOutput() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (Context && !context) {
      try {
        context = audioOutput();
        gain = context.createGain();
        gain.connect(context.destination);
        context.createMediaElementSource(audio).connect(gain);
      } catch {
        gain?.disconnect();
        gain = null;
        context = null;
      }
    }
    return context?.resume();
  }
  function volume(level, fade = false) {
    const initial = fade ? level*.12 : level;
    const duration = 1.5;
    if (!gain) {
      audio.volume = initial;
      if (fade) {
        const start = performance.now();
        function ramp() {
          const fraction = Math.min(1, (performance.now()-start)/(duration*1000));
          audio.volume = initial + (level-initial)*fraction;
          if (fraction < 1) fadeFrame = requestAnimationFrame(ramp);
        }
        fadeFrame = requestAnimationFrame(ramp);
      }
      return;
    }
    const now = context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(initial, now);
    if (fade) gain.gain.linearRampToValueAtTime(level, now+duration);
  }
  function stop() {
    generation++;
    clearTimeout(timer);
    cancelAnimationFrame(fadeFrame);
    cancelAnimationFrame(clockFrame);
    audio.oncanplay = audio.onseeked = audio.onerror = null;
    audio.onstalled = audio.onwaiting = null;
    loading = active = false;
    audio.pause();
    sync();
  }

  async function start({restart = false, recovering = false} = {}) {
    if (!enabled.checked || active) return;
    const token = ++generation;
    const playback = welcomeSpan("radio","play");
    const ready = welcomeSpan("radio","audio-ready");
    const clock = welcomeSpan("radio","audio-clock");
    const track = tracks[index];
    const intro = !!releaseIntro;
    let cue, stalled = false;
    // On the first visit Chrome can suspend a preloaded decoder and later
    // resume its range requests through a newly installed offline worker.
    // Open a fresh stream on the tap if the source changed hands. Keep the
    // same Audio element, gesture and pulse deadline throughout.
    const reload = unavailable || audio.getAttribute("src") !== trackURL(index) ||
      (intro && (audio.error || preloadController !== mediaController()));
    loading = active = true;
    unavailable = false;
    retry.hidden = true;
    unlock.inert = true;
    sync();

    function fail(result, fault) {
      if (token !== generation) return;
      if (intro && loading && !recovering && result !== "denied" && audio.error?.code === 2) {
        // A controller can also take over between the tap and the cue.
        // Limit recovery to one media read failure, never a blocked gesture.
        record("radio","retry",result,{fault:"audio-network"});
        unavailable = true;
        stop();
        void start({recovering:true});
        return;
      }
      if (loading) playback(result,{fault});
      else record("radio","play",result,{fault});
      unavailable = true;
      stop();
      if (releaseIntro) {
        // Exclude time spent deciding whether to retry from start-up latency.
        interruptWelcome();
        retry.hidden = false;
        unlock.inert = false;
      }
    }

    function audible() {
      if (token !== generation || !loading || audio.paused || audio.seeking || audio.readyState < 2) return;
      audio.oncanplay = audio.onseeked = null;
      clearTimeout(timer);
      loading = false;
      volume(track.level, intro);
      cue?.();
      playback();
      if (intro) {
        record("radio","audio-progress");
        allowIntro("music");
        // Observe the first advancing media clock after the silent pre-roll.
        // Never delay music, the bars or the flag to collect this sample.
        if (isRecording() && !document.hidden) {
          const initial = audio.currentTime, deadline = performance.now()+2000;
          const check = () => {
            if (token!==generation || document.hidden || !isRecording()) return;
            if (!audio.paused && !audio.seeking && audio.currentTime > initial) clock();
            else if (performance.now() < deadline) clockFrame=requestAnimationFrame(check);
            else clock("timeout",{fault:"audio-stalled"});
          };
          clockFrame=requestAnimationFrame(check);
        }
      }
    }

    try {
      if (reload) audio.src = trackURL(index);
      audio.onerror = () => {
        const fault = ({2:"audio-network",3:"audio-decode",4:"audio-format"})[audio.error?.code] || "audio";
        fail(navigator.onLine ? "failed" : "offline",fault);
      };
      audio.onstalled = audio.onwaiting = () => { if (loading) stalled=true; };
      timer = setTimeout(() => fail("timeout",stalled ? "audio-stalled" : "audio-start"), 12000);
      const resume = prepareOutput();
      volume(0);
      // Unlock playback in the actual tap. Prime the decoder in silence
      // while the head lights up, then cue the first note and the bars.
      if (!intro && (restart || reload)) audio.currentTime = track.cue;
      const playing = audio.play();
      await Promise.all([resume,playing]);
      if (token !== generation) return;
      if (intro) {
        ready();
        await pulseDone;
        if (token !== generation) return;
        cue = welcomeSpan("radio","audio-cue");
        audio.currentTime = track.cue;
      }
      audio.oncanplay = audio.onseeked = audible;
      audible();
    } catch (error) {
      if (error?.name === "NotAllowedError") fail("denied","audio-blocked");
      else fail("failed",error?.name === "NotSupportedError" ? "audio-format" : "audio-start");
    }
  }

  function playTrack(next) {
    stop();
    index = next;
    start({restart:true});
  }
  function returnToFirst() {
    if (enabled.checked && active && !loading) playTrack(0);
  }
  audio.onended = returnToFirst;
  audio.ontimeupdate = () => {
    if (audio.currentTime >= tracks[index].end) returnToFirst();
  };
  play.onclick = () => active ? stop() : start();
  skip.onclick = () => playTrack((index+1)%tracks.length);
  enabled.onchange = () => {
    writePreference("sou-radio-enabled",enabled.checked ? "on" : "off");
    if (enabled.checked) playTrack(index);
    else {
      stop();
      audio.removeAttribute("src");
      audio.load();
    }
  };
  unlock.querySelector("[data-radio-silent]").onclick = () => {
    record("radio","audio-interrupt","cancelled");
    enabled.checked = false;
    stop();
    unlock.inert = true;
    pulseDone.then(() => allowIntro("silent"));
  };
  retry.onclick = () => start({restart:true});
  return function prepareRadio() {
    if (active) stop();
    index = 0;
    unavailable = false;
    if (enabled.checked) {
      preloadController = mediaController();
      audio.src = trackURL(0);
    }
    sync();
    return function playIntro(pulse) {
      if (!enabled.checked) return pulse;
      pulseDone = pulse;
      const ready = new Promise(resolve => {releaseIntro = resolve;});
      // Start playback in the tap handler, while the browser allows it.
      start();
      return ready;
    };
  };
}
