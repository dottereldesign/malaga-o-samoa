import { locale } from "./i18n.js";
import { weeklyEvents } from "./trip-directory.js";
import { guideIcon } from "./guide-icons.js";
import { icon } from "./icons.js";
import { readSaved } from "./saved-store.js";
import {
  packing, planner, budget, calendar, journal, isStarter, newerDatabase, busyDatabase,
  readTool, updateTool, watchTool,
} from "./trip-store.js";
import { plannerView, shareButtons } from "./trip-planner.js";
import "./trip-tools.css";

export { personalTools } from "./trip-store.js";

const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);
export const money = cents => "WST " + (cents / 100).toLocaleString(locale(), {minimumFractionDigits:2,maximumFractionDigits:2});
const samoaDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Apia", year: "numeric", month: "2-digit", day: "2-digit" });
const samoaTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Pacific/Apia", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const prettyDate = date => new Date(date + "T12:00:00Z").toLocaleDateString(locale(), { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" });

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

const graphic = { [planner]:"calendar", [budget]:"wallet", [packing]:"luggage", [journal]:"journal", [calendar]:"tickets" };
const addAction = { [planner]:"Add stop", [budget]:"Add expense", [packing]:"Add item", [calendar]:"Add event", [journal]:"Save entry" };
// A document owns at most one add and one edit draft per tool. Do not put
// personal fields into history, localStorage or the database before Save.
const sessions = new Map();
// Drafts survive navigation within a tab, but not a reload. Track changes
// independently of which tool happens to be mounted when Update is tapped.
window.addEventListener("malaga:before-update", event => {
  for (const session of sessions.values()) {
    if (session.saving || session.addDirty || session.editDirty) event.preventDefault();
  }
});
function modified(entry) {
  return [...entry.elements].some(field => {
    if (!field.name) return false;
    if (field.type === "file") return field.files.length > 0;
    if (field.options) return field.value !== ([...field.options].find(o => o.defaultSelected) || field.options[0])?.value;
    return field.value !== field.defaultValue;
  });
}
function snapshot(entry, fields) {
  if (!entry) return;
  return Object.fromEntries([...entry.elements].filter(field => field.name && (!fields || fields.has(field.name)))
    .map(field => [field.name,field.type === "file" ? field.files : field.value]));
}

export function budgetOverview(rows) {
  const total = key => rows.reduce((sum,row) => sum + row[key],0);
  const planned = total("planned"), spent = total("actual"), balance = planned - spent;
  return `<div class="budget-totals"><span>Planned<strong>${money(planned)}</strong></span><span>Spent<strong>${money(spent)}</strong></span></div>
    ${meter(spent,planned)}
    <div class="budget-balance" data-over="${balance < 0}"><span>${balance < 0 ? "Over budget" : "Remaining"}</span><b>${money(Math.abs(balance))}</b></div>`;
}

function overview(name, rows) {
  if (name === packing) {
    const done = rows.filter(row => row.checked).length;
    return `<p>${done} of ${rows.length} packed</p>${meter(done,rows.length)}`;
  }
  if (name === budget) return budgetOverview(rows);
  if (name === calendar) return "<p>Dates are local to Samoa. Confirm weekly listings with the venue before visiting.</p>";
  return "";
}
function meter(done,total) {
  const pct = done > 0 ? Math.min(100,done/total*100) : 0;
  return `<div class="trip-meter" aria-hidden="true"><i style="width:${pct}%"></i></div>`;
}

export function showTripTool(root, name, places, saved) {
  root.innerHTML = `<div class="section-title trip-title">${guideIcon(graphic[name])}<h2>${name}</h2>${name === planner ? shareButtons : ""}</div>
    <section class="trip-tool" data-tool="${name}">
      <div class="trip-overview"></div>
      <div class="trip-editor"></div>
      <div role="status"></div>
      <div class="trip-undo" aria-live="polite"></div>
      <div class="trip-records"></div>
    </section>`;
  const scope = new AbortController(), {signal} = scope;
  const panel = root.querySelector(".trip-tool"), status = panel.querySelector("[role=status]");
  const editor = panel.querySelector(".trip-editor"), list = panel.querySelector(".trip-records");
  const metrics = panel.querySelector(".trip-overview"), undo = panel.querySelector(".trip-undo");
  const lookup = id => places.find(place => place.id === id);
  let rows = [], editing, addForm, addFields, readVersion = 0, mounted = false;
  const field = (label, input) => `<label>${label}${input}</label>`;
  const session = sessions.get(name) || {};
  sessions.set(name,session);

  function options(keep, draft) {
    const ids = new Set(saved);
    if (keep) ids.add(keep);
    if (draft) ids.add(draft);
    return [...ids].map(lookup).filter(Boolean).map(p =>
      `<option value="${escape(p.id)}" ${p.id === keep ? "selected" : ""}>${escape(p.name)}</option>`
    ).join("");
  }

  function form(base, draft) {
    editing = base;
    if (base || !session.edit) session.editDirty = false;
    status.replaceChildren();
    // An unfinished add stays intact while another entry is edited.
    if (!base && addForm && !draft) {
      editor.replaceChildren(addForm);
      if (name === planner) syncPlaces();
      return;
    }
    const row = base || {};
    const fields = [];
    if ([planner, journal, calendar].includes(name)) fields.push(field("Date", `<input name="date" type="date" required value="${escape(row.date || samoaDate.format(new Date()))}">`));
    if (name === planner) {
      const choices = options(row.place,draft?.place);
      if (!choices) {
        session.addDirty = false;
        editor.innerHTML = '<p>Save a place on the map to add it to your itinerary.</p><button class="secondary" data-tab="Map">Explore the map</button>';
        return;
      }
      fields.push(field("Saved place", `<select name="place">${choices}</select>`));
    } else {
      const label = { [packing]: "Packing item", [budget]: "Expense", [calendar]: "Event name", [journal]: "Entry title" }[name];
      fields.push(field(label, `<input required maxlength="120" name="title" value="${escape(row.title)}">`));
    }
    if (name === budget) {
      for (const key of ["planned", "actual"]) fields.push(field(key === "planned" ? "Planned (WST)" : "Spent (WST)", `<input type="number" min="0" max="99999999" step=".01" inputmode="decimal" name="${key}" value="${(row[key] || 0) / 100}">`));
    }
    if (name === calendar) fields.push(field("Venue", `<input name="venue" maxlength="160" value="${escape(row.venue)}">`));
    if (name === journal) {
      fields.push(field("Notes", `<textarea name="notes" rows="3" maxlength="20000">${escape(row.notes)}</textarea>`));
      fields.push(field(row.photo ? "Replace photo (optional)" : "Photo (optional)", '<input type="file" name="photo" accept="image/jpeg,image/png,image/webp">'));
    }
    editor.innerHTML = `<form tabindex="-1">${fields.join("")}<div class="trip-actions"><button class="primary" type="submit">${base ? "Save changes" : addAction[name]}</button>${base ? '<button type="button" class="secondary" data-cancel>Cancel</button>' : ""}</div></form>`;
    const entry = editor.querySelector("form");
    if (!base) {
      addForm = entry;
      // Leave untouched defaults live. A fresh planner should follow the
      // latest Saved order and must not revive a removed first option.
      addFields = new Set(Object.keys(draft || {}));
    }
    if (draft) for (const [key,value] of Object.entries(draft)) {
      const item = entry.elements.namedItem(key);
      if (item?.type === "file") item.files = value;
      else if (item && (key !== "place" || [...item.options].some(o => o.value === value))) item.value = value;
    }
    if (base && draft) session.editDirty = modified(entry);
    entry.oninput = entry.onchange = e => {
      if (!base) addFields.add(e.target.name);
      session[base ? "editDirty" : "addDirty"] = modified(entry);
      session.stop = null;
      status.replaceChildren();
    };
    entry.querySelector("[data-cancel]")?.addEventListener("click", () => {
      session.edit = null;
      form();
    });
    entry.onsubmit = e => {
      e.preventDefault();
      const data = new FormData(entry);
      const fields = {};
      for (const [key,value] of data) {
        if (key === "photo") continue;
        const v = ["planned","actual"].includes(key) ? Math.round(Number(value)*100) : value.trim();
        if (!base || base[key] !== v) fields[key] = v;
      }
      if ("title" in fields && !fields.title) {
        status.textContent = "Enter a name to save this item.";
        entry.elements.namedItem("title").focus();
        return;
      }
      void change({base,fields}, {submit:true, photo:data.get("photo")});
    };
  }

  function syncPlaces() {
    try { saved = readSaved(); } catch { return; }
    const select = editor.querySelector("select");
    if (!select && !saved.size) return;
    const choices = options(editing?.place);
    if (!choices || !select) { addForm = null; form(editing); return; }
    const keep = select.value;
    select.innerHTML = choices;
    if (saved.has(keep) || editing?.place === keep) select.value = keep;
  }

  const drawPlan = name === planner && plannerView(root,list,signal,prettyDate,lookup,change,refresh);

  function renderRow(row) {
    const place = name === planner ? lookup(row.place) : null;
    const title = escape(name === planner ? place?.name || "Saved stop" : row.title);
    const preset = name === packing && isStarter(row);
    const titleMarkup = name === planner || !row.id || preset ? title : `<span translate="no">${title}</span>`;
    let line = `<strong>${titleMarkup}</strong>`;
    if (name === packing) line = `<label class="pack-check"><input type="checkbox" data-check="${row.id}" ${row.checked ? "checked" : ""}>${titleMarkup}</label>`;
    if (place) line = `<button data-planner-stop="${row.id}" data-place="${escape(place.id)}">
      ${icon("pin",18)}<span><strong>${title}</strong><small>${escape(place.region)} · ${escape(place.island)}</small></span>${icon("chevronRight",17)}</button>`;
    let detail = "";
    if (name === budget) detail = `<p>Planned ${money(row.planned)} · Spent ${money(row.actual)}</p>`;
    if (name === calendar) detail = `<p ${row.id ? 'translate="no"' : ""}>${[row.time,row.venue].filter(Boolean).map(escape).join(" · ")}</p>`;
    if (name === journal) detail = `<p class="journal-notes" translate="no">${escape(row.notes)}</p>${row.photo ? `<img src="${escape(row.photo)}" alt="Photo from ${title}" loading="lazy">` : ""}`;
    const grip = name === planner ? `<button data-grip aria-expanded="false" aria-label="Reorder ${title}">${icon("grip")}</button>` : "";
    return `<article${name === planner ? ` data-stop="${row.id}"` : ""}><div>${grip}${line}${detail}</div>${row.id ? `<div class="trip-actions"><button data-edit="${row.id}">Edit</button><button data-remove="${row.id}">Remove</button></div>` : ""}</article>`;
  }

  function render() {
    if (drawPlan) {
      drawPlan(rows,renderRow);
      if (rows.length) return;
    }
    let items = [...rows];
    if (name === calendar) {
      const current = new Date(), today = samoaDate.format(current);
      items = items.filter(r => r.date >= today).concat(upcoming(today,samoaTime.format(current)));
    }
    if ([calendar, journal].includes(name)) items.sort((a,b) => (name === journal ? -1 : 1) * a.date.localeCompare(b.date));
    metrics.innerHTML = overview(name,rows);
    let lastDate;
    const focus = document.activeElement?.dataset?.check;
    list.innerHTML = items.map(row => {
      const heading = row.date && row.date !== lastDate ? `<h3 class="trip-day">${prettyDate(row.date)}</h3>` : "";
      lastDate = row.date;
      return heading + renderRow(row);
    }).join("") + (items.length || (name === planner && !saved.size) ? "" : "<p>No entries yet.</p>");
    if (focus) list.querySelector(`[data-check="${focus}"]`)?.focus({preventScroll:true});
  }

  async function refresh() {
    const version = ++readVersion;
    try {
      const latest = await readTool(name);
      if (signal.aborted || version !== readVersion) return;
      rows = latest;
      render();
    } catch (error) {
      status.textContent = [busyDatabase,newerDatabase].includes(error?.message)
        ? error.message : "Device storage is unavailable. Allow site storage to use this tool.";
    }
  }

  function prompt(message, label, apply) {
    status.replaceChildren(message);
    if (label) {
      const button = document.createElement("button");
      button.className = "secondary";
      button.textContent = label;
      button.onclick = apply;
      status.append(button);
    }
    status.scrollIntoView({block:"nearest"});
  }

  function change(operation, options) {
    if (panel.inert) return;
    panel.inert = true;
    // A quick Back may remount this tool before the pending write settles.
    // Wait for that outcome before offering the form again.
    session.saving = persist(operation,options).finally(() => {
      panel.inert = false;
      session.saving = null;
    });
    return session.saving;
  }

  async function persist(operation, {submit=false,photo}={}) {
    status.replaceChildren();
    try {
      if (photo?.size) {
        if (!["image/jpeg","image/png","image/webp"].includes(photo.type)) throw new Error("Choose a JPEG, PNG or WebP photo.");
        operation.fields.photo = await photoData(photo);
      }
      const result = await updateTool(name,operation);
      if (!result.conflict && (submit || (operation.remove && editing?.id === operation.base.id))) {
        session.edit = null;
        session.editDirty = false;
        if (!operation.base) {
          session.addDirty = false;
          addForm = null;
          session.adding = name === planner ? {date:operation.fields.date} : null;
        }
        if (!signal.aborted) form(undefined,operation.base ? null : session.adding);
      }
      if (signal.aborted) return;
      await refresh();
      if (signal.aborted) return;
      if (result.conflict === "duplicate") {
        prompt("This stop is already on this day.", "Add anyway", () => change({...operation,allowRepeat:true},{submit}));
        return;
      }
      if (result.conflict === "edited") {
        prompt("This item changed in another tab. Cancel to keep the latest version.", "Keep my changes",
          () => change({...operation,base:result.latest},{submit}));
        return;
      }
      if (result.conflict) {
        prompt(result.conflict === "removed" ? "This item was removed in another tab." : "This item has changed. Review it and try again.");
        return;
      }
      if (result.removed) {
        const button = document.createElement("button");
        button.textContent = "Undo";
        button.onclick = () => change({undo:result.removed});
        undo.replaceChildren("Item removed.",button);
      } else if (operation.undo) undo.replaceChildren();
    } catch (error) {
      if (signal.aborted) return;
      const message = error?.message;
      status.textContent = [busyDatabase,newerDatabase].includes(message) || message?.startsWith("Choose a JPEG")
        ? message : "Couldn’t save on this device. Check available storage and try again.";
      render();
    }
  }
  list.onclick = e => {
    const el = e.target.closest("button,input");
    if (!el) return;
    if (el.dataset.plannerStop) {
      session.stop = {top:root.scrollTop,id:el.dataset.plannerStop};
      return;
    }
    session.stop = null;
    const row = rows.find(r => r.id === Number(el.dataset.edit || el.dataset.remove || el.dataset.check));
    if (!row) return;
    if (el.dataset.edit) {
      form(row);
      // A pointer user chooses the field. Opening a mobile keyboard on
      // their behalf moves the amounts and Save under the next tap.
      const target = e.detail === 0 ? "input,select" : "form";
      editor.querySelector(target)?.focus({preventScroll:true});
      editor.scrollIntoView({block:"nearest"});
    }
    if (el.dataset.remove) void change({base:row,remove:true});
    if (el.dataset.check) void change({base:row,fields:{checked:el.checked}});
  };

  if (name === planner) {
    window.addEventListener("storage", e => { if (e.key === "malaga-saved" || e.key == null) syncPlaces(); }, {signal});
    window.addEventListener("malaga:saved-merged",syncPlaces,{signal});
  }
  async function mount() {
    if (session.saving) await session.saving;
    if (signal.aborted) return;
    mounted = true;
    form(undefined,session.adding);
    if (session.edit) form(session.edit.base,session.edit.values);
    watchTool(name,refresh,signal);
    await refresh();
    if (session.stop && !signal.aborted) {
      root.scrollTop = session.stop.top;
      list.querySelector(`[data-planner-stop="${session.stop.id}"]`)?.focus({preventScroll:true});
    }
  }
  void mount();
  return () => {
    if (mounted) {
      session.adding = snapshot(addForm,addFields);
      // Keep the row as originally opened. Replacing it with a fresh read
      // would let a stale form overwrite changes made while away.
      session.edit = editing && {base:editing,values:snapshot(editor.querySelector("form"))};
    }
    scope.abort();
  };
}
