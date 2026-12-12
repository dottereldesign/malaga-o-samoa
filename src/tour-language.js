import { setLanguage } from "./i18n.js";
import { icon } from "./icons.js";
import { readPreference, writePreference } from "./preferences.js";

const pickerStyles = ["Outline", "Underline", "Pill", "Inset", "Split", "Ink", "Editorial", "Lift", "Rail", "Compact"];

function setupStylePreview(section) {
  const key = "malaga-language-picker-style";
  const controls = section.querySelector(".language-styles");
  let index = Math.max(0, pickerStyles.indexOf(readPreference(key)));
  function render() {
    section.dataset.pickerStyle = pickerStyles[index].toLowerCase();
    controls.querySelector("output").textContent = `${index + 1}/${pickerStyles.length} · ${pickerStyles[index]}`;
  }
  for (const button of controls.querySelectorAll("button")) {
    const step = Number(button.dataset.step);
    button.innerHTML = icon(step < 0 ? "prev" : "next", 16);
    button.onclick = () => {
      index = (index + step + pickerStyles.length) % pickerStyles.length;
      writePreference(key, pickerStyles[index]);
      render();
    };
  }
  render();
}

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
  setupStylePreview(select.closest("#tour-language"));
  const key = "malaga-preferred-language";
  const flag = select.parentElement.querySelector("img");
  function flagUrl(country) {
    const directory = ["nz", "ws"].includes(country) ? "currency" : "languages";
    return import.meta.env.BASE_URL + "assets/" + directory + "/" + country + ".svg";
  }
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
  function render() {
    const words = selected();
    setLanguage(words.code);
    flag.src = flagUrl(words.flag);
    select.setAttribute("aria-label", words.title);
    select.lang = words.code;
  }
  select.addEventListener("change", () => {
    render();
    try { localStorage.setItem(key, select.value); } catch {}
  });
  render();
  return selected;
}
