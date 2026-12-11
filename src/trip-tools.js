import {span} from "./diagnostics.js";
import { locale } from "./i18n.js";
import { weeklyEvents } from "./trip-directory.js";

const packing = "Packing List", planner = "Trip Planner", budget = "Trip Budget";
const journal = "Travel Journal", calendar = "Events Calendar";
export const personalTools = [packing, planner, budget, journal, calendar];
const starters = ["Lavalava or village cover-up", "Water bottle", "Sun hat and sunscreen", "Reef shoes", "Small tala notes", "Waterproof bag"];
const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);
const money = cents => "SAT " + (cents / 100).toFixed(2);
const samoaDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Apia", year: "numeric", month: "2-digit", day: "2-digit" });
const samoaTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Pacific/Apia", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const prettyDate = date => new Date(date + "T12:00:00Z").toLocaleDateString(locale(), { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" });
const newerDatabase = "This trip was updated in another guide tab. Reopen the guide to continue.";
const busyDatabase = "Close other guide tabs and retry to finish updating device storage.";
let database;
export function openDatabase(seedPacking = true) {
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
        if (name === packing && seedPacking) starters.forEach(title => store.add({ title, checked: false }));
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
async function access(name, mode, operation) {
  const end = span("trip-tools",mode === "readwrite" ? "commit" : "fetch");
  try {
    const db = await openDatabase();
    const result = await new Promise((resolve, reject) => {
      const tx = db.transaction(name, mode);
      const request = operation(tx.objectStore(name));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || new DOMException("Trip write interrupted", "AbortError"));
    });
    end();
    return result;
  } catch (error) { end("failed"); throw error; }
}
function upcoming(today, now) {
  const start = new Date(today + "T12:00:00Z");
  return weeklyEvents.map(event => {
    const date = new Date(start);
    let days = (event.weekday - start.getUTCDay() + 7) % 7;
    if (!days && event.time < now) days = 7;
    date.setUTCDate(date.getUTCDate() + days);
    return { ...event, date: date.toISOString().slice(0, 10) };
  });
}
function photoData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function showTripTool(root, name, places, saved) {
  root.innerHTML = `<div class="section-title"><h2>${name}</h2></div><section class="trip-tool"><p role="status"></p><div class="trip-editor"></div><div class="trip-records"></div></section>`;
  const panel = root.querySelector(".trip-tool"), status = panel.querySelector("[role=status]");
  const editor = panel.querySelector(".trip-editor"), list = panel.querySelector(".trip-records");
  let rows, editing;
  const action = { [planner]: "Add stop", [budget]: "Add expense", [packing]: "Add item", [calendar]: "Add event", [journal]: "Save entry" }[name];
  const field = (label, input) => `<label>${label}${input}</label>`;
  function form(row = {}) {
    editing = row.id;
    const fields = [];
    if ([planner, journal, calendar].includes(name)) fields.push(field("Date", `<input name="date" type="date" required value="${escape(row.date || samoaDate.format(new Date()))}">`));
    if (name === planner) {
      const choices = places.filter(p => saved.has(p.id) || p.id === row.place);
      if (!choices.length) {
        editor.innerHTML = '<p>Save a place on the map to add it to your itinerary.</p><button class="secondary" data-tab="Map">Explore the map</button>';
        return;
      }
      fields.push(field("Saved place", `<select name="place">${choices.map(p => `<option value="${p.id}" ${p.id === row.place ? "selected" : ""}>${escape(p.name)}</option>`).join("")}</select>`));
    } else {
      const label = { [packing]: "Packing item", [budget]: "Expense", [calendar]: "Event name", [journal]: "Entry title" }[name];
      fields.push(field(label, `<input required maxlength="120" name="title" value="${escape(row.title)}">`));
    }
    if (name === budget) {
      for (const key of ["planned", "actual"]) fields.push(field(key === "planned" ? "Planned (SAT)" : "Spent (SAT)", `<input type="number" min="0" max="99999999" step=".01" inputmode="decimal" name="${key}" value="${(row[key] || 0) / 100}">`));
    }
    if (name === calendar) fields.push(field("Venue", `<input name="venue" maxlength="160" value="${escape(row.venue)}">`));
    if (name === journal) {
      fields.push(field("Notes", `<textarea name="notes" rows="3" maxlength="20000">${escape(row.notes)}</textarea>`));
      fields.push(field(row.photo ? "Replace photo (optional)" : "Photo (optional)", '<input type="file" name="photo" accept="image/jpeg,image/png,image/webp">'));
    }
    editor.innerHTML = `<form>${fields.join("")}<div class="trip-actions"><button class="primary" type="submit">${editing ? "Save changes" : action}</button>${editing ? '<button type="button" class="secondary" data-cancel>Cancel</button>' : ""}</div></form>`;
    editor.querySelector("[data-cancel]")?.addEventListener("click", () => form());
    editor.querySelector("form").onsubmit = async e => {
      e.preventDefault();
      const data = new FormData(e.target);
      const record = { ...row };
      for (const [key, value] of data) {
        if (key === "photo") continue;
        record[key] = ["planned","actual"].includes(key) ? Math.round(Number(value) * 100) : value.trim();
      }
      if ("title" in record && !record.title) { status.textContent = "Enter a name to save this item."; return; }
      await change(async () => {
        const file = data.get("photo");
        if (file?.size) {
          if (!["image/jpeg","image/png","image/webp"].includes(file.type)) throw new Error("Choose a JPEG, PNG or WebP photo.");
          record.photo = await photoData(file);
        }
        await access(name, "readwrite", store => store.put(record));
      });
    };
  }
  function render() {
    let items = [...rows];
    const current = new Date(), today = samoaDate.format(current);
    if (name === calendar) items = items.filter(r => r.date >= today).concat(upcoming(today, samoaTime.format(current)));
    if ([planner, calendar, journal].includes(name)) items.sort((a,b) => (name === journal ? -1 : 1) * a.date.localeCompare(b.date));
    let summary = "";
    if (name === budget) {
      const total = key => money(rows.reduce((sum,r) => sum + r[key], 0));
      summary = `<div class="budget-totals"><span>Planned<strong>${total("planned")}</strong></span><span>Spent<strong>${total("actual")}</strong></span></div>`;
    }
    if (name === packing) summary = `<p>${items.filter(r => r.checked).length} of ${items.length} packed</p>`;
    if (name === calendar) summary = "<p>Dates are local to Samoa. Confirm weekly listings with the venue before visiting.</p>";
    let lastDate;
    list.innerHTML = summary + items.map(row => {
      let heading = "";
      if (row.date && row.date !== lastDate) heading = `<h3 class="trip-day">${prettyDate(row.date)}</h3>`;
      lastDate = row.date;
      const title = escape(name === planner ? places.find(p => p.id === row.place)?.name || "Saved stop" : row.title);
      const authored = name === planner || !row.id || (name === packing && row.id <= starters.length && row.title === starters[row.id - 1]);
      const titleMarkup = authored ? title : `<span translate="no">${title}</span>`;
      const line = name === packing ? `<label class="pack-check"><input type="checkbox" data-check="${row.id}" ${row.checked ? "checked" : ""}>${titleMarkup}</label>` : `<strong>${titleMarkup}</strong>`;
      let detail = "";
      if (name === budget) detail = `<p>Planned ${money(row.planned)} · Spent ${money(row.actual)}</p>`;
      if (name === calendar) detail = `<p ${row.id ? 'translate="no"' : ""}>${[row.time,row.venue].filter(Boolean).map(escape).join(" · ")}</p>`;
      if (name === journal) detail = `<p class="journal-notes" translate="no">${escape(row.notes)}</p>${row.photo ? `<img src="${escape(row.photo)}" alt="Photo from ${title}" loading="lazy">` : ""}`;
      return heading + `<article>${line}${detail}${row.id ? `<div class="trip-actions"><button data-edit="${row.id}">Edit</button><button data-remove="${row.id}">Remove</button></div>` : ""}</article>`;
    }).join("") + (items.length ? "" : "<p>No entries yet.</p>");
  }
  async function refresh() {
    rows = await access(name, "readonly", store => store.getAll());
    form();
    render();
  }
  async function change(operation) {
    panel.inert = true;
    status.textContent = "";
    try { await operation(); await refresh(); }
    catch (error) {
      const message = error?.message;
      status.textContent = [busyDatabase,newerDatabase].includes(message) || message?.startsWith("Choose a JPEG")
        ? message : "Couldn’t save on this device. Check available storage and try again.";
      render();
    }
    finally { panel.inert = false; }
  }
  list.onclick = e => {
    const el = e.target.closest("button,input");
    if (!el) return;
    const row = rows.find(r => r.id === Number(el.dataset.edit || el.dataset.remove || el.dataset.check));
    if (!row) return;
    if (el.dataset.edit) { form(row); editor.querySelector("input,select")?.focus(); }
    if (el.dataset.remove) change(() => access(name, "readwrite", store => store.delete(row.id)));
    if (el.dataset.check) change(() => access(name, "readwrite", store => store.put({ ...row, checked: el.checked })));
  };
  try { await refresh(); }
  catch (error) { status.textContent = [busyDatabase,newerDatabase].includes(error?.message) ? error.message : "Device storage is unavailable. Allow site storage to use this tool."; }
}
