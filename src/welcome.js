import {record, startDiagnostics} from "./diagnostics.js";
import {startLoader} from "./loader.js";
import {setupNavSounds} from "./nav-sounds.js";
import {setupRadio} from "./sou-radio.js";
import {installOfflineRecovery} from "./offline-health.js";
import {readPreference, writePreference} from "./preferences.js";

startDiagnostics();
const settings = document.querySelector("#settings-template").content;
// Keep the design workbench available on local previews. Public visitors can
// explicitly bring it back without changing their saved appearance choices.
const preview = settings.querySelector("#design-preview");
const choice = readPreference("malaga-design-preview");
preview.checked = choice == null ? ["localhost","127.0.0.1","[::1]"].includes(location.hostname) : choice === "on";
function showDesignControls() {
  document.documentElement.toggleAttribute("data-visitor", !preview.checked);
}
showDesignControls();
preview.onchange = () => {
  writePreference("malaga-design-preview", preview.checked ? "on" : "off");
  showDesignControls();
  window.dispatchEvent(new Event("malaga:design-preview"));
};
const prepareRadio = setupRadio(document.querySelector(".sou-radio"), settings.querySelector("#radio-enabled"));
const guideReady = startLoader(prepareRadio, settings.querySelector("#replay-onboarding"));
const characterButton = document.querySelector("#open-character-sheet");
characterButton.addEventListener("click", async () => {
  try {
    const {openCharacterSheet} = await import("./character-sheet.js");
    document.querySelector("#character-load-status")?.remove();
    if (characterButton.isConnected && !characterButton.closest("[inert]")) openCharacterSheet(characterButton);
  } catch {
    if (!characterButton.isConnected || document.querySelector("#character-load-status")) return;
    const status = document.createElement("p");
    status.id = "character-load-status";
    status.setAttribute("role", "status");
    status.textContent = "The character sheet couldn’t load. Tap CS to retry when connected.";
    characterButton.after(status);
  }
});
setupNavSounds(settings.querySelector("#nav-sound"));

// Attach the tap and audio handlers before parsing the rest of the guide.
async function loadGuide() {
  try {
    await import("./main.js");
    guideReady();
  } catch {
    record("boot", "resource", "failed", {fault:"asset"});
    const loader = document.querySelector("#portrait-loader");
    const retry = document.createElement("button");
    retry.className = "primary guide-reload";
    retry.textContent = "Reload guide";
    retry.onclick = () => location.reload();
    loader.append(retry);
  }
}
if ("requestIdleCallback" in window) requestIdleCallback(loadGuide, {timeout:250});
else setTimeout(loadGuide, 0);

if (import.meta.env.PROD) installOfflineRecovery(settings.querySelector(".settings-content"));
