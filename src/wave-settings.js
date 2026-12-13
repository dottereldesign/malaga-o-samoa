import {readPreference, writePreference} from "./preferences.js";

// Percentages are relative to the individual ocean's original sea state.
export const waveSliders = [
  {key:"intensity", label:"Intensity", min:0},
  {key:"density", label:"Wave density", min:25},
  {key:"size", label:"Wave size", min:25},
  {key:"detail", label:"Fine detail", min:0},
  {key:"speed", label:"Speed", min:0},
];

function normalized(values) {
  const result = {};
  for (const {key,min} of waveSliders) {
    const value = values?.[key];
    result[key] = Number.isFinite(value) ? Math.max(min,Math.min(200,Math.round(value/5)*5)) : 100;
  }
  return result;
}

class WaveSettings extends EventTarget {
  constructor({key,defaults}) {
    super();
    this.defaults = normalized(defaults);
    this.preference = "malaga-waves-"+key;
    let saved;
    try { saved = JSON.parse(readPreference(this.preference)); } catch { /* Ignore damaged preferences. */ }
    this.values = normalized({...this.defaults,...saved});
    this.unavailable = false;
  }
  get customized() {
    return waveSliders.some(({key})=>this.values[key]!==this.defaults[key]);
  }
  preview(values) {
    this.values = normalized({...this.defaults,...values});
    this.dispatchEvent(new Event("input"));
  }
  save() {
    writePreference(this.preference,JSON.stringify(this.values));
  }
  setUnavailable(value) {
    if (value===this.unavailable) return;
    this.unavailable = value;
    this.dispatchEvent(new Event("availability"));
  }
}

// The renderer and editor share the same in-memory settings even if the
// visitor has disabled local storage or the previous ocean is fading out.
const settings = new Map();
export function waveSettings(look) {
  if (!settings.has(look.key)) settings.set(look.key,new WaveSettings(look));
  return settings.get(look.key);
}
