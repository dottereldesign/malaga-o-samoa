import {originalTones, playTourTone} from "./tour-tones.js";
import {loadMenuBank, menuSamples, playMenuSample} from "./menu-samples.js";
import {readPreference, writePreference} from "./preferences.js";
import {audioOutput} from "./audio-output.js";

// A short pitched body and a soft, filtered tap give each control the same tactile character.
// Frequencies are in Hz, duration in seconds, and level is linear peak gain.
const clicks = {
  press:   { from: 510, to: 340, duration: .041, level: .055 },
  step:    { from: 430, to: 330, duration: .029, level: .038 },
  back:    { from: 380, to: 245, duration: .043, level: .050 },
  save:    { from: 500, to: 720, duration: .059, level: .058 },
};

function clickFor(control) {
  if (control.hasAttribute("data-tone-step")) return null;
  if (control.dataset.audition) return control.dataset.audition;
  if (control.id === "intro-next") {
    if (document.querySelector("#app").dataset.intro === "waiting") return "welcome";
    if (!document.querySelector("#tour-location").hidden && document.querySelector("#tour-dot").hidden) return "step";
    return document.querySelector("#tour-membership").hidden ? "next" : "finish";
  }
  if (control.id === "tour-back") return "tour-back";
  // A language choice dispatches a select change, which plays the selection tick.
  if (control.closest(".language-popup")) return null;
  if (control.matches("[data-save]")) return control.getAttribute("aria-pressed") === "true" ? "back" : "save";
  if (control.matches("[data-close], .leaflet-popup-close-button, [aria-expanded='true'], [data-page='-1'], [data-searchpage='-1'], details[open] > summary")) return "back";
  if (control.matches(".island-controls button, [data-filter], [data-section], .leaflet-marker-icon")) return "step";
  return "press";
}

export function setupNavSounds(toggle) {
  const key = "malaga-nav-sound";
  const Context = window.AudioContext || window.webkitAudioContext;
  let context, tap, output;
  let sequence = 0, lastClick = -Infinity, lastControl;
  const toneKey = "malaga-onboarding-tone";
  const savedTone = readPreference(toneKey);
  const samplesByName = new Map(menuSamples.map(sample => [sample.name, sample]));
  let tone = samplesByName.has(savedTone) || Object.hasOwn(originalTones, savedTone) ? savedTone : menuSamples[0].name;
  const pickers = [document.querySelector("#tour-language [data-tone-picker]"),
    toggle.closest(".settings-content").querySelector("[data-tone-picker]")];
  for (const picker of pickers) {
    picker.append(document.querySelector("#tone-controls").content.cloneNode(true));
    const select = picker.querySelector("select");
    let group;
    menuSamples.forEach(({name, group:label}, index) => {
      if (group?.label !== label) {
        group = document.createElement("optgroup");
        group.label = label;
        select.append(group);
      }
      group.append(new Option(`${index + 1}/${menuSamples.length} · ${name}`, name));
    });
    const originals = document.createElement("optgroup");
    originals.label = "Original sounds";
    for (const name of Object.keys(originalTones)) originals.append(new Option(name, name));
    select.append(originals);
    select.value = tone;
    for (const button of picker.querySelectorAll("[data-tone-step]")) {
      button.onclick = () => {
        const direction = Number(button.dataset.toneStep);
        const index = menuSamples.findIndex(option => option.name === tone);
        const from = index < 0 && direction < 0 ? 0 : index;
        select.value = menuSamples[(from + direction + menuSamples.length) % menuSamples.length].name;
        select.dispatchEvent(new Event("change", {bubbles:true}));
      };
    }
    select.onchange = () => {
      tone = select.value;
      writePreference(toneKey,tone);
      for (const other of pickers) other.querySelector("select").value = tone;
      void play("next",select);
    };
  }
  try { toggle.checked = localStorage.getItem(key) !== "off"; } catch {}

  async function play(kind, control) {
    if (!kind || !toggle.checked || !Context) return;
    const request = ++sequence;
    try {
      if (!context) {
        context = audioOutput();
        output = context.createGain();
        output.connect(context.destination);
        // Smooth the noise at the source to keep the attack soft on headphones.
        tap = context.createBuffer(1, Math.ceil(context.sampleRate * .018), context.sampleRate);
        const samples = tap.getChannelData(0);
        let previous = 0;
        const blend = 1 - Math.exp(-2 * Math.PI * 1300 / context.sampleRate);
        for (let i = 0; i < samples.length; i++) {
          previous += blend * (Math.random() * 2 - 1 - previous);
          samples[i] = previous * Math.min(1, i / (context.sampleRate * .002)) * Math.exp(-6 * i / samples.length);
        }
      }
      // Schedule the click against the audio clock in the gesture itself.
      // A suspended clock starts at the correct note when resume completes.
      if (context.state !== "running") context.resume().catch(()=>{});
      const now = context.currentTime;
      if (!toggle.checked || request !== sequence) return;
      // Leaflet can forward a keyboard activation as a second click.
      if (control === lastControl && now - lastClick < .055 && control.matches(".leaflet-marker-icon")) return;
      lastClick = now;
      lastControl = control;
      if (["welcome","next","tour-back","finish"].includes(kind)) {
        const action = kind === "tour-back" ? "back" : kind;
        const sample = samplesByName.get(tone);
        if (sample) {
          const buffer = await loadMenuBank(context, sample.bank);
          if (toggle.checked && request === sequence) playMenuSample(context, output, buffer, sample, action);
        } else {
          playTourTone(context, output, tone, action);
        }
        return;
      }
      const { from, to, duration, level } = clicks[kind];
      const body = context.createOscillator();
      const noise = context.createBufferSource();
      const envelope = context.createGain();
      noise.buffer = tap;
      body.frequency.setValueAtTime(from, now);
      body.frequency.exponentialRampToValueAtTime(to, now + duration);
      envelope.gain.setValueAtTime(0, now);
      envelope.gain.linearRampToValueAtTime(level, now + .003);
      envelope.gain.exponentialRampToValueAtTime(.00001, now + duration);
      body.connect(envelope);
      noise.connect(envelope);
      envelope.connect(output);
      body.onended = () => { body.disconnect(); noise.disconnect(); envelope.disconnect(); };
      noise.start(now);
      body.start(now);
      body.stop(now + duration);
    } catch { /* Controls remain usable when the device cannot play sound. */ }
  }

  // Capture before controls redraw themselves or Leaflet consumes the event.
  document.addEventListener("click", event => {
    const control = event.target.closest?.("button, a[href], summary, [role='button']");
    if (control && !control.closest(":disabled, [aria-disabled='true'], [inert]")) void play(clickFor(control), control);
  }, true);
  document.addEventListener("keydown", event => {
    const marker = event.target.closest?.(".leaflet-marker-icon[role='button']");
    if (!marker || event.repeat) return;
    const customSpace = marker.matches(".map-cluster, .placepin:not(.service-pin)");
    if (event.key === "Enter" || (customSpace && event.key === " ")) void play("step", event.target);
  }, true);
  document.addEventListener("change", event => {
    if (event.target.closest("[data-tone-picker]")) return;
    if (event.target === toggle) {
      sequence++;
      if (output) output.gain.value = toggle.checked ? 1 : 0;
      try { localStorage.setItem(key, toggle.checked ? "on" : "off"); } catch {}
    }
    if (event.target.matches("select, input[type='checkbox'], input[type='radio']")) void play("step", event.target);
  }, true);
}
