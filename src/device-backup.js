import { packing, budget, personalTools, existingIdentity, identity, isStarter, withTripRows, notifyTripChanges } from "./trip-store.js";
import { money } from "./trip-tools.js";
import { places } from "./content.js";
import { t } from "./i18n.js";
import {readSaved, changeSaved} from "./saved-store.js";

const format = "malaga-device-backup";
const limit = 64 * 1024 * 1024;
const schemas = {
  "Packing List": {title:"title", checked:"flag"},
  "Trip Planner": {date:"day", place:"place", rank:"rank"},
  "Trip Budget": {title:"title", planned:"amount", actual:"amount"},
  "Events Calendar": {date:"day", title:"title", venue:"venue"},
  "Travel Journal": {date:"day", title:"title", notes:"notes", photo:"photo"},
};
const short = (v, max) => typeof v === "string" && v.length <= max;
const valid = {
  title: v => short(v,120) && !!v.trim(),
  place: v => short(v,500) && !!v.trim(),
  rank: v => v === undefined || (Number.isSafeInteger(v) && v >= 0),
  flag: v => v === undefined || typeof v === "boolean",
  day: v => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) &&
    new Date(v + "T12:00:00Z").toJSON()?.slice(0,10) === v,
  amount: v => Number.isSafeInteger(v) && v >= 0 && v <= 9999999900,
  venue: v => v === undefined || short(v,160),
  notes: v => v === undefined || short(v,20000),
  photo: v => v === undefined || v === "" || (short(v,limit) &&
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(v)),
};

function clean(name, row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) throw Error("Invalid trip record.");
  const result = {};
  for (const [key,type] of Object.entries(schemas[name])) {
    if (!valid[type](row[key])) throw Error("Invalid trip record.");
    if (row[key] !== undefined) result[key] = row[key];
  }
  return result;
}

function readFileData(value) {
  if (value?.format !== format || ![1,2].includes(value.version) || !Array.isArray(value.saved) ||
      value.saved.length > 20000 || !value.saved.every(valid.place)) throw Error("Invalid backup.");
  let count = 0;
  const tools = {};
  for (const name of personalTools) {
    const rows = value.tools?.[name];
    if (!Array.isArray(rows) || (count += rows.length) > 50000) throw Error("Invalid backup.");
    const ids = new Set();
    tools[name] = rows.map(row => {
      const record = clean(name,row);
      if (value.version === 2) {
        const {uid} = row;
        const starter = name === packing && /^starter-[1-6]$/.test(uid);
        if (typeof uid !== "string" || (!starter && !/^(?:[a-f0-9]{32}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/.test(uid)) || ids.has(uid)) throw Error("Invalid backup identity.");
        ids.add(uid);
        record.uid = uid;
      }
      return record;
    });
  }
  return {tools, saved:[...new Set(value.saved)], count};
}

// Existing v1 databases gain stable identities the first time they are
// backed up. The exported file never contains device-local integer ids.
function exportTools() {
  return withTripRows(personalTools, "readwrite", (rows,tx) => {
    const tools = {};
    for (const name of personalTools) {
      tools[name] = rows[name].map(row => {
        const uid = identity(name,row);
        if (!row.uid) tx.objectStore(name).put({...row,uid});
        return {...clean(name,row),uid};
      });
    }
    return tools;
  });
}

const same = (name,a,b) => Object.keys(schemas[name]).every(key =>
  key === "checked" ? !!a[key] === !!b[key] : a[key] === b[key]);
const groupKey = row => (row.place || row.title).trim().toLowerCase();
function buckets(rows, key) {
  const groups = new Map();
  for (const row of rows) {
    const id = key(row);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(row);
  }
  return groups;
}

// V2 matches by identity, so a renamed expense remains one expense and
// independent purchases with the same name still count separately. V1 had
// no ids. Match its exact rows first (including repeated identical rows),
// then ask before merging any same-name or same-place differences.
function prepare(tools) {
  return withTripRows(personalTools, "readonly", rows => {
    const add = [], review = [], identify = [];
    let unchanged = 0;
    for (const name of personalTools) {
      const existing = rows[name], imported = tools[name];
      if (!imported.length) continue;
      const compare = (current,incoming) => {
        if (!current) add.push({name,incoming});
        else if (same(name,current,incoming)) {
          unchanged++;
          if (incoming.uid && !current.uid) identify.push({name,current,incoming,choice:"current"});
        }
        else review.push({name,current,incoming,choice:"current"});
      };
      // Even a v2 file may be restored into an unmodified v1 database.
      // Match identities first, then reconcile only the unidentified rows.
      // Reserve the original six starter identities even before the first
      // export. A renamed starter in the incoming file still owns that id.
      const byId = new Map(), remaining = new Set();
      for (const row of existing) {
        const id = existingIdentity(name,row);
        if (id) byId.set(id,row);
        if (!imported[0].uid || !id) remaining.add(row);
      }
      const exact = buckets(remaining,row => signature(name,row));
      const unmatched = [];
      for (const row of imported) {
        if (byId.has(row.uid)) { compare(byId.get(row.uid),row); continue; }
        if (!remaining.size) { compare(undefined,row); continue; }
        const match = exact.get(signature(name,row))?.pop();
        if (match) { remaining.delete(match); compare(match,row); }
        else unmatched.push(row);
      }
      const similar = buckets(remaining,groupKey);
      for (const row of unmatched) compare(similar.get(groupKey(row))?.pop(),row);
    }
    return {rows,add,review,identify,unchanged};
  });
}

function signature(name,row) {
  return JSON.stringify(Object.keys(schemas[name]).map(k => k === "checked" ? !!row[k] : row[k]));
}

async function commit(plan) {
  const result = await withTripRows(personalTools, "readwrite", (rows,tx) => {
    // Refuse stale approvals, even if an edit landed just before confirmation.
    for (const name of personalTools) {
      const old = plan.rows[name];
      if (old.length !== rows[name].length || old.some((row,i) => {
        const item = rows[name][i];
        return row.id !== item.id || row.uid !== item.uid || !same(name,row,item);
      })) return null;
    }
    const counts = {added:0,updated:0};
    for (const {name,incoming,current,choice} of [...plan.add,...plan.review,...plan.identify]) {
      const store = tx.objectStore(name);
      if (choice === "current") {
        if (incoming.uid && !current.uid) store.put({...current,uid:incoming.uid});
      } else if (choice === "backup") {
        store.put({...incoming,id:current.id,uid:incoming.uid || identity(name,current)});
        counts.updated++;
      } else {
        // A device from before v2 may still have a starter without an id.
        // When keeping both versions give the old copy a distinct identity.
        if (current && !current.uid && incoming.uid) {
          store.put({...current,uid:identity(name,{title:current.title})});
        }
        store.add({...incoming,uid:identity(name,incoming)});
        counts.added++;
      }
    }
    return counts;
  });
  if (result && (result.added || result.updated)) notifyTripChanges(personalTools,true);
  return result;
}

const text = (tag,label) => {
  const el = document.createElement(tag);
  el.textContent = label;
  return el;
};

function describe(name,row) {
  const el = document.createElement("div");
  const title = row.place ? places.find(p => p.id === row.place)?.name || "Saved stop" : row.title;
  const parts = [name === packing && isStarter(row) ? t(title) : title];
  if (row.date) parts.unshift(row.date);
  if (name === packing) parts.push(t(row.checked ? "Packed" : "Not packed"));
  if (name === budget) parts.push(t("Planned " + money(row.planned) + " · Spent " + money(row.actual)));
  if (row.venue) parts.push(row.venue);
  if (row.notes) parts.push(row.notes);
  el.translate = false;
  el.textContent = parts.join(" · ");
  if (row.photo) {
    const photo = document.createElement("img");
    photo.alt = title;
    photo.loading = "lazy";
    photo.src = row.photo;
    el.append(photo);
  }
  return el;
}

function preview(root,plan) {
  root.replaceChildren(text("p",`${plan.add.length} new · ${plan.unchanged} unchanged · ${plan.review.length} to review`));
  if (plan.add.length) {
    const added = document.createElement("details");
    added.append(text("summary", "Review new entries"));
    addPages(added,plan.add,({name,incoming}) => describe(name,incoming));
    root.append(added);
  }
  if (plan.review.length) {
    root.append(text("p","Choose which version to keep. Your current entries are selected."));
    addPages(root,plan.review,change => {
      const {name,current,incoming} = change;
      const article = document.createElement("article");
      const select = document.createElement("select");
      const label = text("label",name);
      select.add(new Option("Keep current", "current"));
      select.add(new Option("Use backup", "backup"));
      if (!incoming.uid || !current.uid) select.add(new Option("Keep both", "both"));
      select.onchange = () => { change.choice = select.value; };
      label.append(select);
      article.append(text("strong","Current"),describe(name,current),text("strong","Backup"),describe(name,incoming),label);
      return article;
    });
  }
}

function addPages(el,items,create) {
  const more = text("button","Show more");
  more.type = "button";
  let at = 0;
  more.onclick = () => {
    more.remove();
    for (const item of items.slice(at,at+10)) el.append(create(item));
    at += 10;
    if (at < items.length) el.append(more);
  };
  more.click();
}

export function mountDeviceBackup(root) {
  if (!root || root.dataset.mounted) return;
  root.dataset.mounted = "true";
  root.innerHTML = `<h3>Device backup</h3>
    <p>Keep a local copy of your saved places and trip entries.</p>
    <div class="trip-actions">
      <button class="secondary" data-export>Download backup</button>
      <button class="secondary" data-choose>Restore backup</button>
      <input type="file" accept=".json,application/json" hidden>
    </div>
    <p role="status"></p><div class="restore-preview"></div>
    <div class="trip-actions" data-approval hidden>
      <button class="primary" data-confirm>Merge backup</button>
      <button class="secondary" data-cancel>Cancel</button>
    </div>`;
  const get = selector => root.querySelector(selector);
  const status = get("[role=status]"), input = get("input"), confirm = get("[data-confirm]");
  const approval = get("[data-approval]"), summary = get(".restore-preview");
  let pending;
  window.addEventListener("malaga:before-update", event => {
    if (confirm.disabled || !approval.hidden) event.preventDefault();
  });
  const busy = state => root.querySelectorAll("button,input,select").forEach(el => { el.disabled = state; });
  const clear = () => {
    approval.hidden = true;
    pending = null;
    summary.replaceChildren();
    status.textContent = "";
    confirm.textContent = t("Merge backup");
  };
  get("[data-cancel]").onclick = () => {clear(); get("[data-choose]").focus();};
  get("[data-export]").onclick = async () => {
    clear();
    busy(true);
    try {
      const backup = {format,version:2,saved:[...readSaved()],tools:await exportTools()};
      readFileData(backup);
      const file = new Blob([JSON.stringify(backup)], {type:"application/json"});
      if (file.size > limit) throw Error("size");
      const url = URL.createObjectURL(file), link = document.createElement("a");
      link.href = url;
      link.download = "malaga-backup-" + new Date().toISOString().slice(0,10) + ".json";
      root.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url),60000);
      status.textContent = "Backup ready to save.";
    } catch (e) { status.textContent = e.message === "size" ? "This backup exceeds the 64 MB limit." : "Couldn’t read all your device data."; }
    finally { busy(false); }
  };
  async function showPreview(changed = false) {
    pending.plan = await prepare(pending.tools);
    preview(summary,pending.plan);
    approval.hidden = false;
    status.textContent = changed ? "Your trip changed. Review the updated preview." :
      `This backup contains ${pending.saved.length} saved places and ${pending.count} trip entries.`;
    status.scrollIntoView({block:"nearest"});
  }
  get("[data-choose]").onclick = () => input.click();
  input.onchange = async () => {
    clear();
    const file = input.files[0];
    if (!file) return;
    busy(true);
    try {
      if (file.size > limit) throw Error("size");
      pending = readFileData(JSON.parse(await file.text()));
      await showPreview();
    } catch {
      status.textContent = pending ? "Couldn’t read all your device data." : "Choose a valid Malaga o Samoa backup under 64 MB.";
    } finally { input.value = ""; busy(false); }
  };
  confirm.onclick = async () => {
    if (!pending) return;
    busy(true);
    try {
      pending.committed ??= await commit(pending.plan);
      if (!pending.committed) { await showPreview(true); return; }
      await changeSaved("merge", undefined, pending.saved);
      const {added,updated} = pending.committed;
      clear();
      status.textContent = updated ? `Saved places merged. Added ${added} trip entries. Updated ${updated}.` :
        `Saved places merged. Added ${added} trip entries.`;
    } catch {
      if (pending.committed) {
        status.textContent = "Trip entries merged. Retry to finish restoring Saved places.";
        summary.replaceChildren();
        confirm.textContent = t("Retry");
      } else status.textContent = "Couldn’t merge trip entries. Check device storage and retry.";
    } finally { busy(false); }
  };
}
