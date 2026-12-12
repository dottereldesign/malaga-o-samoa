// Tiny, self-contained SVG illustrations. Local paint servers make it safe to
// reuse any scene in a cluster, under a second pin, or in a gallery sample.
// The map gets one non-interactive image node for each miniature.
import {visitorServices} from "./visitor-services.js";

const paint = color => color[0] === "#" || color === "none" ? color : `url(#${color})`;
const path = (d,fill,edge,width=.8) => d ?
  `<path d="${d}" fill="${paint(fill)}"${edge ? ` stroke="${paint(edge)}" stroke-width="${width}"` : ""}/>` : "";
const line = (d,edge,width=.8) => path(d,"none",edge,width);
const oval = (x,y,rx,ry,color) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${paint(color)}"/>`;
const circle = (r,fill,edge,width=1) =>
  `<circle cx="20" cy="20" r="${r}" fill="${paint(fill)}" stroke="${paint(edge)}" stroke-width="${width}"/>`;
const rect = (x,y,w,h,r,color) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${paint(color)}"/>`;
const group = (transform,art) => `<g transform="${transform}">${art}</g>`;
const fade = (opacity,art) => `<g opacity="${opacity}">${art}</g>`;
const positions = {
  across: 'x2="1"', down: 'x2="0" y2="1"', diagonal: 'x2=".86" y2="1"',
  radial: 'cx=".32" cy=".2" r=".85"',
};
function grad(name, palette, direction = "down") {
  const kind = direction === "radial" ? "radialGradient" : "linearGradient";
  const colors = palette.split(" ");
  const stops = colors.map((color,i) =>
    `<stop stop-color="#${color}" offset="${Math.round(i*100/(colors.length-1))}%"/>`).join("");
  return `<${kind} id="${name}" ${positions[direction]}>${stops}</${kind}>`;
}

const foam = "#f7ffed";
const shade = "#132f31";
const sand = "#ffde88";
const gold = "#ffd665";
const soil = "#703119";

function palm(x,y,size) {
  return group(`translate(${x} ${y}) scale(${size})`,
    path("M-3 25Q2 16 1 1L3 1Q6 16 1 25Z","trunk","#432919",1)
    +line("M1 19H2M1 16H3M2 13H3M1 10H3","#f2c37a")
    +path("M1 0Q-8 -1 -10 7Q-10 0 -4 -1Q-9 -3 -13 0Q-10 -6 -2 -4Q-6 -9 -8 -8Q-2 -12 3 -4Q5 -9 13 -8Q7 -6 6 -3Q14 -4 15 3Q11 -1 6 0Q12 3 10 10Q7 2 3 1Q1 3 -1 10Q-5 4 1 0","leaf","#164734",.85)
    +line("M1 -2Q-2 -4 -7 -3M3 -3Q4 -5 8 -7M4 -2Q8 -3 11 -1M1 1L-2 5","#bde652",1)
    +oval(1,1.2,1.5,1.2,soil)+oval(4,1.5,1.3,1.6,"#b27626"));
}
const rocks = path("M2 28L6 22L12 24L19 21L23 24L30 21L38 27L34 30Q21 34 3 31Z","rock",shade)
  +path("M3 27L7 23L12 25L6 25ZM13 26L18 22L21 24L18 23ZM27 25L30 22L34 25L30 24Z","#b6b59b");
const grove = path("M3 27Q0 20 6 19Q3 15 9 13Q11 6 18 10Q22 5 26 9Q33 6 33 14Q38 16 36 20L38 27Z","leaf",shade)
  +line("M8 16L10 14L11 15M13 12L15 11M25 10L27 12L30 10M31 14L33 17M6 22L8 24","#c2e658",1.4);
const spray = path("M2 30Q5 27 12 30Q16 26 24 29Q27 27 36 28Q34 31 29 30Q22 34 19 31Q12 33 8 31Z",foam);
const scenes = {
  Beach: () =>
    path("M3 30Q9 26 15 26L19 23L26 25Q32 25 38 30Q31 35 12 33Z","sand",soil)
    +line("M6 30Q14 27 22 28L29 30M13 31L23 32",foam,1.3)
    +palm(27,12,.61)+palm(17,9,.87),
  "Freshwater pool": () => grove
    +path("M2 26L4 17L11 12L16 7L28 11L34 15L38 27L30 30L10 29Z","rock",shade)
    +path("M8 26Q9 15 18 13Q28 12 31 26Z","#092327","#916d50",1)
    +path("M4 26Q13 19 22 22Q31 23 36 28Q28 34 14 34L4 31Z","tide")
    +line("M9 26Q13 24 20 25M16 29H29M11 31H17",foam,1.35)
    +path("M3 20L8 14L14 12L15 16L13 14L9 18L7 16ZM23 10L30 11L35 17L30 15L29 20L28 15Z","leaf"),
  "Culture": () =>
    path("M4 30L4 26H7V18H10V27H14V17H17V27H23V17H26V27H30V18H33V27H36V30Z","trunk",soil)
    +path("M2 18Q5 8 15 6L20 3L24 6Q35 9 38 18Q22 23 2 18Z","thatch",soil,1.4)
    +line("M6 17L10 11M10 18L14 10M15 18L17 9M20 18V9M26 18L23 9M31 17L27 10M35 16L30 11",soil,1.1)
    +line("M5 16Q19 20 35 16M7 28H32",sand,1.2),
  Ferry: () =>
    path("M4 25L7 14L12 14L13 9L20 9V2H22V9H27V13H32L36 23Z","#fffde7","#163b5c",1.1)
    +path("M21 2L30 4L21 7ZM2 21L38 18L33 27L26 31L9 29Z","coral","#792e20")
    +path("M5 25L35 22L31 28L10 30Z","#0d3755")
    +path("M15 11H25V13H15ZM9 16H13V19H9ZM15 16H19V19H15ZM21 15H25V18H21ZM27 15H31V18H27Z","#175277")
    +line("M5 24L35 21M9 29Q16 26 21 29L28 28Q34 30 37 25",foam,1.3)
    +spray,
  "Volcanic heritage": () =>
    path("M2 30L9 23L15 11L24 10L30 21L38 29Q21 35 2 30Z","rock","#2d2432")
    +path("M9 29L16 15L15 24ZM22 30L22 16L28 29ZM26 15L35 28L31 28Z","#271d23")
    +path("M13 15L15 10L24 10L29 21L24 15L22 22L18 15L12 23L15 14Z","coral")
    +line("M15 11L23 11L26 16M20 13L22 18M16 13L14 17",gold,1.3)
    +path("M19 10Q12 7 18 5Q12 0 21 1Q27 3 22 5Q26 7 20 8L21 10Z","#dfdad0","#716367",.65),
  Waterfall: () => grove
    +path("M5 18L11 10L27 12L34 17L34 29L4 30Z","rock",shade)
    +path("M12 11H27Q25 18 31 27L36 30Q19 36 6 30L10 27Q17 17 12 11","tide","#1e7b98",.8)
    +path("M13 11H27L25 14L23 13L25 25L21 20L20 13L18 15L15 25L16 15Z",foam)
    +line("M14 12L24 12M18 15L15 25M21 15L22 22M12 27L10 23M28 27L32 23",foam,1.1)
    +spray,
  "Coastal garden": () =>
    path("M3 21Q6 9 19 10Q32 8 37 21L35 29Q19 38 4 29Z","rock",shade)
    +oval(20,21,17,11,"leaf")+oval(20,22,13,8,"#093945")+oval(20,24,11,5,"tide")
    +line("M10 22Q6 16 19 14L15 16M15 28Q20 29 26 26",foam,1.1)
    +line("M18 25L24 4M26 25L32 4M23 7H31M22 12H30M20 17H28M19 22H27",soil,3.2)
    +line("M17 25L23 4M25 25L31 4M23 7H30M22 12H29M20 17H27M19 22H26",gold,1.6),
  "Garden walk": () =>
    path("M19 32Q6 33 3 19Q16 18 19 27Q26 18 37 18Q36 30 19 32","leaf","#104131")
    +path("M18 21Q10 28 8 19Q0 10 12 9Q12 0 21 5Q30 0 30 10Q41 13 31 20Q27 28 18 21Z","coral","#8c1c2c",1)
    +line("M10 14L19 16L15 9M20 16L27 10M21 17L27 19M17 18L12 21","#91132c",1.7)
    +line("M20 16L28 8",sand,2.1)+oval(28,8,3,2.5,gold),
  "Forest hike": () =>
    path("M2 30L6 18L13 12L18 16L26 4L38 29Z","leaf",shade)
    +path("M5 26L13 14L10 23ZM14 27L25 7L22 20L28 29Z","#b3c535")
    +path("M9 32Q12 26 19 25Q28 21 23 18Q33 21 23 26Q17 28 16 33Z","sand")
    +line("M16 32L21 27L25 25M26 9L28 13","#f4f3a7",1.3),
  "Coastal lookout": () =>
    rocks+path("M16 27Q18 20 6 9Q15 9 18 17Q15 8 25 3Q22 12 22 15Q28 7 36 7Q24 17 24 27","tide","#1185b8")
    +line("M20 24Q19 14 23 7M17 22L11 12M25 19Q29 13 33 12",foam,1.5)
    +oval(8,16,1.7,2,foam)+oval(15,6,2,2,foam)+oval(28,8,1.7,2.2,foam)+oval(31,18,2,2,foam)+spray,
  Market: () =>
    path("M3 15L37 15L31 31L8 31Z","thatch",soil,1.2)
    +path("M12 16Q2 7 12 5L16 11Q19 0 24 3L21 13L31 8Q32 14 23 17Z","leaf",shade)
    +oval(10,14,5,5,"coral")+oval(22,14,4,4,"sand")+oval(30,13,5,5,"coral")
    +line("M6 17H34M8 21H32M10 25H30M11 29H29",soil,1.3)
    +line("M12 19L15 30M19 19V30M27 19L24 30M5 17H35",gold,1.7),
  Lookout: () =>
    path("M3 19L7 6H15L18 13H22L25 6H33L37 19V25H3Z","rock","#0c283a",1.4)
    +line("M9 8H14M26 8H31M17 16H22",gold,1.8)
    +[10,30].map(x=>oval(x,22,8.8,8.8,"#192630")+oval(x,22,6.8,6.8,gold)
      +oval(x,22,5.7,5.7,"tide")+oval(x-1.5,20,2.5,2,foam)).join(""),
};

function panorama(type, art, id) {
  const sunset = id === "pin-snapshot";
  const sky = sunset ? "ef9653 ffc471 fff1bb" : "47a1d4 a5e7f4 fff8ce";
  const defs = grad("sky",sky)+grad("leaf","b0d252 448f29 0d4520","diagonal")
    +grad("tide","98fffb 10bcd0 006588")+grad("sand","fff2bf fbc375 b36b34")
    +grad("trunk","51271c d49239 63311a","across")+grad("coral","ffb63b ff5725 a20928","diagonal")
    +grad("rock","999785 475152 241d1d","diagonal")+grad("thatch","fff1b4 c47929 6a2e12","diagonal");
  const [base,accent,light,,color,second] = art;
  const feature = scenes[type] ? scenes[type]() :
    group("translate(3 2) scale(1.07)",
      path(base+accent,shade,foam,3.1)+path(base+accent,shade,shade,1.6)
      +path(base,color)+path(accent,second)+path(light,foam));
  if (id === "pin-habitat") {
    const island = oval(20,31.5,18.6,7,"#172d37")
      +oval(20,29,19,8,"tide")+oval(20,28,16,6,"sand")
      +line("M2 29Q6 35 15 35M32 34L38 29M12 24Q20 22 29 24",foam,1.3);
    return defs + island + feature;
  }
  const horizon = rect(0,0,40,40,0,"sky")+oval(10,10,4,4,"#fffae0")
    +path("M0 23Q7 15 16 22Q28 15 40 21V29H0Z",sunset?"#8e7164":"#488b83")
    +rect(0,23,40,18,0,"tide")+line("M0 25H8M26 25H40M11 33H20M30 31H39",foam,1);
  if(id === "pin-glass") {
    const dome = '<clipPath id="disk"><circle cx="20" cy="20" r="18"/></clipPath>';
    return defs + dome + circle(19,"tide","#153043",1.4)
      + `<g clip-path="url(#disk)">${horizon}${group("translate(3 3.5) scale(.87)",feature)}</g>`
      + circle(18,"none","#a2f7ff",1.3)
      + fade(.32,path("M5 13A18 18 0 0 1 34 8Q23 20 5 13",foam))
      + line("M6 12Q9 6 16 5M34 25Q31 33 23 35","#ffffff",1.65)
      + oval(20,4,1.4,1,foam);
  }
  return defs + group("rotate(-6 20 20)",
    rect(2,4,36,34,1,"#402d20")+rect(2,2,36,34,1,"#fff6df")
    +rect(4,4,32,27,0,"#693e2f")
    +group("translate(4.5 4.5) scale(.775 .65)",horizon)
    +group("translate(4.5 5.5) scale(.775)",feature)
    +line("M13 33.5H19M21 33.5H26","#bfa78e"));
}

// The same photographic light comes from the upper left. Layered bevels
// and a pair of displaced silhouettes give inlay and tooling some depth at
// 36 px without blur kernels or permanently animated effects.
function inlay(type, art, x,y,size,front,detail,light,edge,glint,etched=false) {
  const [base, accent, high, outline] = art;
  function motif(a,b,c) {
    if (etched) {
      const mark = outline ? line(outline,a,2.65)
        : `<g fill="none" color="${a}" stroke="currentColor" stroke-width="2.1" transform="scale(1.3333)">${visitorServices[type]}</g>`;
      return mark;
    }
    const ladder = "M14 21L20 3M22 21L28 3M19 6H26M17 11H25M16 16H23";
    return path(base,a) + path(accent,b) + path(high,c)
      + (type === "Coastal garden" ? line(ladder,c,4)+line(ladder,a,2.3) : "");
  }
  return group(`translate(${x} ${y}) scale(${size/32})`,
    group("translate(.5 1.6)",motif(edge,edge,edge))
    +group("translate(-.5 -1)",motif(glint,glint,glint))
    +motif(front,detail,light));
}
const materials = {
  "pin-nacre": (type,art) => {
    const shell = "M12 35L2 20Q0 15 4 13Q4 7 10 7Q12 2 16 4Q20 0 24 4Q30 2 31 7Q37 7 36 13Q41 15 38 20L28 35L29 38H11Z";
    return grad("pearl","e3c2b8 fffae9 d4fbf4 f5d8e7 efefd6 afc8d3","diagonal")
      +grad("ink","12526e 0f2b49")
      +path(shell,"#5d6779","#40404e",1.3)
      +group("translate(0 -1)",path(shell,"pearl","#fffce9",1))
      +fade(.44,line("M4 13L15 31M10 7L17 33M16 4L19 33M24 4L21 33M31 7L23 33M36 13L25 31","#8d8888",1))
      +fade(.9,line("M5 13L14 28M11 7L16 28M17 4L19 29M25 4L21 30M32 7L23 30M37 13L24 31","#ffffff",1.4))
      +oval(20,19,13,12,"pearl")
      +path("M13 35Q20 30 27 35L27 36H13Z","#d4b391")
      +line("M13 35Q20 31 27 35",foam,1.4)
      +inlay(type,art,7.5,6.5,25,"ink","#206183","#e2ffff","#639491","#ffffff");
  },
  "pin-teak": (type,art) => {
    const board = "M2 5L9 4L24 4L32 3L39 16L33 29L18 30L2 29L2 22L4 21L1 20Z";
    const post = path("M15 1H22V38L15 39Z","post",soil,1.2);
    return grad("post","602e0c bd6a30 693211","across")
      +grad("timber","d59a53 9a4d21 80401b 693215 9c5628")
      +post+group("translate(0 1.8)",path(board,"#4e2311","#432514",1.5))
      +path(board,"timber","#572818",.9)
      +line("M3 6L14 5L32 4L37 14M4 27L12 28L32 27","#edba73",1.25)
      +fade(.8,line("M4 8L15 7L21 9L34 7M4 11L16 12M4 16L13 16L24 14L35 15M6 19L25 21L34 18M3 24L24 23L32 24","#512111",.75))
      +line("M5 14H14M23 25L32 26M22 11H32M18 33V37","#c97e40")
      +oval(5,17,1.5,1.5,"#432111")+oval(5,16,1.1,1.1,gold)
      +inlay(type,art,7,4,25,"#fffae2","#ffeaae","#734316","#3f1a0b","#552214");
  },
  "pin-lava": (type,art) => {
    const shape = "M2 27L1 18L4 9L11 4L22 2L33 7L39 16L37 26L29 35L17 38L7 34Z";
    return grad("basalt","77757a 35353d 1f1e22 101117","radial")
      +grad("copper","fff1c1 ffe3a2 ffad69 ff9643","diagonal")
      +path(shape,"basalt","#101322",1.6)
      +path("M1 18L4 9L11 4L22 2L30 6L17 5L5 11Z","#afa69f")
      +path("M11 32L20 35L33 30L36 24L32 28L37 13L39 16L37 26L29 35L17 38Z","#080d12")
      +line("M7 10L11 8L16 7M9 32L18 35M35 16L35 19","#777272",.85)
      +line("M6 16L5 17M12 7L13 7M30 10L30.2 10M32 27L32.3 27M9 29L10 29M26 32L26.2 32M6 24L6 24.2M17 33L17.3 33","#16171a",2.4)
      +line("M6 17L6 17.6M13 8L13.3 8M27 33L27.7 33M10 30L10.5 30","#978878",.8)
      +inlay(type,art,5.5,5.5,29,"copper","#ff914c","#241b1e","#672812","#170f0b");
  },
  "pin-frond": (type,art) => {
    const leaf = "M6 32Q-1 23 6 12Q10 4 22 4Q31 5 38 1Q35 8 36 14Q37 27 24 34Q15 38 6 32Z";
    return grad("green","93ce48 377323 0e4d27 082c1c","diagonal")
      +path(leaf,"green","#082f25",1.5)
      +path("M5 20Q6 8 22 5Q33 6 38 1L36 5L29 8Q11 8 5 20Z","#b8de47")
      +line("M4 34L18 20L29 13L37 3M9 29L19 28L29 24M10 28L10 18L13 12M16 22L24 23L33 16M17 20L17 13L19 8M23 17L30 16L34 11M24 17L25 10L27 8","#6b9744")
      +path("M2 37L5 36Q8 30 12 27L10 27Z","#deb668",soil,.75)
      +inlay(type,art,7.5,7,25,foam,foam,foam,"#123d17","#123d17",true);
  },
  "pin-brass": (type,art) =>
    grad("gold","faf2bb b05a18 f5b74d fff9c2 d69934 7c410f","diagonal")
    +grad("metal","fff6c9 f0bf63 bf8329","radial")
    +grad("bronze","9b501b 5d3011 2f1d11","diagonal")
    +circle(19,"gold","#593210",1.4)
    +circle(15.8,"metal","#8c531c",.9)
    +circle(14.6,"none","#fff2b1",.8)
    +'<circle cx="20" cy="20" r="17.6" fill="none" stroke="#94521d" stroke-dasharray=".45 2.2" stroke-width="1.45"/>'
    +line("M2 16A18 18 0 0 1 15 2M38 21A18 18 0 0 1 30 35","#fffbdb",1.3)
    +inlay(type,art,6.2,6.2,27.6,"bronze","#804018",gold,"#fff5bd","#743e12"),
  "pin-clay": (type,art) => {
    const sherd = "M3 8Q5 3 11 3L19 2L24 4L30 3Q34 3 36 8L38 20L36 32Q34 37 29 37L16 38L6 36Q2 35 2 28L3 17Z";
    return grad("clay","ffbe81 c66836 9c4421 6c2616","radial")
      +grad("rim","d48145 f4aa6b ffb57b c26232 a84b20","diagonal")
      +path(sherd,"rim","#6d2c14",1.6)
      +path("M4 11Q5 5 10 6L31 6Q35 6 35 12L34 30Q34 34 29 34H9Q6 33 6 29Z","clay","#8f3715",1.1)
      +line("M5 15L5 8L11 4L20 3L23 5M16 36L28 35L33 33","#ffcb93")
      +line("M9 8H9.2M19 8H19.1M31 8H31.1M8 31H8.1M30 30H30.1M32 21H32.1","#823411",1.65)
      +inlay(type,art,6,6,28,"#fff0c2",sand,soil,"#4c180a","#8a3318",true);
  },
  "pin-rope": (type,art) => {
    const sail = "M20 2L35 9L35 27Q33 33 20 39Q8 33 5 27V9Z";
    return grad("canvas","fffce5 fdf5d8 fffef4 d5bea3","diagonal")
      +path(sail,"canvas","#422918",4)
      +fade(.4,line("M11 10L11 29M15 8L15 32M20 5V35M25 8V32M29 10V30M8 13H31M9 16H32M9 20H32M9 24H32M12 28H29","#c7b393",.75))
      +line(sail,"#a77638",3.2)
      +`<path d="${sail}" stroke="#ffedb2" stroke-width="2.8" stroke-dasharray="1.8 2" fill="none" stroke-linecap="butt"/>`
      +line("M8 12L19 7L32 12M11 28L20 34L29 28","#ab3b26",1.45)
      +inlay(type,art,7,6.5,26,"#122d51","#295584",foam,"#b49b7f",foam);
  },
};

// Keep a familiar funnel and bearing arrow, with the casting, grain or
// folded surface of each material cut into the mark in negative space.
const actions = {
  "pin-habitat": [
    ["M2 5H30V9L20 19V26L12 30V19L2 9Z", "M4 7H28V9H4ZM10 12H23L18 16H14Z"],
    ["M5 12A11 11 0 1 1 27 12Q27 19 16 28Q5 19 5 12","M11 12A5 5 0 1 0 21 12A5 5 0 1 0 11 12","M9 23Q1 24 4 27Q16 32 28 27Q31 24 23 23"],
  ],
  "pin-nacre": [
    ["M2 6Q16 1 30 6Q28 14 19 19V26L13 29V19Q4 14 2 6","M5 7Q16 3 27 7Q16 11 5 7M8 10L13 12L15 18ZM23 10L19 12L17 18Z"],
    ["M2 15L30 2L17 30L13 19Z","M8 15L25 7L14 17ZM18 18L25 9L17 23Z"],
  ],
  "pin-teak": [
    ["M2 4H30V9H2ZM5 11H27L19 20V27L13 29V20Z","M7 6H26V7H7ZM11 14H21L19 16H13Z"],
    ["M16 1L20 12L31 16L20 20L16 31L12 20L1 16L12 12Z","M16 6V16L13 13ZM6 16H16L13 19ZM16 26V16L19 19ZM26 16H16L19 13Z"],
  ],
  "pin-glass": [
    ["M2 7Q2 1 16 1Q30 1 30 7L19 20V27L13 30V20Z","M5 6Q16 2 27 6Q16 10 5 6M7 10L12 12L15 19Z"],
    ["M16 1Q5 14 5 19A11 11 0 1 0 27 19Q27 14 16 1","M10 20A6 6 0 1 1 22 20A6 6 0 1 1 10 20M16 16A3 3 0 1 1 16 22A3 3 0 1 1 16 16", "M16 12V9M7 19H3M25 19H29"],
  ],
  "pin-lava": [
    ["M2 4H30L19 18H13ZM13 20H19V27L13 30Z","M7 6H25L23 9H9Z"],
    ["M6 7L11 2H21L26 7V16L16 30L6 16Z","M10 9L14 6H18L22 9V14L18 17H14L10 14ZM14 10H18V14H14Z"],
  ],
  "pin-frond": [
    ["M2 3Q11 7 16 4Q21 1 30 4L19 19V27L13 30V19Z","M6 7Q13 11 20 6L26 6L22 9L11 11Z"],
    ["M2 15Q11 4 30 2Q28 23 17 30L14 18Z","M8 14L26 6L15 16ZM24 12L18 23L17 18Z"],
  ],
  "pin-brass": [
    ["M2 4H30V8H2ZM4 10H28L20 18H12ZM12 20H20V27L12 29Z","M8 12H23L18 15H12Z"],
    ["M22 6L17 18L9 25L14 13Z","M16 14L20 9L17 16Z","M3 16A13 13 0 1 0 29 16A13 13 0 1 0 3 16M3 16H6M16 3V6M26 16H29M16 26V29"],
  ],
  "pin-snapshot": [
    ["M5 7H27L19 17V24L13 26V17Z","M11 10H21L19 12H13Z","M3 9V3H9M23 3H29V9M3 23V29H9M23 29H29V23"],
    ["M6 16L25 7L16 26L14 18Z","M20 11L15 16L11 15Z","M3 9V3H9M23 3H29V9M3 23V29H9M23 29H29V23"],
  ],
  "pin-clay": [
    ["","","M3 5H29V9L19 19V26L13 29V19L3 9ZM3 9H29"],
    ["","","M6 12A10 10 0 1 1 26 12Q26 18 16 29Q6 18 6 12M12 12A4 4 0 1 0 20 12A4 4 0 1 0 12 12"],
  ],
  "pin-rope": [
    ["M2 4H30V10L19 19V27L13 30V19L2 10Z","M4 9H28V11H4ZM5 5H8L7 8H4ZM12 5H15L14 8H11ZM19 5H22L21 8H18ZM26 5H29L28 8H25Z"],
    ["M16 2L29 28L16 23L3 28Z","M15 9L15 20L8 23Z"],
  ],
};
function tool(type,{id,ink,paper}) {
  const [face,cut,engraving] = actions[id][type === "studio-locate" ? 1 : 0];
  const mark = path(face,ink)+line(engraving,ink,id === "pin-clay" ? 2.85 : 2.1);
  return `<svg aria-hidden="true" focusable="false" class="studio-symbol" viewBox="0 0 32 32" width="24" height="24" fill-rule="evenodd" stroke-linecap="round" stroke-linejoin="round">
    ${group("translate(.4 1.1)",fade(.3,mark))}${mark}${path(cut,paper)}</svg>`;
}

export function naturalMarker(type,style,art) {
  const {id} = style;
  if (type.startsWith("studio-")) return tool(type,{...style,id:style.sign ?? id});
  // Signs share their backing with the cluster count. Fit the inlay into
  // the same printable area, independent of the shape of the board.
  const picture = style.sign
    ? inlay(type,art,3,3,34,style.ink,style.accent,style.paper,"#140a0666","#fff9dc55",style.etched)
    : materials[id] ? materials[id](type,art) : panorama(type,art,id);
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" stroke-linecap="round" stroke-linejoin="round" fill-rule="evenodd">${picture}</svg>`;
  return `<img class="studio-symbol ${style.sign ? "sign-symbol" : "natural-pin"}" width="36" height="36" alt="" aria-hidden="true" draggable="false" src="data:image/svg+xml,${encodeURIComponent(source)}">`;
}
