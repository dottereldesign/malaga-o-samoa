import {icon} from "../icons.js";
import {guideIcon} from "../guide-icons.js";
import {record} from "../diagnostics.js";
import {locale, t} from "../i18n.js";
import {atTime, canGrow, napLength, needs, playBlock, rewards, shells, shufflePairs, targets, timeUntilStar} from "./pet.js";
import {loadPet, saveAction, petKey} from "./save.js";
import {makeLagoon} from "./lagoon.js";
import {drawEgg, turtle} from "./turtle.js";
import {drawIcon, height, pen, width} from "./pixels.js";
import wordmark from "./wordmark.svg";
import "./game.css";

const forms = {bloom:"Bloom", sun:"Sun", moon:"Moon"};
const names = {bloom:"Bloom turtle", sun:"Sun turtle", moon:"Moon turtle"};
const stageName = pet => ["Island egg","Hatchling","Reef swimmer",names[pet.form],"Reef guardian"][pet.stage];
const actions = ["feed","play","clean","nap"];
const cardNames = {fish:"Fish",star:"Star",shell:"Seashell",heart:"Heart",energy:"Moon",flower:"Flower"};
const pixel = key => `<canvas width="16" height="16" data-pixel="${key}" aria-hidden="true"></canvas>`;
const portrait = form => `<canvas width="96" height="65" data-form="${form}" aria-hidden="true"></canvas>`;
function artwork(root) {
  for (const canvas of root.querySelectorAll("[data-pixel]")) drawIcon(canvas,canvas.dataset.pixel);
  for (const canvas of root.querySelectorAll("[data-form]")) {
    const form=canvas.dataset.form;
    turtle(pen(canvas),47,54,{form,stage:3,energy:80,shell:100},18);
  }
}
function markup() {
  return `
    <div class="pet-bar">
      <button type="button" data-game="back" aria-label="Back">${icon("prev",20)}</button>
      <h2>${guideIcon("laumei")}<img src="${wordmark}" alt="LilLaumei" translate="no"></h2>
      <button type="button" data-game="help" aria-label="How to play" aria-expanded="false" aria-controls="pet-guide">?</button>
    </div>
    <div class="pet-window">
      <button type="button" class="pet-touch" data-game="pet" aria-label="Greet LilLaumei">
        <canvas width="${width}" height="${height}" aria-hidden="true"></canvas>
      </button>
      <div class="pet-board" hidden></div>
      <div class="pet-voice" role="status" aria-atomic="true">
        <span></span><b hidden>${pixel("star")}<span></span></b>
      </div>
    </div>
    <section class="pet-intro">
      <h3>Hatch a sea turtle</h3>
      <p>Care for your turtle and discover three special shells.</p>
      <div class="pet-preview" aria-hidden="true">${shells.map(portrait).join("")}</div>
      <button class="pet-primary" data-game="hatch">Hatch egg ${icon("next",18)}</button>
    </section>
    <section class="pet-care" hidden>
      <div class="pet-growth">
        <h3></h3><span>${pixel("star")}<b></b></span>
        <button class="pet-primary" data-game="evolve" hidden></button>
      </div>
      <div class="pet-progress" role="progressbar" aria-label="Growth stars" aria-valuemin="0"><i></i></div>
      <div class="pet-needs">
        ${actions.map((action,i)=>`<button type="button" data-game="${action}">
          ${pixel(needs[i])}<span class="pet-action"><b></b><span></span>
            <small>${action==="nap" ? icon("time",14) : pixel("star")}<time></time></small></span><i></i>
        </button>`).join("")}
      </div>
    </section>
    <section class="pet-choices" hidden>
      <h3>Choose a shell</h3>
      <div>${shells.map(form=>`<button data-game="choose" data-shell="${form}">${portrait(form)}<span>${forms[form]}</span></button>`).join("")}</div>
      <button class="pet-link" data-game="exit">Back to lagoon</button>
    </section>
    <section class="pet-pairs" hidden>
      <h3>Lagoon pairs</h3><p></p>
      <button class="pet-link" data-game="exit">Back to lagoon</button>
    </section>
    <section id="pet-guide" hidden>
      <h3>How to play</h3>
      <p>Feeding and cleaning earn one star each. Matching pairs earns two. Each activity earns stars once every four hours.</p>
      <p>A round uses 30% energy. A nap takes an hour from empty, or less if you still have energy.</p>
      <p>Evolve at 12, 60 and 180 stars. Choose a shell at 60 stars and change it anytime as a guardian.</p>
      <p>Your turtle lives on this device. Time away never takes away stars.</p>
      <button class="pet-link" data-game="exit">Back to lagoon</button>
    </section>
    <p class="pet-storage" role="alert" hidden>Saving is unavailable. Reloading or closing this tab may lose progress.</p>`;
}

export function mountGame(root, back) {
  root.innerHTML=markup();
  artwork(root);
  const get=selector=>root.querySelector(selector);
  const action=name=>get(`[data-game="${name}"]`);
  const windowButton=action("pet");
  const canvas=windowButton.querySelector("canvas");
  const board=get(".pet-board");
  const guide=action("help");
  const status=get(".pet-voice > span");
  const reward=get(".pet-voice b");
  const panels={intro:get(".pet-intro"),care:get(".pet-care"),pairs:get(".pet-pairs"),
    choose:get(".pet-choices"),help:get("#pet-guide")};
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const lagoon=makeLagoon();
  const listeners=new AbortController();
  const {signal}=listeners;
  let {pet, transient}=loadPet();
  let mode, beforeHelp, round, effect, note, noteEnd=0, pending=false, frame=17, timer, hidePair;
  let nextUpdate=0, visible=false;

  const unit=name=>new Intl.NumberFormat(locale(),{style:"unit",unit:name,unitDisplay:"narrow"});
  const hours=unit("hour"), minutes=unit("minute");
  function duration(ms) {
    const total=Math.ceil(ms/60000);
    if (total<60) return minutes.format(total);
    return hours.format(Math.floor(total/60))+(total%60 ? " "+minutes.format(total%60) : "");
  }
  function speak(text, count=0) {
    if (status.textContent!==t(text)) status.textContent=text;
    reward.hidden=!count;
    if (count) reward.lastChild.textContent="+"+count;
  }
  function hint(p) {
    if(mode==="pairs") return `${round.matched/2} / ${round.cards.length/2}`;
    if(mode==="choose") return stageName(p);
    if(!p.stage) return "A little egg is wobbling…";
    if(p.rest) return t("Sweet dreams")+" · "+duration(p.rest);
    if(canGrow(p)) return "Ready to evolve!";
    return playBlock(p) || (p.shell<35 ? "Time for a wash!" : p.food<40 ? "I’m hungry!" :
      p.joy<40 ? "Let’s play!" : "Happy in the lagoon");
  }
  function update(p) {
    get(".pet-storage").hidden=!transient;
    if (Date.now()<noteEnd) speak(note.message,note.stars);
    else speak(hint(p));
    windowButton.setAttribute("aria-label",p.stage ? "Greet LilLaumei" : "Hatch egg");
    windowButton.disabled=!!p.rest || mode==="help" || mode==="choose";
    if (mode==="pairs") panels.pairs.querySelector("p").textContent=timeUntilStar(p,"play")
      ? "Practice round. No stars this time." : "Match every pair to earn two stars.";
    if (mode!=="care") return;
    const goal=targets[p.stage];
    get(".pet-growth h3").textContent=stageName(p);
    get(".pet-growth b").textContent=goal && !canGrow(p) ? `${p.stars} / ${goal}` : String(p.stars);
    const bar=get(".pet-progress");
    bar.hidden=!goal;
    if (goal) {
      const value=Math.min(p.stars,goal);
      bar.setAttribute("aria-valuenow",value);
      bar.setAttribute("aria-valuemax",goal);
      bar.firstChild.style.width=100*value/goal+"%";
    }
    const grow=action("evolve");
    grow.hidden=!!p.rest || !(canGrow(p)||p.stage===4);
    grow.textContent=p.stage===4 ? "Change shell" : "Evolve";
    const labels=["Feed","Play","Clean",p.rest?"Wake up":"Nap"];
    actions.forEach((key,i)=>{
      const button=action(key), value=Math.round(p[needs[i]]);
      button.disabled=!!p.rest && key!=="nap";
      button.querySelector("b").textContent=labels[i];
      button.setAttribute("aria-label",labels[i]);
      const wait=timeUntilStar(p,key);
      const info=button.querySelector("small");
      const nap=p.rest || (100-p.energy)*napLength/100;
      info.hidden=key==="nap" && value===100 && !p.rest;
      info.querySelector("time").textContent=key==="nap" ? duration(nap) : wait ? duration(wait) : "+"+rewards[key];
      let detail=t(["Food","Happiness","Cleanliness","Energy"][i])+" "+value+"%";
      if (key==="nap" && !info.hidden) detail+=" · "+duration(nap);
      else if (wait) detail+=" · "+t("Stars in {0}").replace("{0}",duration(wait));
      else if (rewards[key]) detail+=" · "+t("Growth stars")+" +"+rewards[key];
      button.setAttribute("aria-description",detail);
      button.querySelector(".pet-action span").textContent=value+"%";
      button.lastElementChild.style.setProperty("--level",value+"%");
    });
  }
  function message(text) {
    note={message:text};
    noteEnd=Date.now()+2400;
    speak(text);
    paint();
  }
  function show(next,focus=false) {
    if (next==="help") {
      beforeHelp=mode;
      panels.help.querySelector("button").textContent=mode==="pairs" || mode==="choose" ? "Back" : "Back to lagoon";
    }
    mode=next;
    noteEnd=0;
    if (mode!=="pairs" && mode!=="help") {
      clearTimeout(hidePair);
      round=null;
      board.replaceChildren();
    }
    for (const [key,panel] of Object.entries(panels)) panel.hidden=mode!==key;
    guide.setAttribute("aria-expanded",String(mode==="help"));
    windowButton.hidden=mode==="pairs";
    board.hidden=!windowButton.hidden;
    update(atTime(pet,Date.now()));
    if (focus) {
      const destination=mode==="pairs" ? board.querySelector("button:not([data-face])") : panels[mode].querySelector("button:not([hidden],[disabled])");
      destination?.focus({preventScroll:true});
    }
    root.parentElement.scrollTop=0;
    paint();
  }
  function home(focus=false) { show(pet.stage?"care":"intro",focus); }

  function paint() {
    clearTimeout(timer);
    if (!visible || signal.aborted) return;
    const now=Date.now(), current=atTime(pet,now);
    const still=reduced.matches;
    const woke=pet.rest && !current.rest;
    if (woke || now>=nextUpdate || (noteEnd && now>=noteEnd)) {
      if (now>=noteEnd) noteEnd=0;
      if (woke) pet=current;
      update(current);
      const deadlines=Object.keys(rewards).map(key=>timeUntilStar(current,key)).filter(Boolean);
      nextUpdate=now+Math.min(30000,...deadlines);
    }
    if (mode!=="pairs") {
      const tick=effect ? Math.floor((performance.now()-effect.start)/90) : 0;
      if (still || tick>19) effect=null;
      const ink=lagoon(canvas,!!current.rest,frame);
      if (!current.stage || (effect?.name==="hatch" && tick<7)) drawEgg(ink,80,92,frame,tick);
      else if (effect?.name==="grow" && tick<7) turtle(ink,80,92,effect.before,frame,"grow",tick);
      else turtle(ink,80,92,current,frame,effect?.name,tick);
      if (!still) frame++;
    }
    // No animation loop for a covered game, reduced motion or the card table.
    const animate=!still && mode!=="pairs";
    const untilWake=current.rest || Infinity;
    const untilNote=noteEnd>now ? noteEnd-now : Infinity;
    const interval=Math.min(animate?90:Infinity, untilWake, untilNote, nextUpdate-now);
    timer=setTimeout(paint,Math.max(10,interval));
  }

  async function commit(name, choice) {
    if (pending) return;
    pending=true;
    const old=pet;
    try {
      const result=await saveAction(name,choice,old.stage);
      if (signal.aborted) return;
      pet=result.pet;
      transient=result.transient;
      record("game","save",transient?"unavailable":result.stale?"stale":"ok");
      if (result.stale) { home(true); return; }
      // The reward is saved on the final tap. Leave both faces visible briefly,
      // but never overwrite a newer save from another tab during the pause.
      if (name==="win" && !reduced.matches) {
        const completed=round;
        await new Promise(resolve=>setTimeout(resolve,560));
        if (signal.aborted || round!==completed) return;
      }
      const changed=pet.stage!==old.stage || name==="wear" || name==="win";
      if (changed) home(true);
      note=result;
      noteEnd=Date.now()+2350;
      effect=changed || result.stars ? {name,start:performance.now(),before:old} : null;
      nextUpdate=0;
      paint();
    } finally { pending=false; }
  }

  function startRound() {
    const current=atTime(pet,Date.now());
    const block=playBlock(current);
    if(block) { message(block); return; }
    round={cards:shufflePairs(pet.stage), first:null, matched:0, busy:false, turn:pet.rounds};
    board.dataset.pairs=String(round.cards.length/2);
    board.innerHTML=round.cards.map((name,i)=>`<button type="button" data-game="flip" data-slot="${i}"
      aria-label="${t("Card")} ${i+1}"><b aria-hidden="true">?</b>${pixel(name==="shell"?"scallop":name)}</button>`).join("");
    artwork(board);
    show("pairs",true);
    record("game","play");
  }
  function flip(button) {
    if (!round || round.busy || button.hasAttribute("data-face")) return;
    const i=Number(button.dataset.slot), face=round.cards[i];
    button.setAttribute("data-face",face);
    button.setAttribute("aria-label",t(cardNames[face])+" "+(i+1));
    if (!round.first) { round.first=button; return; }
    const first=round.first;
    round.first=null;
    const match=first.dataset.face===face;
    if (match) {
      for (const selected of [first,button]) selected.setAttribute("aria-disabled","true");
      round.matched+=2;
      speak(hint(pet));
      if (round.matched===round.cards.length) {
        round.busy=true;
        void commit("win",round.turn);
      }
      return;
    }
    round.busy=true;
    hidePair=setTimeout(()=>{
      for(const selected of [first,button]) {
        selected.removeAttribute("data-face");
        selected.setAttribute("aria-label",t("Card")+" "+(Number(selected.dataset.slot)+1));
      }
      round.busy=false;
    },850);
  }
  function leave() {
    if (mode==="help" && beforeHelp==="choose") show("choose",true);
    else if (mode==="help" && round) show("pairs",true);
    else if (["pairs","choose","help"].includes(mode)) home(true);
    else back();
  }
  root.addEventListener("click", event=>{
    const button=event.target.closest("[data-game]");
    if (!button || pending) return;
    const key=button.dataset.game;
    if (key==="back" || key==="exit") return leave();
    if (key==="help") return mode==="help"?leave():show("help",true);
    if (key==="flip") return flip(button);
    if (key==="play") return startRound();
    if (key==="pet") {
      if(mode==="intro") return void commit("hatch");
      if(mode!=="care" || atTime(pet,Date.now()).rest) return;
      effect={name:"pet",start:performance.now()};
      message("Talofa!");
      return;
    }
    if (key==="evolve") {
      if (pet.stage===2 || pet.stage===4) show("choose",true);
      else void commit("grow");
      return;
    }
    if (key==="choose") return void commit(pet.stage===4?"wear":"grow",button.dataset.shell);
    void commit(key==="nap" && atTime(pet,Date.now()).rest ? "wake" : key);
  },{signal});
  const menu=document.getElementById("menu-sheet"), dialog=document.getElementById("dialog");
  const app=document.getElementById("app");
  document.addEventListener("keydown",event=>{
    if (visible && !pending && !event.defaultPrevented && event.key==="Escape") {
      event.preventDefault();
      leave();
    }
  },{signal});
  function refresh() {
    const next=loadPet();
    const reset=pet.stage!==next.pet.stage || (round && (round.turn!==next.pet.rounds || next.pet.rest));
    pet=next.pet;
    transient=next.transient;
    if (reset) home();
    else { nextUpdate=0; paint(); }
  }
  function sync() {
    visible=!document.hidden && menu.inert && !dialog.open && !app.hasAttribute("data-intro");
    if (visible) { nextUpdate=0; refresh(); }
    else clearTimeout(timer);
  }
  const observer=new MutationObserver(sync);
  for (const [node,name] of [[app,"data-intro"],[menu,"inert"],[dialog,"open"]])
    observer.observe(node,{attributes:true,attributeFilter:[name]});
  document.addEventListener("visibilitychange",sync,{signal});
  window.addEventListener("storage", event=>{
    if (event.key===petKey || event.key===null) refresh();
  },{signal});
  reduced.addEventListener("change",paint,{signal});
  home();
  sync();
  return () => {
    listeners.abort();
    observer.disconnect();
    clearTimeout(timer);
    clearTimeout(hidePair);
    root.remove();
  };
}
