// One registered portrait, lit in the coordinate system of master.svg.
// The expensive shadows are baked once per resolution, never per frame.
const tau = Math.PI * 2;
const {cos, sin, PI} = Math;
const side = 720, left = -42, top = -55;
const clamp = x => Math.min(1,Math.max(0,x));
const wrap = x => x - Math.floor(x);
const pulse = x => .5 - .5*cos(tau*x);
const bell = (t,peak,width) => Math.exp(-((sin(PI*(t-peak))/width)**2));
const noise = n => wrap(sin(71.31*n+21.4)*43758.5453);
const ivory = "#f9f6ef", paper = "#eee9e0", white = "#fff", dusk = "#131a29";
const night = "#071428", ink = "#100f15", wine = "#27111a", teal = "#082827";
const gold = "#ffb23b", ice = "#77e6ff", hot = "#fff5b4", peach = "#ff8862";
const grounds = {ivory, paper, white, dusk, night, ink, wine, teal};
const layers = new Map();
let source;

export function releaseGlowLayers() {
  // The studio only needs these raster surfaces while the sheet is open.
  layers.clear();
}

async function readPortrait() {
  const response = await fetch(import.meta.env.BASE_URL + "assets/character/master.svg");
  if (!response.ok) throw new Error("Missing character master");
  const svg = new DOMParser().parseFromString(await response.text(),"image/svg+xml");
  const curve = selector => new Path2D(svg.querySelector(selector).getAttribute("d"));
  const silhouette = svg.querySelector("#silhouette");
  const length = silhouette.getTotalLength();
  const points = Array.from({length:720},(_,i) => {
    const {x,y} = silhouette.getPointAtLength(length*i/720);
    return [x,y];
  });
  const lenses = curve("#near-lens path");
  lenses.addPath(curve("#far-lens path"));
  return {points, lenses, outline:curve("#silhouette"), linework:curve("#ink")};
}

function surface(size) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  g.scale(size/side,size/side);
  g.translate(-left,-top);
  g.lineCap = g.lineJoin = "round";
  return g;
}

function makeLayers(size,{points,lenses,outline,linework}) {
  const plate = surface(size);
  plate.fillStyle = "white";
  plate.fill(outline);
  plate.fillStyle = "black";
  plate.fill(linework,"evenodd");
  plate.fill(lenses);
  function luminous(path,passes,clip) {
    const g = surface(size);
    if (clip) g.clip(clip,"evenodd");
    for (const [width,color,blur,alpha] of passes) {
      g.globalAlpha = alpha;
      g.lineWidth = width;
      g.strokeStyle = g.shadowColor = color;
      g.shadowBlur = blur * size/side;
      g.stroke(path);
    }
    return g.canvas;
  }
  const silk = new Path2D([
    "M68 221 Q85 168 118 151 M80 156 Q91 135 129 119",
    "M112 108 Q147 73 178 66 M148 82 Q177 43 218 45",
    "M201 47 Q255 9 302 24 M258 19 Q316 10 331 53",
    "M320 29 Q355 32 367 67 M366 54 Q384 56 397 81",
    "M145 210 Q185 141 253 140 M141 162 Q182 125 229 134",
    "M209 111 Q242 82 279 96 M281 87 Q315 91 325 118",
    "M554 420 Q591 468 555 532 M572 488 Q566 519 530 546",
    "M545 524 Q525 549 481 563 M506 553 Q462 582 402 579",
    "M352 574 Q397 591 432 580 M232 526 Q252 556 302 574",
  ].join(" "));
  const glasses = new Path2D("M148 327L305 251 Q310 248 317 251 Q366 210 409 231 Q437 213 451 217 Q486 181 535 200 M313 261 Q341 339 396 308 M458 243 Q495 310 532 265");
  const fine = [[5,"#ff740b",14,.69],[2.7,"#ffb342",4,.98],[1.3,"#fffbd4",1,1]];
  const rim = luminous(outline,[[12,"#ff850b",24,.49],[7,"#ff9711",9,.76],[3.6,"#ffc452",4,1],[1.6,"#fffbd3",0,1]]);
  const aura = luminous(outline,[[23,"#fb8908",60,.39],[14,"#ffb322",26,.64],[6,"#ffdb79",10,.9]]);
  const edge = luminous(outline,[[32,"#ef8e11",39,.28],[16,"#f89412",18,.58],[6,"#ffbe4c",6,.84],[2,"#ffebb2",1,1]],outline);
  const etched = luminous(linework,[[4,"#ff8013",10,.65],[1.8,"#ffcf66",3,1]]);
  const frame = luminous(glasses,fine);
  const strands = luminous(silk,fine,linework);
  return {points,lenses,plate:plate.canvas, rim, aura, edge, etched, frame, strands, buffer:surface(size)};
}

// Each mask accepts a moving beam or radial falloff. The single shared
// compositing surface is reused synchronously across all visible previews.
function stage(c,masks) {
  const {points,buffer} = masks;
  function gradient(g,colors) {
    for (let i=0;i<colors.length;i++) g.addColorStop(i/(colors.length-1),colors[i]);
    return g;
  }
  function spot(x,y,radius) {
    return gradient(c.createRadialGradient(x,y,0,x,y,radius),["#fff","#ffffffd9","#ffffff4d","#ffffff00"]);
  }
  function beam(x,y,angle,r) {
    const dx = r*cos(angle), dy = r*sin(angle);
    return gradient(c.createLinearGradient(x-dx,y-dy,x+dx,y+dy),["#fff0","#fff5","#fff","#fff5","#fff0"]);
  }
  function wash(mask,alpha=1,light) {
    if (alpha < .002) return;
    let image = masks[mask];
    if (light) {
      buffer.clearRect(left,top,side,side);
      buffer.drawImage(image,left,top,side,side);
      buffer.globalCompositeOperation = "destination-in";
      buffer.fillStyle = light;
      buffer.fillRect(left,top,side,side);
      buffer.globalCompositeOperation = "source-over";
      image = buffer.canvas;
    }
    c.globalAlpha = clamp(alpha);
    c.drawImage(image,left,top,side,side);
    c.globalAlpha = 1;
  }
  function bloom(x,y,r,alpha=1,color=gold) {
    if (r < .1 || alpha < .002) return;
    c.globalAlpha = clamp(alpha);
    c.fillStyle = gradient(c.createRadialGradient(x,y,0,x,y,r),[color,color+"9a",color+"42",color+"10",color+"00"]);
    c.fillRect(x-r,y-r,r*2,r*2);
    c.globalAlpha = 1;
  }
  function line(path,color,width,alpha=1) {
    if (alpha < .002) return;
    c.strokeStyle = color;
    c.globalAlpha = clamp(alpha);
    c.lineWidth = width;
    c.stroke(path);
    c.globalAlpha = 1;
  }
  function dot(x,y,r,alpha=1,color=hot) {
    if (r <= 0 || alpha < .002) return;
    c.globalAlpha = clamp(alpha);
    c.fillStyle = color;
    c.beginPath(); c.arc(x,y,r,0,tau); c.fill();
    c.globalAlpha = 1;
  }
  function star(x,y,r,alpha=1,color=gold,spin=0) {
    if (r < .5 || alpha < .01) return;
    bloom(x,y,r*2.4,alpha*.65,color);
    bloom(x,y,r*.75,alpha,hot);
    c.save();
    c.translate(x,y); c.rotate(spin);
    c.globalAlpha = clamp(alpha);
    c.fillStyle = "#fffce2";
    c.beginPath();
    c.moveTo(r*1.32,0);
    for (let i=0;i<4;i++) {
      c.quadraticCurveTo(.07*r,.06*r,0,(i%2 ? 1.32 : .8)*r);
      c.rotate(PI/2);
    }
    c.fill(); c.restore();
  }
  function at(t,offset=0) {
    // Subtracting nearly equal trail offsets can round a tiny negative
    // phase to exactly 1. Wrap the final sample back onto the first point.
    const f = (wrap(t)*points.length)%points.length, i = Math.floor(f);
    const a = points[i], b = points[(i+1)%points.length];
    const x = a[0]+(b[0]-a[0])*(f-i), y = a[1]+(b[1]-a[1])*(f-i);
    return [x+(x-318)*offset/280,y+(y-305)*offset/280];
  }
  function trace(t,length=.18,width=4,offset=0,color=gold,alpha=1) {
    const count = Math.max(6,Math.ceil(Math.abs(length)*540));
    const path = new Path2D();
    for (let i=0;i<=count;i++) {
      const xy = at(t-length*(1-i/count),offset);
      if (i) path.lineTo(...xy); else path.moveTo(...xy);
    }
    const [x,y] = at(t,offset);
    const light = c.createLinearGradient(...at(t-length,offset),x,y);
    gradient(light,[color+"00",color+"56",color,color]);
    line(path,light,width*4,.12*alpha);
    line(path,light,width*2,.25*alpha);
    line(path,light,width,alpha);
    line(path,gradient(c.createLinearGradient(...at(t-length,offset),x,y),["#fff0","#fffd7f80","#fffdec"]),width*.45,alpha);
    bloom(x,y,width*7,.7*alpha,color);
  }
  function rays(x,y,t,n,r,alpha=1,color=gold) {
    c.save();
    c.translate(x,y); c.rotate(t*tau);
    for (let i=0;i<n;i++) {
      c.rotate(tau/n);
      const a = r*(.58+.42*noise(i+9));
      const w = r/n*(.5+noise(i));
      c.fillStyle = gradient(c.createLinearGradient(0,0,0,a),[color,color+"70",color+"00"]);
      c.globalAlpha = clamp(alpha*(.4+.6*noise(i+4)));
      c.beginPath(); c.moveTo(0,0); c.lineTo(w,a); c.lineTo(-w,a); c.fill();
    }
    c.restore();
  }
  function dust(t,count,spread=62,color=gold) {
    for (let i=1;i<=count;i++) {
      const u=wrap(t+noise(i*3)), a=pulse(u);
      const [x,y]=at(noise(i*11),u*spread);
      const size=1.2+2.4*noise(i);
      dot(x,y-u*14,size,a,color);
      if (i%4===0) bloom(x,y-u*14,size*4,.65*a,color);
    }
  }
  function head(alpha=0) {
    wash("plate");
    wash("rim",alpha);
  }
  return {c,head,wash,bloom,spot,beam,star,line,dot,at,trace,rays,dust};
}

// Angles, paths and rhythms are periodic, so the first frame also follows
// naturally from the final frame when a study repeats.
const lights = [
  // 01–10 • Soft light
  ["A breath of gold",3.8,"white",({head,wash},t) => {
    head(.16+.77*pulse(t));
    wash("aura",.30*pulse(t));
  }],
  ["Honey behind ink",4.4,"ivory",({head,wash,bloom},t) => {
    bloom(311,309,408,.24+.72*pulse(t));
    wash("aura",.36+.64*pulse(t)); head(.25);
  }],
  ["High noon",3.6,"paper",({head,wash,spot,bloom},t) => {
    const x=238+104*pulse(t);
    bloom(x,89,176,.79); head();
    wash("rim",1,spot(x,56,294)); wash("strands",.1+.88*pulse(t));
  }],
  ["Fire below",4,"ink",({head,wash,spot,bloom},t) => {
    const y=639-99*pulse(t);
    bloom(416,y,245,.86,peach); head(.15);
    wash("aura",.84,spot(439,y,224)); wash("rim",1,spot(444,y,270));
  }],
  ["Western window",4.2,"white",({head,wash,beam},t) => {
    const light=beam(36+110*pulse(t),300,.15,204);
    head(); wash("aura",.56,light); wash("rim",1,light); wash("etched",.74,light);
  }],
  ["Rising amber",3.5,"dusk",({head,wash,beam},t) => {
    head(.12);
    const light=beam(328,745-t*915,PI/2,162);
    wash("aura",.5,light); wash("rim",1,light);
  }],
  ["Two embers",3.8,"ivory",({head,wash,spot,bloom},t) => {
    head(.1);
    for(const [x,y,k] of [[153,78,t],[549,508,t+.5]]) {
      bloom(x,y,95,.42*pulse(k)); wash("rim",pulse(k),spot(x,y,288));
    }
  }],
  ["Rim of the sun",4.5,"night",({head,bloom,wash},t) => {
    const x=314+282*sin(t*tau), y=301-286*cos(t*tau);
    bloom(x,y,222,1); bloom(x,y,109,.96,"#ffdc74");
    wash("aura",.32); head(.42);
  }],
  ["A warm pulse",3.2,"paper",({head,wash},t) => {
    const a=.58*bell(t,.29,.39)+bell(t,.55,.48);
    head(.17+.82*a); wash("etched",.72*a); wash("aura",.31*a);
  }],
  ["Quiet gold",2.9,"paper",({head,wash,spot,star},t) => {
    const turn=t+.065*sin(tau*(2*t-.24))*pulse(t);
    const k=t<.46?t/.46:(1-t)/.54, a=k*k*(3-2*k);
    const x=320+261*cos(PI*(-.51+1.76*turn)), y=302+287*sin(PI*(-.51+1.76*turn));
    head();
    wash("edge",a,spot(x,y,344)); wash("edge",a*.72,spot(376,69,255));
    wash("edge",a*.62,spot(625-x,610-y,290));
    wash("strands",a*.65); wash("frame",a*.54,spot(333+t*210,221,137));
    star(538,205,19,bell(t,.62,.38)+.6*bell(t,.39,.36),gold,-.25);
  }],

  // 11–20 • Edge trails
  ["A single thread",4.1,"white",({head,trace,star,at},t) => {
    head(.13); trace(t,.25,5); star(...at(t),13,.84);
  }],
  ["From the chin",3.7,"ivory",({head,trace,wash,spot},t) => {
    const u=pulse(t/2)*.5, a=pulse(t)**.45;
    head(.16); trace(u,.15,5,0,gold,a); trace(1-u,-.15,5,0,gold,a);
    wash("strands",bell(t,.78,.58),spot(291,30,225));
  }],
  ["Polished brass",4.6,"ink",({head,trace,wash},t) => {
    head(.54); wash("aura",.27);
    for(let i=0;i<6;i++) trace(-t+i/6,-.105,3.2,8,gold,.86);
  }],
  ["The chase",3.9,"paper",({head,trace,star,at},t) => {
    head(.14);
    const u=t+.065*sin(tau*t);
    trace(u,.21,7); trace(u-.26,.12,4); trace(u-.43,.06,2.8);
    star(...at(u),13+6*pulse(3*t),1,gold,t*tau);
  }],
  ["Gilt seams",4.8,"wine",({head,trace,at,dot},t) => {
    head(.25);
    for (let i=0;i<48;i++) {
      const u=(i+t*4)/48;
      dot(...at(u,17),2.25,.28+.72*pulse(u*4+t*2));
    }
    trace(t,.28,5); trace(.5+t,.28,5);
  }],
  ["Passing ships",3.5,"teal",({head,trace,at,star},t) => {
    head(.17);
    trace(t,.29,4,3); trace(.5-t,-.29,4,0,ice);
    star(...at(t),21,pulse(2*t)**6);
  }],
  ["Goldsmith",5,"white",({head,trace,at,dot},t) => {
    const u=t+.05*sin(tau*t);
    head(.08); trace(u,.11,6);
    for(let i=0;i<26;i++) {
      const k=wrap(t*4+noise(i)), off=12+24*noise(i+35);
      const [x,y]=at(u-.06*k,k*off);
      dot(x+6*k*sin(i),y+22*k*k,3*(1-k),1-k,gold);
    }
  }],
  ["Double helix",5.2,"night",({head,at,line,star},t) => {
    head(.24);
    for (const sign of [-1,1]) {
      const p=new Path2D();
      for(let i=0;i<=540;i++) p.lineTo(...at(i/540,12+sign*11*sin(tau*(i/54-t))));
      line(p,sign<0?peach:gold,9,.14); line(p,sign<0?peach:hot,2.25,.9);
      star(...at(t+(sign+1)*.25,12),11,.96);
    }
  }],
  ["Orbit in three",4.4,"dusk",({head,at,trace,bloom},t) => {
    head(.44);
    for (let i=0;i<3;i++) {
      const u=t+i/3, d=14+12*cos(u*tau*2);
      trace(u,.19,3.5,d); bloom(...at(u,d),52,.72);
    }
  }],
  ["The last stitch",5.6,"ink",({head,at,star,wash,trace},t) => {
    head(.12);
    for (let i=0;i<24;i++) {
      const a=wrap(t-i/24);
      trace(i/24,.029,3.3,9,gold,(1-a)**2);
      if (a<.07) star(...at(i/24,9),10,1-a/.07);
    }
    trace(t,.26,4); wash("strands",.2+.76*pulse(t));
  }],

  // 21–30 • Reflections
  ["Catch the light",3.4,"ivory",({head,wash,beam,star},t) => {
    head(); const x=112+558*t;
    wash("frame",1,beam(x,232,.32,96));
    star(535,201,23,bell(t,.74,.32),gold,.15-.45*t);
  }],
  ["Crown of silk",4.5,"wine",({head,wash,beam},t) => {
    head(.18); wash("strands",.36);
    const band=beam(-320+1300*t,87,-.35,163);
    wash("strands",1,band); wash("etched",.68,band); wash("rim",.85,band);
  }],
  ["Burnished ink",3.7,"white",({head,wash,beam},t) => {
    head();
    for(const [offset,width,a] of [[0,150,.94],[-180,38,.64]]) {
      const strip=beam(-420+1580*t+offset,288,.59,width);
      wash("etched",a,strip); wash("rim",a,strip);
    }
  }],
  ["Pinstripe",4,"dusk",({head,wash,beam},t) => {
    head(.18);
    for (let i=0;i<3;i++) {
      const x=590-i*96-380*pulse(t);
      const b=beam(x,300,-.55,40);
      wash("etched",.95,b); wash("rim",.86,b);
    }
  }],
  ["Golden hour",5.2,"paper",({head,wash,spot,bloom,rays,star},t) => {
    const x=392+126*pulse(t),y=85+47*pulse(t);
    bloom(x,y,249,.81); rays(x,y,t/12,26,310,.48*pulse(t));
    head(.18); wash("rim",1,spot(x,y,247)); wash("strands",.85,spot(x,y,258));
    star(395,78,24,pulse(t),gold,-.3);
  }],
  ["Prism cut",4.8,"night",({head,trace,at,star,wash,beam},t) => {
    head(.23); const u=.53+.15*sin(tau*t);
    trace(u,.2,4,12,ice); trace(u+.04,.2,4,6,peach); trace(u+.08,.2,4);
    const [x,y]=at(u+.08);
    wash("etched",.74,beam(x,y,.27,91)); star(x,y,18,1,ice,.26);
  }],
  ["Low tide",5.6,"teal",({head,wash,beam,trace},t) => {
    head(.27);
    for(let i=0;i<4;i++) {
      const u=t+i/4;
      wash("etched",.25+.66*pulse(u),beam(354,460+119*sin(tau*u),PI/2+.1*sin(t*tau),38));
    }
    trace(.09+.12*sin(tau*t),.25,5); trace(-.055+.1*cos(tau*t),-.14,2.6,8,ice);
  }],
  ["Aperture",4.2,"ink",({head,wash,beam,bloom},t) => {
    const a=PI*t;
    bloom(322+208*cos(2*a),310+219*sin(2*a),263,.49);
    head(.3);
    const band=beam(321,310,a,87+50*pulse(t));
    wash("rim",1,band); wash("etched",.82,band); wash("strands",.8,band);
  }],
  ["Corner flare",4.1,"paper",({head,wash,star,spot,bloom,dot,line},t) => {
    const a=bell(t,.44,.71), x=538, y=203;
    head(.07); wash("frame",a); wash("rim",a,spot(x,y,217));
    bloom(x,y,132,a*.52); star(x,y,29,a,gold,-.45+.22*sin(tau*t));
    line(new Path2D("M406 226L657 182"),hot,2,a);
    for(let i=1;i<=6;i++) {
      const k=i*(.86+.22*pulse(t));
      dot(x-86*k,y+43*k,5+i*3,.13*a,i%2?gold:peach);
    }
  }],
  ["Molten leaf",5.4,"wine",({head,wash,spot,star,at},t) => {
    head(.34); wash("etched",.18);
    for(let i=0;i<5;i++) {
      const u=t+i/5, x=300+199*sin(u*tau), y=304+220*cos((u+t)*tau);
      const pool=spot(x,y,164);
      wash("etched",.96,pool); wash("rim",.84,pool);
      star(...at(u),9, .82*pulse(u*3));
    }
  }],
  // 31–40 • Sparks and filaments
  ["Fireflies",5.6,"teal",({head,at,dot,bloom,wash},t) => {
    head(.4); wash("aura",.2);
    for(let i=1;i<=37;i++) {
      const u=t+noise(i), a=pulse(2*u)**2;
      const [x,y]=at(noise(i*9)+.019*sin(tau*u),18+42*pulse(u));
      bloom(x,y,28,a*.66); dot(x,y,1+2.3*a,a);
    }
  }],
  ["Coals in the wind",4.8,"ink",({head,dust,spot,wash,bloom,star},t) => {
    bloom(484,562,237,.62,peach); dust(-t,120,98,peach); head(.25);
    wash("aura",.75,spot(466,502,204)); wash("rim",1,spot(460,527,316));
    star(538,536,11+7*pulse(t*3),.88,peach,.4);
  }],
  ["A line of pearls",5.4,"dusk",({head,at,trace,dot,bloom},t) => {
    head(.38); trace(-t,-.29,4);
    for (let i=0;i<44;i++) {
      const a=pulse(t*2+i/11)**3, [x,y]=at(i/44,18+5*a);
      bloom(x,y,14,.35+.36*a); dot(x,y,2.8+3.4*a,.78+a); dot(x-1,y-1,1.6,1,"#ffffff");
    }
  }],
  ["Starboard",4.6,"ivory",({head,at,star,wash,trace},t) => {
    head(.14); trace(t,.32,4); wash("strands",pulse(t));
    for(let i=0;i<9;i++) {
      const k=wrap(t-i/9);
      if(k<.22) star(...at(i/9),12+(i%3)*6,pulse(k/.22),gold,k*2);
    }
  }],
  ["Skimming stones",5,"night",({head,wash,line,spot,bloom},t) => {
    const x=126+44*pulse(t), y=380;
    for(let i=0;i<5;i++) {
      const u=wrap(t+i/5);
      const ring=new Path2D();
      ring.ellipse(x,y,376*u,298*u,-.4,0,tau);
      line(ring,ice,11,.15*pulse(u)); line(ring,hot,2,pulse(u));
    }
    bloom(x,y,150,.9,ice); head(.23);
    wash("rim",1,spot(x,y,260)); wash("etched",.69,spot(x,y,130+96*pulse(2*t)));
  }],
  ["Flashbulbs",5.2,"wine",({head,wash,star,at,spot},t) => {
    head(.26);
    for(const u of [.09,.39,.56,.71,.82]) {
      const a=bell(t,wrap(u*3),.43), [x,y]=at(u);
      wash("rim",a,spot(x,y,172)); star(x,y,12+14*a,a,gold,u*2);
    }
    wash("frame",.2+.74*pulse(t));
  }],
  ["Windblown gold",5.8,"paper",({head,line,bloom,wash,beam,dust},t) => {
    for(let i=0;i<21;i++) {
      const y=110+i*18, u=t*tau+i*.29;
      const p=new Path2D();
      p.moveTo(-40,y+72*cos(u));
      p.bezierCurveTo(158,50+94*sin(u),406,686-104*sin(u),674,y+94*cos(u));
      line(p,gold,1.6,.25+.49*pulse(t+i/12));
    }
    bloom(158,105,158,.49); head(.41); dust(t,63);
    wash("strands",.88); wash("etched",.68,beam(36+515*pulse(t),241,.45,121));
  }],
  ["Fire and ice",4.9,"dusk",({head,trace,dot,at,bloom,star},t) => {
    head(.25);
    for (const sign of [1,-1]) {
      const u=sign*t+.04, color=sign===1?gold:ice;
      trace(u,.29*sign,6,3,color);
      for(let i=1;i<38;i++) {
        const age=wrap(3*t+noise(i));
        const [x,y]=at(u-sign*.2*age,4+noise(i*4)*48*age);
        dot(x,y,3.3*(1-age),1-age,color);
        if(i%6===0) bloom(x,y,13,.75*(1-age),color);
      }
      star(...at(u),16,.89,color,-sign*t*PI);
    }
  }],
  ["Braided light",6,"teal",({head,at,line,bloom,star},t) => {
    head(.48);
    for (let i=0;i<3;i++) {
      const p=new Path2D(), u=i/3-t, color=[peach,gold,hot][i];
      for(let n=0;n<=600;n++) p.lineTo(...at(n/600,23+14*sin(tau*(n/40+u))));
      line(p,color,8,.15); line(p,color,2.5,.85);
      bloom(...at(u,14),59,.72,color); star(...at(u,14),13,.85);
    }
  }],
  ["Stardust",5.8,"ink",({head,star,at,dust,wash,bloom,trace},t) => {
    wash("aura",.4); dust(t,146,112); head(.21); trace(t,.32,5);
    for (let i=0;i<61;i++) {
      const u=wrap(t*2+noise(i)), [x,y]=at(t-.3*u,61*noise(i+3)*u);
      star(x,y,(1-u)*(3+10*noise(i*5)),1-u,gold,u*PI);
    }
    bloom(...at(t),95,.42); star(...at(t),24,1,gold,t*tau);
  }],

  // 41–50 • Light compositions
  ["Trade winds",6,"night",({head,wash,bloom,trace,star,line,at},t) => {
    for(let i=0;i<26;i++) {
      const p=new Path2D(), v=t*tau+i*.16;
      p.moveTo(-44,90+18*i);
      p.bezierCurveTo(170,183+155*cos(v),407,520+178*sin(v),682,546-i*18);
      line(p,i%3===0?gold:ice,1.5,.18+.29*pulse(t+i/32));
    }
    bloom(215,132,208,.6,ice); bloom(566,498,239,.72);
    head(.58); wash("strands",.9); trace(t,.21,4); star(...at(t),15);
  }],
  ["A compass of light",6,"teal",({head,c,wash,trace,star,bloom,dust,line},t) => {
    c.save(); c.translate(318,305);
    for(let i=0;i<96;i++) {
      const u=i/96, a=bell(t,u,.51), d=i%24===0?27:i%6===0?15:6;
      const mark=new Path2D(); mark.moveTo(0,-331); mark.lineTo(0,-331+d+8*a);
      line(mark,hot,i%6===0?3:1.4,.25+.72*a);
      if(i%24===0) star(0,-327,10,.75+a);
      c.rotate(tau/96);
    }
    const ring=new Path2D(); ring.arc(0,0,303,0,tau); line(ring,gold,1.4,.54);
    bloom(301*sin(tau*t),-301*cos(tau*t),103,.86);
    c.restore(); dust(t,31,64); head(.37); wash("strands",.5); trace(.46+t,.18,4);
  }],
  ["Southern Cross",6.6,"night",({head,wash,trace,star,bloom,dot,spot,line},t) => {
    bloom(510,60,279,.44,ice);
    for(let i=1;i<=122;i++) dot(702*noise(i)-33,695*noise(i+100)-48,1.9*noise(i*6),.17+.72*pulse(t+noise(i)));
    const stars=[[525,-8,13],[474,49,10],[589,26,13],[558,121,17],[552,66,6]];
    line(new Path2D("M525 -8L558 121M474 49L589 26"),hot,1.2,.17+.32*pulse(t));
    for(const [i,[x,y,r]] of stars.entries()) star(x,y,r,.44+.63*pulse(t+i/5),i===3?gold:ice,.15);
    head(.32); trace(.75-.4*pulse(t),.19,4); wash("frame",pulse(t));
    wash("rim",1,spot(481,110,240));
  }],
  ["Sun through palms",6,"ivory",({head,wash,bloom,rays,star,beam,line},t) => {
    const x=110+47*sin(t*tau), y=79;
    bloom(x,y,298,.67); rays(x,y,.03*cos(t*tau),31,396,.66);
    for (let i=0;i<16;i++) {
      const p=new Path2D(), u=tau*t+i*.08;
      p.moveTo(660,-44); p.quadraticCurveTo(505+i*6,59+sin(u)*24,418+i*16,57+i*12);
      line(p,gold,5,.14+.11*cos(u));
    }
    head(.27);
    for(let i=0;i<4;i++) {
      const light=beam(x+i*76,205,-.64+.08*sin(t*tau),36);
      wash("etched",.76,light); wash("rim",.91,light);
    }
    star(154,65,18,.48+.52*pulse(t));
  }],
  ["The eclipse",6.4,"ink",({head,wash,bloom,spot,rays,at,star,dust},t) => {
    const [x,y]=at(t);
    bloom(317,302,395,.54); bloom(x,y,164,.78); rays(x,y,t,34,254,.63);
    dust(t,60,104); wash("aura",.72); head(.85);
    wash("rim",1,spot(x,y,279)); wash("etched",.68,spot(x,y,158));
    star(x,y,18+9*pulse(t*4),1,gold,t*tau);
  }],
  ["Five petals",6.8,"wine",({head,c,line,wash,star,trace,dust,bloom},t) => {
    c.save(); c.translate(318,305); c.rotate(.05*sin(t*tau));
    for(let i=0;i<5;i++) {
      const a=.46+.52*pulse(t+i/5);
      for(let k=0;k<9;k++) {
        const r=340-k*4, petal=new Path2D();
        petal.moveTo(0,0);
        petal.bezierCurveTo(-114,-105,-234,-r,0,-r);
        petal.bezierCurveTo(187,-r,78,-105,0,0);
        line(petal,k%3===0?hot:gold,1.6,a*(1-k/10));
      }
      bloom(0,-283,91,.69*a); star(0,-338,9,a);
      c.rotate(tau/5);
    }
    c.restore(); dust(t,44,71); head(.65); wash("strands",.75); trace(t,.2,3.5);
  }],
  ["Aurora",6.5,"night",({head,at,wash,trace,bloom,line,dust},t) => {
    for(let i=0;i<172;i++) {
      const u=i/172, a=.5+.48*sin((t+u*6)*tau);
      const p=new Path2D();
      p.moveTo(...at(u)); p.lineTo(...at(u+.012,a*54+23));
      line(p,sin(tau*(u*2+t))>0?ice:gold,6,.14+.35*a);
    }
    bloom(...at(t),193,.52,ice); dust(t,77,94,ice); head(.72);
    trace(t,.28,5,5,ice); trace(t+.5,.28,5); wash("strands",.74);
  }],
  ["Crown of sparks",5.4,"ink",({head,bloom,wash,spot,star,at,dot,rays},t) => {
    const u=.46+.108*sin(tau*t);
    bloom(...at(u),184,.75); rays(...at(u),t/2,20,121,.5*pulse(t));
    for(let i=1;i<=126;i++) {
      const a=wrap(t*2+noise(i)), v=.26+.36*noise(i*5);
      const [x,y]=at(v,75*a*noise(i*7));
      dot(x+8*sin(i),y-11*a,3.3*(1-a),1-a,gold);
      if (i%8===0) star(x,y,8*(1-a),1-a);
    }
    head(.25); wash("aura",.36,spot(283,67,296)); wash("rim",1,spot(280,64,298));
    wash("strands",.96); wash("etched",.85,spot(...at(u),152)); star(...at(u),23,.89);
  }],
  ["Break of day",7,"dusk",({head,wash,spot,bloom,star,rays,line,dust},t) => {
    const u=pulse(t), x=523-78*u, y=294-260*u;
    bloom(x,y,412,.81,peach); rays(x,y,.05*sin(tau*t),52,473,.68);
    bloom(x,y,152,.94,hot);
    for (let i=0;i<39;i++) {
      const v=wrap(t+i/39), path=new Path2D(), h=289+395*v;
      path.moveTo(-53,h);
      path.bezierCurveTo(74,h+28*cos(t*tau+i*.09),419,h-29,680,h);
      line(path,i%5===0?hot:gold,1+3*v,.07+.35*pulse(v));
    }
    head(.43); wash("rim",1,spot(x,y,269)); wash("strands",u);
    wash("frame",.83,spot(x,y,249)); dust(-t,69,79);
    star(537,206,27,bell(t,.23,.39)+bell(t,.77,.39));
  }],
  ["All the gold",7.2,"ink",({head,at,trace,wash,beam,star,spot,bloom,rays,dust},t) => {
    const u=t+.047*sin(2*tau*t), [x,y]=at(u), a=pulse(t);
    rays(x,y,t,37,207,.52); bloom(x,y,193,.91); wash("aura",.38+.34*a);
    dust(t,121,105); head(.34+.48*a);
    trace(u,.28,5,0); trace(u-.085,.18,2.5,10); trace(.5+u,.19,3.5);
    wash("strands",.52+.47*pulse(t*2));
    wash("etched",.94,beam(-264+1206*t,310,.55,113));
    wash("frame",1,spot(x,y,271));
    for(let i=0;i<23;i++) {
      const v=wrap(t*4+noise(i));
      star(...at(u-.15*v,v*36*noise(i+6)),10*(1-v),1-v,gold,v);
    }
    star(x,y,23,.94,gold,u*tau); star(536,206,26,bell(t,.64,.26),gold,-.3);
  }],
];

export const glowCollection = "Glow studies";
const groups = ["Soft light","Edge trails","Reflections","Sparks & filaments","Light compositions"];
export const glowStudies = lights.map(([title,seconds,ground,paint],i) => ({
  id:"glow-"+(i+1), collection:glowCollection, cut:"60 fps", title,
  fps:60, frameCount:Math.round(60*seconds), glow:groups[Math.floor(i/10)], ground:grounds[ground], paint,
}));

export function mountGlow(parent, study, {initialFrame=0, onFrame, onError, preview=false}={}) {
  const size = preview ? 360 : 800;
  const c = surface(size);
  const canvas = c.canvas;
  canvas.setAttribute("aria-hidden","true");
  parent.append(canvas);
  let frame=initialFrame, current=-1, disposed=false, playing=false, handle=0, start=0;
  let scene, masks;
  function draw(next) {
    frame = next;
    if (current === frame || !scene) return;
    current = frame;
    c.fillStyle = study.ground;
    c.fillRect(left,top,side,side);
    study.paint(scene,frame/study.frameCount);
    // Lock the lens interiors to the original black glass, even under a flare.
    c.fillStyle = "#000";
    c.fill(masks.lenses);
    onFrame?.(frame);
  }
  function animate(now) {
    if (!start) start=now-frame*1000/study.fps;
    draw(Math.floor((now-start)*study.fps/1000+.0001)%study.frameCount);
    handle=requestAnimationFrame(animate);
  }
  function play(enabled) {
    cancelAnimationFrame(handle);
    playing=enabled;
    start=0;
    if (enabled && scene) handle=requestAnimationFrame(animate);
  }
  source ??= readPortrait().catch(error => {source=undefined; throw error;});
  source.then(portrait => {
    if (disposed) return;
    if (!layers.has(size)) layers.set(size,makeLayers(size,portrait));
    masks=layers.get(size);
    scene=stage(c,masks);
    draw(frame);
    play(playing);
  }).catch(() => { if (!disposed) onError?.(); });
  return {
    play, seek:draw,
    dispose() {
      disposed=true;
      play(false);
      canvas.remove();
      canvas.width=canvas.height=0;
    },
  };
}
