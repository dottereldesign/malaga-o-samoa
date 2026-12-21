import {atTime, care, egg, validPet} from "./pet.js";

export const petKey = "malaga-lillaumei-v1";
let temporary, checkedSession;
function keepForTab(pet) {
  temporary=pet;
  // A quota error, private browsing or a damaged long-term save should
  // never require deleting the old save to keep playing in this tab.
  try { sessionStorage.setItem(petKey,JSON.stringify(pet)); }
  catch { /* Memory still carries the pet between pages of this guide. */ }
  return pet;
}
function read(at) {
  if (!checkedSession) {
    checkedSession=true;
    try {
      const session=JSON.parse(sessionStorage.getItem(petKey));
      if (validPet(session)) temporary=session;
    } catch { /* Session storage can be disabled separately. */ }
  }
  if (temporary) return temporary;
  try {
    const raw = localStorage.getItem(petKey);
    if (raw === null) return egg(at);
    const pet = JSON.parse(raw);
    if (validPet(pet)) return pet;
  } catch { /* A private tab may disallow local storage. */ }
  // Leave damaged or newer data intact. Keep playing for this session.
  return keepForTab(egg(at));
}
export function loadPet(at = Date.now()) {
  return {pet:atTime(read(at),at), transient:!!temporary};
}

export async function saveAction(action, choice, expectedStage) {
  const update = () => {
    const at = Date.now();
    const current = read(at);
    const change = current.stage === expectedStage && care(current, action, at, choice);
    if (!change) return {...loadPet(at), stale:true};
    if (!temporary) {
      try { localStorage.setItem(petKey, JSON.stringify(change.pet)); }
      catch { keepForTab(change.pet); }
    } else keepForTab(change.pet);
    return {...change, transient:!!temporary};
  };
  // Read and change the latest pet inside a cross-tab lock where available.
  if (!temporary && navigator.locks) {
    try { return await navigator.locks.request(petKey,update); }
    catch (error) { if (error.name !== "SecurityError") throw error; }
  }
  return update();
}
