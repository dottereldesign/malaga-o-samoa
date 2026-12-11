import { createElement, Play, Pause } from "lucide";
import { icon } from "./icons.js";
import "./sou-radio.css";

const tracks = [{
  title: "Sāmoa Tūlaʻi",
  src: "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a6/Samoa_Tula%CA%BBi.ogg/Samoa_Tula%CA%BBi.ogg.mp3",
}];

export function setupRadio(player, enabled) {
  const audio = new Audio();
  audio.preload = "none";
  const play = player.querySelector(".radio-play");
  const status = player.querySelector(".radio-status");
  const counter = player.querySelector("output");
  let index = 0;
  let look = Number(localStorage.getItem("sou-radio-look"));
  if (!Number.isInteger(look) || look < 1 || look > 10) look = 1;
  enabled.checked = localStorage.getItem("sou-radio-enabled") !== "off";

  function renderLook() {
    player.dataset.look = look;
    counter.textContent = look + " / 10";
  }
  for (const button of player.querySelectorAll("[data-look-step]")) {
    const step = Number(button.dataset.lookStep);
    button.innerHTML = icon(step < 0 ? "prev" : "next", 15);
    button.onclick = () => {
      look = (look - 1 + step + 10) % 10 + 1;
      localStorage.setItem("sou-radio-look", look);
      renderLook();
    };
  }
  function sync() {
    play.disabled = !tracks.length || !enabled.checked;
    play.setAttribute("aria-label", audio.paused ? "Play music" : "Pause music");
    play.replaceChildren(createElement(audio.paused ? Play : Pause, { width: 17, height: 17, "aria-hidden": true }));
    status.textContent = enabled.checked ? tracks[index]?.title || "No tracks available" : "Radio off";
  }
  async function start() {
    if (!tracks.length || !enabled.checked) return;
    if (audio.getAttribute("src") !== tracks[index].src) audio.src = tracks[index].src;
    try { await audio.play(); }
    catch (error) { if (error.name !== "AbortError") status.textContent = "Playback unavailable"; }
  }
  play.onclick = () => audio.paused ? start() : audio.pause();
  audio.onplay = audio.onpause = sync;
  audio.onended = () => { index = (index + 1) % tracks.length; start(); };
  enabled.onchange = () => {
    localStorage.setItem("sou-radio-enabled", enabled.checked ? "on" : "off");
    if (!enabled.checked) audio.pause();
    sync();
  };
  renderLook();
  sync();
}
