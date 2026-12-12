import {record, startDiagnostics} from "./diagnostics.js";
import {prepareWarmPulse, startLoader} from "./loader.js";
import {setupNavSounds} from "./nav-sounds.js";
import {setupRadio} from "./sou-radio.js";
import {installOfflineRecovery} from "./offline-health.js";

startDiagnostics();
const settings = document.querySelector("#settings-template").content;
const playback = setupRadio(document.querySelector(".sou-radio"), settings.querySelector("#radio-enabled"), prepareWarmPulse);
const guideReady = startLoader(playback);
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

if (import.meta.env.PROD && "serviceWorker" in navigator)
  window.addEventListener("load", () =>
    navigator.serviceWorker
      .register(import.meta.env.BASE_URL + "sw.js")
      .then(registration => {
        registration.installing?.addEventListener("statechange", ({target}) => {
          if (target.state === "installed") record("worker","install");
          if (target.state === "redundant") record("worker","install","failed",{fault:"worker"});
        });
      })
      .catch(() => record("worker","install","failed",{fault:"worker"})),
  );
installOfflineRecovery();
