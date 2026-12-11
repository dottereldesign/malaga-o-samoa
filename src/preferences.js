import {record} from "./diagnostics.js";
// Preferences remain usable for the current visit when storage is blocked.
export function readPreference(key) {
  try { return localStorage.getItem(key); } catch { record("settings","fetch","denied",{fault:"storage"}); return null; }
}

export function writePreference(key, value) {
  try { localStorage.setItem(key, value); } catch { record("settings","commit","failed",{fault:"storage"}); }
}
