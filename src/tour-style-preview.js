import { icon } from "./icons.js";
import { readPreference, writePreference } from "./preferences.js";

export function setupStylePreview(controls, choices, key, apply, initial = choices[0]) {
  let index = choices.indexOf(readPreference(key));
  if (index < 0) index = choices.indexOf(initial);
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
