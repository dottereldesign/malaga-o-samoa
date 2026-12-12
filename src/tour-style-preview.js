import { icon } from "./icons.js";
import { readPreference, writePreference } from "./preferences.js";

export function setupStylePreview(controls, choices, key, apply) {
  let index = Math.max(0, choices.indexOf(readPreference(key)));
  function render() {
    apply(choices[index]);
    controls.querySelector("output").textContent = `${index + 1}/${choices.length} · ${choices[index]}`;
  }
  for (const button of controls.querySelectorAll("button")) {
    const step = Number(button.dataset.step);
    button.disabled = choices.length === 1;
    button.innerHTML = icon(step < 0 ? "prev" : "next", 16);
    button.onclick = () => {
      index = (index + step + choices.length) % choices.length;
      writePreference(key, choices[index]);
      render();
    };
  }
  render();
}
