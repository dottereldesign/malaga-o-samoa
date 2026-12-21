import { normalizeSearch } from "./guide-rules.js";
import { icon } from "./icons.js";
import { t } from "./i18n.js";
const tourism = ["Samoa Tourism · Language", "https://www.samoa.travel/discover/our-culture/language/"];
const lessons = ["Peace Corps · Samoan language lessons", "https://fsi-languages.yojik.eu/languages/PeaceCorps/Samoan/ED402740.pdf"];
const textbook = ["Say it in Samoan · Australian National University", "https://openresearch-repository.anu.edu.au/server/api/core/bitstreams/49e6fe56-dcc9-4d54-81ce-3a73db2ce6ce/content"];
export const coconutOrder = ["A young coconut, please.", "Se niu, faʻamolemole."];
const phraseGroups = [
  ["Greetings & courtesy", tourism, [
    ["Hello (warm greeting)", "Tālofa lava."], ["Hello", "Tālofa."], ["Hi (informal)", "Mālō."],
    ["How are you?", "O ā mai ʻoe?"], ["I’m well, thanks.", "Manuia, faʻafetai."],
    ["Please", "Faʻamolemole."], ["Thank you", "Faʻafetai."], ["Thank you very much", "Faʻafetai tele lava."],
    ["Excuse me (passing in front of someone)", "Tulou."], ["Sorry", "Faʻamalie atu."],
    ["Yes", "Ioe."], ["No", "Leai."], ["No, thank you.", "Leai, faʻafetai."],
    ["Goodbye", "Tōfā."], ["See you tomorrow.", "Feiloaʻi taeao."], ["Have a good day.", "Manuia le aso."],
  ]],
  ["Introductions & understanding", lessons, [
    ["What is your name?", "O ai lou igoa?"], ["My name is …", "O loʻu igoa o …"],
    ["Where are you from?", "O fea e te sau ai?"], ["I’m from New Zealand.", "Ou te sau mai Niu Sila."],
    ["I’m learning Samoan.", "O loo ou aʻoaʻoina le gagana Samoa."],
    ["I don’t understand.", "Ou te lē malamalama."], ["I understand.", "Ua ou malamalama."],
    ["I don’t know.", "Ou te lē iloa."], ["Please say that again.", "Toe fai mai, faʻamolemole."],
    ["Please speak slowly.", "Tautala lemū, faʻamolemole."], ["What does this word mean?", "O le ā le uiga o lenei upu?"],
    ["How do you say this in Samoan?", "E faapefea ona fai lenei mea i le gagana Samoa?"],
  ]],
  ["Ordering food & drinks", ["Samoan Language Resources · Mealtimes", "https://samoan.ws/phases-meals"], [
    ["A cup of water, please.", "Se ipu vai, faʻamolemole."], ["A cup of coffee, please.", "Se ipu kofe, faʻamolemole."],
    ["A cup of tea, please.", "Se ipu tī, faʻamolemole."], ["Two cups of water, please.", "Ni ipu vai se lua, faʻamolemole."],
    coconutOrder, ["Some taro, please.", "Se talo, faʻamolemole."], ["Some fish, please.", "Se iʻa, faʻamolemole."],
    ["Do you have palusami?", "E iai se palusami?"], ["Do you have any fruit?", "E iai ni fualaʻau ʻaina?"],
    ["I’d like to eat.", "Ou te fia ʻai."], ["I’d like some water to drink.", "Ou te fia inu vai."],
    ["Another cup, please.", "Se isi ipu, faʻamolemole."], ["A spoon, please.", "Se sipuni, faʻamolemole."],
    ["A fork, please.", "Se tui, faʻamolemole."], ["That’s enough, thank you.", "Ua lava lenā, faʻafetai."],
    ["The food is delicious.", "E manaia le meaʻai."], ["Thank you for the meal.", "Faʻafetai mo le taumafataga."],
  ]],
  ["At a shop or market", textbook, [
    ["How much is this?", "E fia le tau o lenei mea?"], ["How much is the bread?", "E fia le tau o le falaoa?"],
    ["How much is one coconut?", "E fia le tau o le popo e tasi?"], ["I’d like to buy this.", "Ou te fia faʻatau le mea lenei."],
    ["Do you have bananas?", "E iai ni faʻi?"], ["Do you have eggs?", "E iai ni fuāmoa?"],
    ["One bag, please.", "Se taga e tasi, faʻamolemole."], ["Two bottles of water, please.", "Ni fagu vai se lua, faʻamolemole."],
    ["Can I pay by card?", "E mafai ona ou totogi i le kāti?"], ["Where is the market?", "O fea le maketi?"],
    ["Where is the shop?", "O fea le faleoloa?"], ["Where is the bank?", "O fea le faletupe?"],
  ]],
  ["Directions & transport", textbook, [
    ["Where is the bus stop?", "O fea le nofoaga e tū ai le pasi?"], ["Does this bus go to Apia?", "E alu lenei pasi i Apia?"],
    ["I’d like to go to the wharf.", "Ou te fia alu i le uafu."], ["Where is the airport?", "O fea le malaevaʻalele?"],
    ["Where is the beach?", "O fea le matafaga?"], ["Which way is the village?", "O fea le auala i le nuʻu?"],
    ["Is it far?", "E mamao?"], ["Can I walk there?", "E mafai ona ou savali i ai?"],
    ["Go straight ahead.", "Alu saʻo i luma."], ["Turn left here.", "Afe i le agavale i inei."],
    ["Turn right here.", "Afe i le taumatau i inei."], ["Please stop here.", "Faʻatū i inei, faʻamolemole."],
    ["How much is the fare?", "E fia le pasese?"], ["What time does the bus leave?", "O le ā le taimi e alu ai le pasi?"],
  ]],
  ["At your stay & asking permission", lessons, [
    ["Where is the toilet?", "O fea le faleuila?"], ["Where is the bathroom?", "O fea le faletaʻele?"],
    ["Is there a room available?", "E iai se potu avanoa?"], ["How much for one night?", "E fia le tau mo le pō e tasi?"],
    ["A towel, please.", "Se solo, faʻamolemole."], ["Can I come in?", "E mafai ona ou sau i totonu?"],
    ["May I sit here?", "E mafai ona ou nofo i inei?"], ["May I take a photo?", "E mafai ona ou puʻeina se ata?"],
    ["May I swim here?", "E mafai ona ou ʻauʻau i inei?"], ["What time is breakfast?", "O le ā le taimi o le ʻaiga o le taeao?"],
    ["Thank you for your help.", "Faʻafetai mo lau fesoasoani."],
  ]],
  ["Asking for help", lessons, [
    ["Help!", "Fesoasoani mai!"], ["Can you help me?", "E mafai ona e fesoasoani mai?"],
    ["I’m lost.", "Ua ou leiloa."], ["Where is the hospital?", "O fea le falemaʻi?"],
    ["I need a doctor.", "Ou te manaʻomia se fomaʻi."], ["Please call the police.", "Valaʻau leoleo, faʻamolemole."],
    ["Please call an ambulance.", "Valaʻau se taavale a le falemaʻi, faʻamolemole."],
  ]],
  ["Numbers, prices & time", textbook, [
    ["One", "Tasi"], ["Two", "Lua"], ["Three", "Tolu"], ["Four", "Fā"], ["Five", "Lima"], ["Six", "Ono"],
    ["Seven", "Fitu"], ["Eight", "Valu"], ["Nine", "Iva"], ["Ten", "Sefulu"], ["Twenty", "Luasefulu"],
    ["Five tālā", "Lima tālā"], ["Ten tālā", "Sefulu tālā"], ["What time is it?", "O le ā le taimi?"],
    ["Today", "O le asō"], ["Tomorrow", "Taeao"], ["Tonight", "Nanei"], ["Yesterday", "Ananafi"],
  ]],
];
export const phraseSources = [...new Map(phraseGroups.map(([, source]) => [source[1], source])).values()];


export function showPhrasebook(panel, greeting) {
  panel.innerHTML = `<section class="phrase-practice" aria-label="Everyday Samoan">
    <div class="phrase-set">
      <label><span></span>${icon("down",18)}<select aria-label="Everyday Samoan">${phraseGroups.map(([name],i) =>
        `<option value="${i}">${name}</option>`).join("")}</select></label>
    </div>
    <div class="phrase-pair" aria-live="polite" aria-atomic="true">
      <h2 lang="sm" translate="no"></h2><p></p>
    </div>
    <img alt="" src="${import.meta.env.BASE_URL}assets/handbook/wave.webp" width="580" height="223">
    <div class="phrase-turn">
      <button aria-label="Previous phrase">${icon("prev",23)}</button>
      <button class="phrase-reveal"></button>
      <button aria-label="Next phrase">${icon("next",23)}</button>
    </div>
    <small translate="no"></small>
  </section>
  <div class="guide-tool phrase-library">
    <label>${icon("search",22)}<span class="visually-hidden">Find a phrase</span><input type="search" placeholder="Try water, bus or faʻafetai"></label>
    <div class="phrase-groups"></div>
    <aside>${greeting}<p>A line over a vowel means to hold it longer. The ʻ marks a brief catch in the voice. Say <span lang="sm">g</span> like the “ng” in “sing”.</p></aside>
  </div>`;
  const search = panel.querySelector("input"), results = panel.querySelector(".phrase-groups");
  const practice = panel.querySelector(".phrase-practice"), select = practice.querySelector("select");
  const phrase = practice.querySelector("h2"), meaning = practice.querySelector("p");
  const [previous, reveal, next] = practice.querySelectorAll("button");
  let index = 0, concealed = false;
  function showPair() {
    const [name,,entries] = phraseGroups[select.value];
    const [en, sm] = entries[index];
    practice.querySelector("label span").textContent = name;
    const words = sm.replace(/\.$/, "").split(" ");
    const last = document.createElement("span");
    last.textContent = words.pop();
    phrase.replaceChildren(words.length ? words.join(" ") + " " : "", last);
    phrase.style.setProperty("--phrase-size", sm.length <= 13 ? "15.3cqw" : sm.length <= 28 ? "9.5cqw" : "7.6cqw");
    meaning.textContent = en === "Hello (warm greeting)" ? "Hello" : en;
    meaning.hidden = concealed;
    reveal.innerHTML = concealed ? icon("eye") + "<span>Show meaning</span>" : icon("eyeOff") + "<span>Hide meaning</span>";
    practice.querySelector("small").textContent = `${index + 1} / ${entries.length}`;
  }
  function turn(step) {
    const {length} = phraseGroups[select.value][2];
    index = (index + step + length) % length;
    showPair();
  }
  previous.onclick = () => turn(-1);
  next.onclick = () => turn(1);
  reveal.onclick = () => { concealed = !concealed; showPair(); };
  select.onchange = () => { index = 0; showPair(); };
  showPair();

  let indexLanguage, terms;
  function draw() {
    if (indexLanguage !== document.documentElement.lang) {
      indexLanguage = document.documentElement.lang;
      terms = phraseGroups.map(([name, , entries]) => entries.map(pair =>
        normalizeSearch([name, t(name), t(pair[0]), ...pair].join(" "))));
    }
    const q = normalizeSearch(search.value);
    practice.hidden = Boolean(q);
    panel.querySelector("aside").hidden = Boolean(q);
    results.innerHTML = phraseGroups.map(([name, , entries], i) => {
      const matches = entries.map(([en,sm], n) => !terms[i][n].includes(q) ? "" :
        `<div><dt><button data-group="${i}" data-entry="${n}">${en}${icon("chevronRight",18)}</button></dt><dd lang="sm">${sm}</dd></div>`).filter(Boolean);
      if (!matches.length) return "";
      return `<details ${q || i === Number(select.value) ? "open" : ""}><summary>${name} <small>${matches.length}</small>${icon("down",18)}</summary>
        <dl>${matches.join("")}</dl></details>`;
    }).join("") || "<p>No matching phrases. Try a shorter word.</p>";
  }
  results.onclick = event => {
    const choice = event.target.closest("[data-entry]");
    if (!choice) return;
    select.value = choice.dataset.group;
    index = Number(choice.dataset.entry);
    concealed = false;
    search.value = "";
    showPair();
    draw();
    panel.parentElement.scrollTop = 0;
    reveal.focus({preventScroll:true});
  };
  search.oninput = () => {
    draw();
    if (practice.hidden) panel.parentElement.scrollTop = 0;
    else search.scrollIntoView({block:"nearest"});
  };
  draw();
}
