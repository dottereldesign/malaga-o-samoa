import { icon } from "./icons.js";
import "./membership.css";
import { membershipFeatures } from "./guide-rules.js";

const free = ["Offline island maps", "Stories & visitor tips", "Saved stops", "Handbook & phrases", "Travel & stays directory"];
const extras = membershipFeatures.map(feature => feature.benefit);
const designs = [
  ["club", "Club card", "matrix"], ["editions", "Two editions", "columns"],
  ["ticket", "Boarding pass", "columns"], ["gallery", "Sketch gallery", "matrix"],
  ["lagoon", "Lagoon", "columns"], ["gazette", "Gazette", "matrix"],
  ["night", "Southern sky", "matrix"], ["field", "Field notes", "columns"],
  ["seal", "Embossed seal", "columns"], ["invitation", "Invitation", "matrix"],
];
const jewel = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" aria-hidden="true"><path d="M2 9 7 4h10l5 5-10 12Z M2 9h20M7 4l5 17 5-17"/></svg>';

function mark(included) {
  return `<span class="plan-mark ${included ? "included" : "excluded"}">${icon(included ? "check" : "close", 15)}<span class="visually-hidden">${included ? "Included" : "Not included"}</span></span>`;
}
const matrix = `<table class="plan-matrix" aria-label="Guide features by plan">
  <thead><tr><th scope="col">Features</th><th scope="col">Free</th><th scope="col">Membership</th></tr></thead>
  <tbody>${[...free, ...extras].map((item, i) => `<tr><th scope="row">${item}</th><td>${mark(i < free.length)}</td><td>${mark(true)}</td></tr>`).join("")}</tbody></table>`;
function featureList(title, items) {
  return `<section><h3>${title}</h3><ul>${items.map(item => `<li>${icon("check", 14)}${item}</li>`).join("")}</ul></section>`;
}
const columns = `<div class="plan-columns">${featureList("Free", free)}${featureList("Membership adds", extras)}</div>`;

export function setupMembership(panel) {
  const key = "malaga-membership-design";
  let index = 0;
  try { index = Math.max(0, designs.findIndex(([id]) => id === localStorage.getItem(key))); } catch {}
  panel.innerHTML = `<div class="plan-selector" role="group" aria-label="Membership design">
    <button type="button" data-plan-step="-1" aria-label="Previous membership design">${icon("prev", 16)}</button>
    <select aria-label="Choose membership design">${designs.map(([id,name], i) => `<option value="${id}">${i + 1}/${designs.length} · ${name}</option>`).join("")}</select>
    <button type="button" data-plan-step="1" aria-label="Next membership design">${icon("next", 16)}</button></div>
    <div class="plan-cover"><h2 tabindex="-1">Membership</h2><p class="offer-price"><strong>$4.95</strong> / month<span class="plan-preview">Preview</span></p>
      <button type="button" class="plan-upgrade" data-tour-upgrade>${jewel} Upgrade ${icon("next", 15)}</button></div>
    <div class="plan-details"></div>`;
  const select = panel.querySelector("select");
  const details = panel.querySelector(".plan-details");
  function selectDesign(i, remember) {
    index = (i + designs.length) % designs.length;
    const [id, , layout] = designs[index];
    panel.dataset.plan = select.value = id;
    details.innerHTML = layout === "matrix" ? matrix : columns;
    if (remember) {
      try { localStorage.setItem(key, id); } catch {}
    }
  }
  select.onchange = () => selectDesign(select.selectedIndex, true);
  panel.querySelector(".plan-selector").onclick = event => {
    const button = event.target.closest("[data-plan-step]");
    if (button) selectDesign(index + Number(button.dataset.planStep), true);
  };
  selectDesign(index, false);
}
