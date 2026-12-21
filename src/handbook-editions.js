const storageKey = "malaga-handbook-edition";
let stylesheet;

function loadStyles() {
  if (stylesheet) return stylesheet;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = import.meta.env.BASE_URL + "assets/handbook/editions/styles.css";
  stylesheet = new Promise(resolve => {
    link.onload = resolve;
    link.onerror = () => {
      link.remove();
      stylesheet = undefined;
      resolve();
    };
  });
  document.head.append(link);
  return stylesheet;
}
const editions = [
  ["", "Original"],
  ["31", "Siapo Studio"],
  ["37", "Fale Forms"],
  ["47", "Fog & Fern"],
  ["56", "Reef Riso"],
  ["57", "Wild Crayon"],
];

let selected = "";
try { selected = localStorage.getItem(storageKey) || ""; } catch { /* Session only */ }

export function mountEditions(panel) {
  // Only Fog & Fern extends beyond the three illustrated topics.
  if (["Language", "Essentials", "Currency"].includes(panel.dataset.topic)) {
    if (selected === "47") {
      loadStyles();
      panel.dataset.edition = selected;
    }
    return;
  }
  const bar = document.createElement("div");
  bar.className = "edition-picker";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Handbook design");
  bar.setAttribute("translate", "no");
  const buttons = editions.map(([id, name]) => {
    const button = document.createElement("button");
    button.textContent = id || name;
    button.title = name;
    button.setAttribute("aria-label", id ? id + " " + name : name);
    button.onclick = async () => {
      const page = panel.parentElement;
      // Keep the same dish or event on screen even when the layout changes.
      const top = bar.getBoundingClientRect().bottom;
      const item = [...panel.querySelectorAll(".history-event, .food-list:not([inert]) button")]
        .find(el => el.getBoundingClientRect().bottom > top + 1);
      const align = item && page.scrollTop > 0;
      select(id);
      try { localStorage.setItem(storageKey, id); } catch { /* Session only */ }
      if (align) {
        await stylesheet;
        item.getBoundingClientRect();
        await document.fonts.ready;
        if (selected === id && item.isConnected) item.scrollIntoView({block:"start", behavior:"instant"});
      }
    };
    bar.append(button);
    return button;
  });
  function select(id) {
    selected = id;
    if (id) {
      loadStyles();
      panel.dataset.edition = id;
    }
    else delete panel.dataset.edition;
    buttons.forEach((button, i) => {
      const active = editions[i][0] === id;
      button.setAttribute("aria-pressed", active);
      button.textContent = active ? button.getAttribute("aria-label") : editions[i][0] || "Original";
    });
  }
  panel.before(bar);
  select(editions.some(([id]) => id === selected) ? selected : "");
}
