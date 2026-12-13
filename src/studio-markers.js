import {visitorServices} from "./visitor-services.js";
import "./studio-markers.css";
import "./studio-signs.css";

const outlines = {
  "Beach": "M2 27Q9 21 16 23Q23 22 30 27H2ZM14 23Q18 18 18 11M19 22Q21 17 20 11M18 11Q9 11 7 18Q6 11 14 9Q10 7 5 10Q10 3 18 8Q19 3 26 3Q22 6 22 9Q29 9 30 15Q25 11 22 12Q26 15 25 19Z",
  "Freshwater pool": "M3 20L6 11L11 5L20 4L27 11L29 20M9 17Q16 3 23 17M2 22Q6 20 10 22T18 22T26 22L30 21M7 27Q10 25 14 27T23 27",
  "Culture": "M2 16Q5 6 14 5L16 3L18 5Q27 6 30 16ZM6 16V26M26 16V26M16 16V26M2 27H30M10 12L13 8M22 12L19 8",
  "Ferry": "M3 18H30L26 24M7 24L3 18M7 18V10H25V18M12 10V6H20V10M16 6V2M12 14H13M19 14H20M2 27Q6 24 10 27T18 27T26 27L30 26",
  "Volcanic heritage": "M2 28L9 17L12 10H20L24 18L30 28ZM9 17L14 15L17 21L19 15L24 18M14 6Q11 5 15 2M20 6L21 4",
  "Waterfall": "M3 20L6 6H24L29 20M11 6Q14 10 10 20M16 6V17M21 6Q19 12 23 20M3 25Q6 21 10 23Q16 19 22 23Q26 21 29 25Q22 31 3 25Z",
  "Coastal garden": "M13 12Q2 13 2 21Q2 29 15 29T30 21Q30 17 27 15M10 18Q5 22 12 24M14 21L20 3M22 21L28 3M19 6H26M17 11H25M16 16H23",
  "Garden walk": "M16 16Q6 20 5 13Q3 10 10 8Q9 1 15 3Q20 1 21 7Q28 4 27 11Q30 15 23 15Q22 21 16 16ZM15 12L19 9M14 29Q4 28 3 20Q10 20 14 26V18M15 29Q26 29 29 20Q20 20 15 29Z",
  "Forest hike": "M2 27L10 11L14 17L21 5L30 27ZM10 27Q9 23 16 21Q24 19 19 16M5 3a2 2 0 1 1-.01 0",
  "Market": "M2 15H30L25 27H7ZM15 19V23M21 19L20 23M9 19L10 23M6 15Q2 7 9 7Q12 7 14 12Q11 5 17 3Q21 6 19 11Q20 5 26 8Q30 12 26 15",
  "Lookout": "M2 21a6 6 0 1 0 12 0a6 6 0 1 0-12 0M18 21a6 6 0 1 0 12 0a6 6 0 1 0-12 0M3 18L7 6H12L14 21M29 18L25 6H20L18 21M14 14H18",
  "Coastal lookout": "M2 26L8 19L14 23L21 19L30 26M14 23Q14 13 5 8Q12 8 14 12Q13 6 19 3Q18 8 19 12Q23 6 28 6Q20 12 19 20M5 14V15M24 14V15"
};
const paint = color => color[0] === "#" || color === "none" ? color : `url(#${color})`;
const path = (d,fill,edge,width=.8) => d ?
  `<path d="${d}" fill="${paint(fill)}"${edge ? ` stroke="${paint(edge)}" stroke-width="${width}"` : ""}/>` : "";
const line = (d,edge,width=.8) => path(d,"none",edge,width);
const group = (transform,art) => `<g transform="${transform}">${art}</g>`;
const fade = (opacity,art) => `<g opacity="${opacity}">${art}</g>`;
const cache = new Map();
const ink = "#fff7d9", paper = "#272329";
const tools = [
    ["M5 7H27L19 17V24L13 26V17Z","M11 10H21L19 12H13Z","M3 9V3H9M23 3H29V9M3 23V29H9M23 29H29V23"],
    ["M6 16L25 7L16 26L14 18Z","M20 11L15 16L11 15Z","M3 9V3H9M23 3H29V9M3 23V29H9M23 29H29V23"],
];

function tool(type) {
  const [face,cut,engraving] = tools[type === "studio-locate" ? 1 : 0];
  const mark = path(face,ink)+line(engraving,ink,2.1);
  return `<svg aria-hidden="true" focusable="false" class="studio-symbol" viewBox="0 0 32 32" width="24" height="24" fill-rule="evenodd" stroke-linecap="round" stroke-linejoin="round">
    ${group("translate(.4 1.1)",fade(.3,mark))}${mark}${path(cut,paper)}</svg>`;
}

function sign(type) {
  function motif(color) {
    return outlines[type] ? line(outlines[type],color,2.65)
      : '<g fill="none" color="'+color+'" stroke="currentColor" stroke-width="2.1" transform="scale(1.3333)">'+visitorServices[type]+'</g>';
  }
  const picture = group("translate(3 3) scale(1.0625)",
    group("translate(.5 1.6)",motif("#140a0666"))
    +group("translate(-.5 -1)",motif("#fff9dc55"))
    +motif(ink));
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" stroke-linecap="round" stroke-linejoin="round" fill-rule="evenodd">${picture}</svg>`;
  return `<img class="studio-symbol sign-symbol" width="36" height="36" alt="" aria-hidden="true" draggable="false" src="data:image/svg+xml,${encodeURIComponent(source)}">`;
}

export function studioMarker(type) {
  if (type.startsWith("studio-")) return tool(type);
  if (!Object.hasOwn(outlines,type) && !Object.hasOwn(visitorServices,type)) type = "Other places";
  if (!cache.has(type)) cache.set(type,sign(type));
  return cache.get(type);
}
