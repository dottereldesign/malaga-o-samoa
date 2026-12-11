import {span} from "./diagnostics.js";
const catalogs = import.meta.glob("./locales/*.json", { import: "default" });
const attributes = ["aria-label", "aria-description", "alt", "title", "placeholder"];
const exclude = "script, style, textarea, [translate=no], #preferred-language, [lang=sm]:is(dd,span)";
const originals = new WeakMap();
let language = "en";
let messages = {};
let catalogVersion = 0;
let patterns = [];
let observer;

export function locale() { return language === "en" ? "en-NZ" : language; }

function template(key) {
  const fields = [];
  const source = key.split(/(\{\d+\})/).map(part => {
    if (/^\{\d+\}$/.test(part)) {
      fields.push(part);
      return "(.*?)";
    }
    return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }).join("");
  return { key, fields, regex: new RegExp("^" + source + "$") };
}

export function t(input) {
  if (!input || language === "en") return input;
  const key = input.trim().replace(/\s+/g, " ");
  let value = Object.hasOwn(messages, key) ? messages[key] : null;
  if (!value && /[a-zA-Z]/.test(key)) {
    for (const { key: format, fields, regex } of patterns) {
      const match = regex.exec(key);
      if (!match) continue;
      value = messages[format].replace(/\{\d+\}/g, field => {
        const arg = match[fields.indexOf(field) + 1];
        if (format === "Photo from {1}") return arg;
        if (arg.startsWith(" · ")) return " · " + (messages[arg.slice(3)] ?? arg.slice(3));
        return Object.hasOwn(messages, arg) ? messages[arg] : arg;
      });
      break;
    }
    if (!value && key.includes(" · ")) value = key.split(" · ").map(part => messages[part] ?? part).join(" · ");
  }
  return value ? input.replace(/\S[\s\S]*\S|\S/, () => value) : input;
}

function localize(node, name) {
  const value = name ? node.getAttribute(name) : node.data;
  if (!value?.trim()) return;
  let state = originals.get(node);
  const cached = state?.get(name);
  if (cached?.result === value && cached.version === catalogVersion) return;
  const source = cached?.result === value ? cached.source : value;
  const result = t(source);
  if (result === value && !cached) return;
  if (!state) originals.set(node, state = new Map());
  state.set(name, { source, result, version:catalogVersion });
  if (result !== value) {
    if (name) node.setAttribute(name, result);
    else node.data = result;
  }
}

function visit(node) {
  if (node.nodeType === Node.TEXT_NODE) return localize(node);
  if (node.nodeType !== Node.ELEMENT_NODE || node.matches(exclude)) return;
  if (node.tagName === "OPTION" && !node.hasAttribute("value")) node.value = node.text;
  for (const name of attributes) if (node.hasAttribute(name)) localize(node, name);
  for (const child of node.childNodes) visit(child);
}

export async function setLanguage(code) {
  if (language === "en" && code === "en") return;
  const end = span("onboarding","language");
  language = code;
  const load = catalogs["./locales/" + code + ".json"];
  const catalog = load ? await load() : {};
  if (language !== code) { end("cancelled"); return; }
  messages = catalog;
  catalogVersion++;
  document.documentElement.lang = code;
  patterns = Object.keys(messages).filter(key => /\{\d+\}/.test(key)).map(template);
  observer?.disconnect();
  visit(document.querySelector("title"));
  visit(document.body);
  end();
  if (code === "en") return;
  observer ??= new MutationObserver(records => {
    for (const record of records) {
      const owner = record.target.nodeType === Node.TEXT_NODE ? record.target.parentElement : record.target;
      if (!owner?.isConnected || owner.closest(exclude)) continue;
      if (record.type === "attributes") localize(record.target, record.attributeName);
      else if (record.type === "characterData") localize(record.target);
      else for (const node of record.addedNodes) if (node.isConnected) visit(node);
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: attributes });
}
