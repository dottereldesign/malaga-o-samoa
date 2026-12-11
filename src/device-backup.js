import {openDatabase, personalTools} from "./trip-tools.js";
import {readSaved, changeSaved} from "./saved-store.js";

const format = "malaga-device-backup";
const limit = 64 * 1024 * 1024;
const schemas = {
  "Packing List": {title:"title", checked:"flag"},
  "Trip Planner": {date:"day", place:"place"},
  "Trip Budget": {title:"title", planned:"amount", actual:"amount"},
  "Events Calendar": {date:"day", title:"title", venue:"venue"},
  "Travel Journal": {date:"day", title:"title", notes:"notes", photo:"photo"},
};
const short = (v, max) => typeof v === "string" && v.length <= max;
const valid = {
  title: v => short(v,120) && !!v.trim(),
  place: v => short(v,500) && !!v.trim(),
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
  if (value?.format !== format || value.version !== 1 || !Array.isArray(value.saved) ||
      value.saved.length > 20000 || !value.saved.every(valid.place)) throw Error("Invalid backup.");
  let count = 0;
  const tools = {};
  for (const name of personalTools) {
    const rows = value.tools?.[name];
    if (!Array.isArray(rows) || (count += rows.length) > 50000) throw Error("Invalid backup.");
    tools[name] = rows.map(row => clean(name,row));
  }
  return {tools, saved:[...new Set(value.saved)], count};
}

// Read and merge within one transaction so a concurrent tab cannot lose an entry.
async function tripRecords(imported) {
  const database = await openDatabase(!imported);
  return new Promise((resolve, reject) => {
    const tx = database.transaction(personalTools, imported ? "readwrite" : "readonly");
    const result = {};
    let added = 0, failure;
    for (const name of personalTools) {
      const store = tx.objectStore(name);
      const read = store.getAll();
      read.onsuccess = () => {
        try {
          result[name] = read.result.map(row => clean(name,row));
          if (!imported) return;
          const remaining = new Map();
          const signature = row => JSON.stringify({...row, ...(name === "Packing List" ? {checked: !!row.checked} : {})});
          for (const row of result[name]) {
            const key = signature(row);
            remaining.set(key, (remaining.get(key) || 0) + 1);
          }
          for (const row of imported[name]) {
            const key = signature(row), matches = remaining.get(key) || 0;
            if (matches) remaining.set(key, matches - 1);
            else { store.add(row); added++; }
          }
        } catch (err) { failure = err; tx.abort(); }
      };
    }
    tx.oncomplete = () => resolve(imported ? added : result);
    tx.onabort = () => reject(failure || tx.error);
  });
}

export function mountDeviceBackup(root) {
  if (!root || root.dataset.mounted) return;
  root.dataset.mounted = "true";
  root.innerHTML = '<h3>Device backup</h3><p>Keep a local copy of Saved places and trip tools, including journal photos.</p><div class="trip-actions"><button class="secondary" data-export>Download backup</button><button class="secondary" data-choose>Restore backup</button><input type="file" accept=".json,application/json" hidden><button class="primary" data-confirm hidden>Merge backup</button></div><p role="status"></p>';
  const get = selector => root.querySelector(selector);
  const status = get("[role=status]"), input = get("input"), confirm = get("[data-confirm]");
  let pending;
  const busy = state => root.querySelectorAll("button,input").forEach(el => { el.disabled = state; });
  get("[data-export]").onclick = async () => {
    busy(true);
    try {
      const backup = {format,version:1,saved:[...readSaved()],tools:await tripRecords()};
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
  get("[data-choose]").onclick = () => input.click();
  input.onchange = async () => {
    pending = null; confirm.hidden = true;
    const file = input.files[0];
    if (!file) return;
    busy(true);
    try {
      if (file.size > limit) throw Error("size");
      pending = readFileData(JSON.parse(await file.text()));
      status.textContent = `This backup contains ${pending.saved.length} saved places and ${pending.count} trip entries. Merge to keep existing records and add missing entries.`;
      confirm.hidden = false;
    } catch { status.textContent = "Choose a valid Malaga o Samoa backup under 64 MB."; }
    finally { input.value = ""; busy(false); }
  };
  confirm.onclick = async () => {
    if (!pending) return;
    busy(true);
    let merged = false;
    try {
      const added = await tripRecords(pending.tools);
      merged = true;
      await changeSaved("merge", undefined, pending.saved);
      status.textContent = `Saved places merged. Added ${added} trip entries.`;
      confirm.hidden = true; pending = null;
    } catch { status.textContent = merged ? "Trip entries merged. Retry to finish restoring Saved places." : "Couldn’t merge trip entries. Check device storage and retry."; }
    finally { busy(false); }
  };
}
