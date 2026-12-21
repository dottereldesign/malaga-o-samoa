import { span } from "./diagnostics.js";

export const packing = "Packing List", planner = "Trip Planner", budget = "Trip Budget";
export const journal = "Travel Journal", calendar = "Events Calendar";
export const personalTools = [packing, planner, budget, journal, calendar];
export const starters = ["Lavalava or village cover-up", "Water bottle", "Sun hat and sunscreen", "Reef shoes", "Small tala notes", "Waterproof bag"];
export const newerDatabase = "This trip was updated in another guide tab. Reopen the guide to continue.";
export const busyDatabase = "Close other guide tabs and retry to finish updating device storage.";
const event = "malaga:trip-changed";

export function isStarter(row) {
  // Restoring a deleted starter can assign it a different local id. Preserve
  // user-written titles verbatim even when they happen to match a preset.
  const slot = row.uid ? /^starter-(\d+)$/.exec(row.uid)?.[1] : row.id;
  return !!slot && row.title === starters[slot-1];
}

// The integer primary key belongs to one IndexedDB store. A uid follows a
// record between devices and backups. Existing databases stay at version 1.
export function existingIdentity(name, row) {
  if (row.uid) return row.uid;
  if (name === packing && isStarter(row)) return "starter-" + row.id;
}

export function identity(name, row) {
  const known = existingIdentity(name, row);
  if (known) return known;
  return crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,"0")).join("");
}

let database;
function openDatabase() {
  if (!database) database = new Promise((resolve, reject) => {
    const request = indexedDB.open("malaga-trip-tools", 1);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error(busyDatabase));
    };
    request.onupgradeneeded = () => {
      if (blocked) { request.transaction.abort(); return; }
      for (const name of personalTools) {
        const store = request.result.createObjectStore(name, { keyPath: "id", autoIncrement: true });
        if (name === packing) starters.forEach((title, i) => store.add({ uid: "starter-" + (i+1), title, checked: false }));
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      const connected = database;
      const reset = () => { if (database === connected) database = undefined; };
      db.onversionchange = () => { db.close(); reset(); };
      db.onclose = reset;
      resolve(db);
    };
    request.onerror = () => reject(request.error.name === "VersionError" ? Error(newerDatabase) : request.error);
  }).catch(error => { database = undefined; throw error; });
  return database;
}

// Read the latest rows and queue any writes in the same transaction. Keep
// the callback synchronous so a browser cannot commit between those steps.
export async function withTripRows(names, mode, useRows) {
  const end = span("trip-tools", mode === "readwrite" ? "commit" : "fetch");
  try {
    const db = await openDatabase();
    const output = await new Promise((resolve, reject) => {
      const tx = db.transaction(names, mode);
      const rows = {};
      let remaining = names.length, result, failure;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure || tx.error || new DOMException("Trip write interrupted", "AbortError"));
      for (const name of names) {
        const request = tx.objectStore(name).getAll();
        request.onsuccess = () => {
          rows[name] = request.result;
          if (--remaining) return;
          try { result = useRows(rows, tx); }
          catch (e) { failure = e; tx.abort(); }
        };
      }
    });
    end();
    return output;
  } catch (error) { end("failed"); throw error; }
}

export const readTool = name => withTripRows([name], "readonly", rows => rows[name]);

// Transmit store names only, never personal entries. Losing a notification
// cannot compromise write safety. Tabs also refresh when they regain focus.
let channel;
function getChannel() {
  try { return channel ??= new BroadcastChannel(event); } catch { return null; }
}
export function notifyTripChanges(names, here = false) {
  try { getChannel()?.postMessage(names); } catch { /* The transaction already committed. */ }
  if (here) window.dispatchEvent(new CustomEvent(event, { detail:names }));
}

export function watchTool(name, refresh, signal) {
  const update = names => { if (names?.includes(name)) refresh(); };
  getChannel()?.addEventListener("message", e => update(e.data), {signal});
  window.addEventListener(event, e => update(e.detail), {signal});
  window.addEventListener("focus", refresh, {signal});
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); }, {signal});
}

const changed = (a,b) => Object.keys({...a,...b}).some(key => key !== "uid" && a[key] !== b[key]);

export const stopOrder = (a,b) => a.date.localeCompare(b.date) ||
  (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.id - b.id;

// A drag uses the destination list as it was at pickup. Never overwrite a
// concurrent edit, even when the move is retried after a duplicate prompt.
function moveStop(store, rows, base, {date, index, destination}, allowRepeat) {
  const day = rows.filter(r => r.date === date && r.id !== base.id).sort(stopOrder);
  if (day.length !== destination.length || day.some((r,i) => changed(r,destination[i])) ||
      index < 0 || index > day.length) return {conflict:"changed"};
  if (!allowRepeat && base.date !== date && day.some(r => r.place === base.place))
    return {conflict:"duplicate"};
  day.splice(index,0,base);
  day.forEach((row,rank) => {
    if (row.rank !== rank || row.date !== date) store.put({...row, date, rank});
  });
  return {};
}

export async function updateTool(name, {base, fields, remove, undo, move, allowRepeat = false}) {
  const result = await withTripRows([name], "readwrite", (all, tx) => {
    const store = tx.objectStore(name), rows = all[name];
    if (undo) {
      if (rows.some(r => r.uid === undo.uid || r.id === undo.id)) return {conflict:"changed"};
      store.add(undo);
      return {};
    }
    const latest = base && rows.find(r => r.id === base.id);
    if (base && (!latest || (base.uid && base.uid !== latest.uid))) return {conflict:"removed"};
    if (name === planner && move) {
      if (changed(base,latest)) return {conflict:"changed"};
      return moveStop(store, rows, latest, move, allowRepeat);
    }
    if (remove) {
      if (changed(base, latest)) return {conflict:"changed"};
      store.delete(base.id);
      return {removed: {...latest, uid:identity(name,latest)}};
    }
    // Apply only fields the traveller changed. A stale form cannot roll
    // back a newer amount, rename or checkbox from another tab.
    const next = {...latest};
    for (const [key,value] of Object.entries(fields)) {
      if (base && base[key] === value) continue;
      if (base && latest[key] !== base[key] && latest[key] !== value) return {conflict:"edited", latest};
      next[key] = value;
    }
    if (name === planner && latest?.date !== next.date) delete next.rank;
    if (name === planner && !allowRepeat &&
      rows.some(r => r.id !== next.id && r.date === next.date && r.place === next.place)) return {conflict:"duplicate"};
    store.put({...next,uid:identity(name,latest || next)});
    return {};
  });
  if (!result.conflict) notifyTripChanges([name]);
  return result;
}
