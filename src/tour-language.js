import { setLanguage } from "./i18n.js";
import { setupStylePreview } from "./tour-style-preview.js";
import {setupLanguageHover} from "./language-hover.js";

const flagSizes = ["28px", "32px", "36px", "40px", "44px"];
const flagUrl = country => import.meta.env.BASE_URL + "assets/language-flags/circle-flags/" + country + ".svg";

// Visitor-market proxy: Samoa Bureau of Statistics, 2025 annual arrivals, Table 3.
// https://www.sbs.gov.ws/documents/social/International_Arrival_Statistics/2025/Annual_25.pdf#page=7
const languages = [
  ["en", "English", "nz", "Choose your language", "Next", "Back", "Finished"],
  ["sm", "Gagana Samoa", "ws", "Filifili lau gagana", "Sosoo", "Toe foʻi", "Maeʻa"],
  ["fj", "Na vosa vakaviti", "fj", "Digitaka na nomu vosa", "Tarava", "Lesu", "Sa oti"],
  ["hif", "Fiji Hindi", "fj", "Apan bhaasa chuno", "Aage", "Pichhe", "Poora bhais"],
  ["zh-Hans", "简体中文", "cn", "选择语言", "下一步", "返回", "完成"],
  ["de", "Deutsch", "de", "Sprache auswählen", "Weiter", "Zurück", "Fertig"],
  ["ja", "日本語", "jp", "言語を選択", "次へ", "戻る", "完了"],
  ["ko", "한국어", "kr", "언어 선택", "다음", "뒤로", "완료"],
  ["fr", "Français", "fr", "Choisissez votre langue", "Suivant", "Retour", "Terminé"],
  ["nl", "Nederlands", "nl", "Kies je taal", "Volgende", "Terug", "Klaar"],
].map(([code, name, flag, title, next, back, finish]) => ({code, name, flag, title, next, back, finish}));

export function setupLanguage(select) {
  const section = select.closest("#tour-language");
  const key = "malaga-preferred-language";
  const flag = select.parentElement.querySelector("img");
  setupStylePreview(section.querySelector(".tour-styles"), flagSizes, "malaga-language-flag-size",
    size => section.style.setProperty("--flag-size", size), "36px");
  for (const {code, name, flag} of languages) {
    const option = new Option(name, code);
    option.lang = code;
    option.style.setProperty("--flag", `url("${flagUrl(flag)}")`);
    select.add(option);
  }
  let preferred;
  try { preferred = localStorage.getItem(key); } catch {}
  select.value = languages.some(item => item.code === preferred) ? preferred : "en";
  const selected = () => languages[select.selectedIndex];
  const updateTrigger = "showPopover" in HTMLElement.prototype
    ? setupLanguagePopover(select) : null;
  function render() {
    const words = selected();
    setLanguage(words.code);
    flag.src = flagUrl(words.flag);
    select.setAttribute("aria-label", words.title);
    select.lang = words.code;
    updateTrigger?.(words);
  }
  select.addEventListener("change", () => {
    render();
    try { localStorage.setItem(key, select.value); } catch {}
  });
  render();
  return selected;
}

function setupLanguagePopover(select) {
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "language-trigger";
  trigger.setAttribute("translate", "no");
  const popup = document.createElement("div");
  popup.id = "language-options";
  popup.className = "language-popup";
  popup.popover = "auto";
  popup.setAttribute("role", "group");
  popup.setAttribute("translate", "no");
  select.after(trigger);
  select.parentElement.append(popup);
  select.hidden = true;
  trigger.popoverTargetElement = popup;
  trigger.setAttribute("aria-controls", popup.id);
  trigger.setAttribute("aria-expanded", "false");
  const choices = languages.map(({name, code, flag}, index) => {
    const choice = document.createElement("button");
    choice.type = "button";
    choice.lang = code;
    const img = new Image();
    img.src = flagUrl(flag);
    img.alt = "";
    const label = document.createElement("span");
    label.textContent = name;
    choice.append(img,label);
    choice.onclick = () => {
      select.selectedIndex = index;
      select.dispatchEvent(new Event("change",{bubbles:true}));
      popup.hidePopover();
      trigger.focus({preventScroll:true});
    };
    popup.append(choice);
    return choice;
  });
  setupLanguageHover(select.closest("#tour-language"), popup);
  function place() {
    const rect = trigger.getBoundingClientRect();
    popup.style.top = rect.bottom + 4 + "px";
    popup.style.left = rect.left + "px";
    popup.style.width = rect.width + "px";
    const viewport = window.visualViewport;
    const bottom = Math.min(document.getElementById("app").getBoundingClientRect().bottom,
      viewport ? viewport.offsetTop + viewport.height : innerHeight);
    const available = Math.max(0, bottom - rect.bottom - 12);
    popup.style.maxHeight = available + "px";
    const flagHeight = select.parentElement.querySelector(".language-flag").offsetHeight;
    popup.classList.toggle("two-columns", available < choices.length * Math.max(44, flagHeight + 8) + 10);
  }
  popup.addEventListener("beforetoggle", event => {
    const open = event.newState === "open";
    trigger.setAttribute("aria-expanded", String(open));
    if (open) {
      place();
      window.addEventListener("resize", place);
      window.visualViewport?.addEventListener("resize", place);
    } else {
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
    }
  });
  popup.addEventListener("toggle", () => {
    if (popup.matches(":popover-open")) choices[select.selectedIndex].focus();
  });
  popup.addEventListener("focusout", event => {
    if (event.relatedTarget && event.relatedTarget !== trigger && !popup.contains(event.relatedTarget)) popup.hidePopover();
  });
  popup.addEventListener("keydown", event => {
    const index = choices.indexOf(document.activeElement);
    const across = popup.classList.contains("two-columns") ? Math.ceil(choices.length / 2) : 0;
    const target = {
      ArrowRight: across && index + across < choices.length ? index + across : undefined,
      ArrowLeft: across && index >= across ? index - across : undefined,
      ArrowDown: Math.min(index + 1, choices.length - 1),
      ArrowUp: Math.max(0, index - 1),
      Home: 0, End: choices.length - 1,
    }[event.key];
    if (target === undefined) {
      if (event.key.length === 1 && event.key.trim() && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const ordered = choices.slice(index + 1).concat(choices.slice(0, index + 1));
        ordered.find(choice => choice.textContent.toLowerCase().startsWith(event.key.toLowerCase()))?.focus();
      }
      return;
    }
    event.preventDefault();
    choices[target].focus();
  });
  return words => {
    trigger.textContent = words.name;
    trigger.lang = words.code;
    trigger.setAttribute("aria-label", words.title + " · " + words.name);
    popup.setAttribute("aria-label", words.title);
    choices.forEach((choice,index) => choice.setAttribute("aria-pressed",String(index === select.selectedIndex)));
  };
}
