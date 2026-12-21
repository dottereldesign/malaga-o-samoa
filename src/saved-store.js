const key = "malaga-saved";
let writes = 0;
window.addEventListener("malaga:before-update", event => {
  if (writes) event.preventDefault();
});

// Keep the original storage format so existing libraries retain their order.
export function readSaved() {
  const ids = JSON.parse(localStorage.getItem(key) ?? "[]");
  if (!Array.isArray(ids) || ids.some(id => typeof id !== "string")) {
    throw new Error("Invalid saved library");
  }
  return new Set(ids);
}

// Older browsers without Web Locks serialize operations through the same
// IndexedDB object store in every tab. The actual write remains synchronous.
function withDatabaseLock(operation) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("malaga-saved-lock", 1);
    let blocked = false;
    open.onblocked = () => { blocked = true; reject(new Error("Saved storage is busy")); };
    open.onupgradeneeded = () => open.result.createObjectStore("lock");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      if (blocked) { db.close(); return; }
      let tx;
      try { tx = db.transaction("lock", "readwrite"); }
      catch (error) { db.close(); reject(error); return; }
      let result, error;
      tx.objectStore("lock").get(key).onsuccess = () => {
        try { result = operation(); }
        catch (reason) { error = reason; tx.abort(); }
      };
      tx.onabort = () => { db.close(); reject(error ?? tx.error); };
      tx.oncomplete = () => { db.close(); resolve(result); };
    };
  });
}

export async function changeSaved(action, id, order = []) {
  writes++;
  const start = performance.now();
  let outcome = "failed", fault;
  function commit() {
    let ids = readSaved();
    if (action === "save") ids.add(id);
    else if (action === "remove") ids.delete(id);
    else if (action === "merge") {
      for (const incoming of order) ids.add(incoming);
    } else if (action === "reorder" && ids.delete(id)) {
      // Move only the dragged item. Additions and removals made in another
      // tab survive even when they landed during a drag.
      const anchor = order.slice(order.indexOf(id) + 1).find(next => ids.has(next));
      const list = [...ids];
      list.splice(anchor === undefined ? list.length : list.indexOf(anchor), 0, id);
      ids = new Set(list);
    }
    localStorage.setItem(key, JSON.stringify([...ids]));
    return ids;
  }
  try {
    const result = navigator.locks
      ? await navigator.locks.request(key, commit)
      : await withDatabaseLock(commit);
    outcome = "ok";
    if (action === "merge") window.dispatchEvent(new Event("malaga:saved-merged"));
    return result;
  } catch (error) {
    fault = error?.name === "QuotaExceededError" ? "quota" : "storage";
    throw error;
  } finally {
    writes--;
    window.dispatchEvent(new CustomEvent("malaga:saved-result", {
      detail: { action, outcome, fault, durationMs: performance.now() - start },
    }));
  }
}
