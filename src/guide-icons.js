// Two inked layers let each small illustration move around its own detail.
const paper = "#fff0cd", gold = "#edbd68", lagoon = "#79bdbe", reef = "#428d8d";
const coral = "#cd785d", green = "#83a96e", leather = "#a66b48";
const path = (fill, d) => `<path fill="${fill}" d="${d}"/>`;
const line = d => path("none", d);
const disc = (fill, x, y, r) => `<circle fill="${fill}" cx="${x}" cy="${y}" r="${r}"/>`;
const wheels = disc("#51524a", 9, 23, 3) + disc("#51524a", 23, 23, 3)
  + disc(paper, 9, 23, 1) + disc(paper, 23, 23, 1);

const drawings = {
  laumei: {
    base: path(reef,"M7 17 1 14l3 5q-4 4-2 6 3 2 8-3l7 1q5 4 8 1l-4-6Z") +
      path(gold,"M3 17q4 10 18 5l4-6Z") + line("m5 20 14 1m-9-1 .5 2m5-1v2") +
      path("#71b375","M2 17Q3 6 12 6t11 11q-9 5-21 0Z") +
      path("#418674","m7 12 4-3 5 1 2 4-5 3-5-1Z") +
      line("m3 12 4 0m4-5v2m5 1 2-1m0 5h3m-8 3v2m-5-3-2 2") +
      path("#7ac499","M17 19q-3 0-6 6-3 6 3 4 7-3 7-9Z") + line("m17 23-3 3"),
    detail: path("#8bd4a4","M19 18q0-9 6-9 6 0 6 6 0 4-5 5l-5 1") +
      path("#ffe6ae","M22 19q3 2 8-1-2 4-8 3") + disc("#332c20",26,14,1.15) +
      disc("#f6ab77",23,16,.68) + path("#ffd26b","m21 10-3-1 1-2 2 0 1-3 2 2 3-1v3l-3 1-1 3Z"),
    motion: "translate(1px,-2px) rotate(9deg)",
  },
  swim: {
    base: path(reef, "M2 21q4-3 9 0 5-3 10 0 4-3 9 0v5q-5-3-9 0-4-3-10 0-4-3-9 0Z") + line("M5 28h5m8 0h6"),
    detail: path(gold, "M4 11Q1 5 7 5l17-2q5 0 4 7l-3-1q1-3-2-3L9 8q-4 0-2 3Z") +
      path(coral, "M3 10q6-2 11 0l5-1q5-3 10-1 2 10-6 9-3 0-5-5l-4 1q0 7-6 6-6-1-5-9Z") +
      path(lagoon, "m6 12 6-1q1 5-3 5-3 0-3-4Zm14-2 7-1q0 5-3 5t-4-4Z"), motion: "rotate(-7deg)",
  },
  hills: {
    base: path(green, "M2 25 13 7l5 8 5-4 7 14Z") + path(reef, "M2 25q3-9 12-6 5 2 11-1l5 7Z") +
      path(gold, "M9 27q12-6 6-10 11 5 1 10Z") + line("m7 18 5-3m10 1 2-2"),
    detail: disc(gold, 22, 6, 4) + line("m3 10 3-2 1-3m19 4 3-2"), motion: "translateY(-2px)",
  },
  fale: {
    base: path(leather, "M4 15h3v10h3V15h3v10h6V15h3v10h3V15h3v12H4Z") +
      path(paper, "M2 25h28v3H2Z") + path(coral, "M4 14h24v4H4Z") + line("M6 15l3 2 3-2 4 2 3-2 3 2 4-2"),
    detail: path(gold, "M2 15Q3 4 16 4t14 11H2Z") + line("M5 10h22M7 15l2-3m4 3 1-3m4 3-1-3m7 3-2-3M12 9l2-4m6 4-2-4"), motion: "translateY(-2px)",
  },
  market: {
    base: path(gold, "M3 15h26l-4 13H7Z") + line("M5 21h21M6 25h19M9 16l4 12m0-12 4 12m6-12-4 12m0-12-4 12"),
    detail: path(green, "M4 15 2 6q6-1 8 6Q8 4 12 3l3 12Z") + disc(coral, 22, 11, 5) +
      path(green, "m21 7-1-4 4 3 5-2-3 5Z") + disc("#ffd984", 14, 13, 4) + path(leather, "M2 15h28v3H2Z"), motion: "translateY(-2px)",
  },
  bed: {
    base: path(leather, "M3 7h3v11h21v-5h3v14h-3v-4H6v4H3Z") + line("M7 20h16"),
    detail: path(paper, "M6 13q0-4 4-4l5 2q2 5-1 7H6Z") + path(lagoon, "M13 12h10q4 0 4 4v2H13Z") +
      path(reef, "M15 12h5v7h-5Z") + line("m16 13 3 4m0-4-3 4"), motion: "translateY(-2px)",
  },
  taxi: {
    base: wheels + path(gold, "M2 22v-6l6-2 4-6h10l5 6 3 1v7H2Z") +
      path(lagoon, "m11 14 3-5h7l3 5Z") + line("M17 10v4M3 18h4m18 0h4M8 22a2 2 0 014 0m9 0a2 2 0 014 0"),
    detail: path(paper, "M13 8l1-4h6l1 4Z") + path("#443e32", "M13 16h2v2h-2Zm2 2h2v2h-2Zm2-2h2v2h-2Zm2 2h2v2h-2Z"), motion: "translateY(-1.5px)",
  },
  fuel: {
    base: path(coral, "M5 27V7q0-3 3-3h10q2 0 2 3v20Z") + path(paper, "M8 7h9v7H8Z") +
      path(leather, "M3 26h19v3H3Z") + line("M20 15q4 0 4 4v4q0 4 4 1V11M9 11l3 2 3-4"),
    detail: path(reef, "m27 13-3-3V6l-2-2 6 5v4Z") + path(gold, "M13 16q-6 7 0 7t0-7Z"), motion: "translate(1px,-1px)",
  },
  wifi: {
    base: path(paper, "M3 20h26v8H3Z") + path(lagoon, "M3 25h26v3H3Z") + line("M6 20v-6m20 6v-6M7 22h1m3 0h1"),
    detail: path(reef, "M2 8q14-12 28 0l-2 2Q16 0 4 10Zm6 4q8-7 16 0l-2 2q-6-5-12 0Z") + disc(gold,16,16,2), motion: "translateY(-2px)",
  },
  wc: {
    base: path(reef, "M3 7q0-2 2-2h22q2 0 2 2v18q0 2-2 2H5q-2 0-2-2Z") + line("M16 7v18"),
    detail: disc(paper, 10, 10, 2) + disc(paper, 22, 10, 2) +
      path(paper,"M7 14h6v6h-1v4H8v-4H7Zm13 0h4l2 7h-2v3h-4v-3h-2Z") + line("M10 20v4m12-3v3"), motion: "translateY(-1px)",
  },
  information: {
    base: path(leather, "M14 16h4v13h-4Z") + disc(lagoon, 16, 13, 11),
    detail: disc(paper, 16, 8, 1.8) + path(paper, "M13 12h5v6h2v2h-8v-2h2v-4h-1Z"), motion: "rotate(10deg)",
  },
  aid: {
    base: path(leather, "M10 10V5h12v5h-3V8h-6v2Z") + path(coral, "M3 12q0-2 2-2h22q2 0 2 2v13q0 2-2 2H5q-2 0-2-2Z") + line("M6 11v15m20-15v15"),
    detail: path(paper, "M14 13h4v4h4v3h-4v4h-4v-4h-4v-3h4Z"), motion: "scale(1.16)",
  },
  shield: {
    base: path(reef, "M5 7Q12 6 16 3q4 3 11 4v8q0 8-11 14Q5 23 5 15Z") + line("M7 9q6-1 9-3 3 2 9 3M9 21l7 5 7-5"),
    detail: path(gold, "m16 8 2 5 6 1-5 3 1 5-4-3-4 3 1-5-5-3 6-1Z"), motion: "rotate(15deg)",
  },
  ball: {
    base: disc("#f6e2b5", 16, 16, 13) + line("M4 12q12 4 16-8M7 24q8-12 21-12M5 9l18 17M16 29q3-10 13-10"),
    detail: path(coral, "m13 13 6-1 3 5-5 5-6-3ZM6 8l6-4-1 5-4 3Zm19 3 1-3 3 7-2 4ZM5 21l6 1 3 6-5-1Z"), motion: "rotate(24deg)",
  },
  sign: {
    base: path(leather, "M14 3h4v26h-4Z") + line("M10 29h12"),
    detail: path(gold, "M5 5h20l5 4-5 4H5Z") + path(lagoon,"M8 15h18v8H8l-6-4Z") + line("M9 9h11M12 19h10"), motion: "rotate(-6deg)",
  },
  marker: {
    base: path(green, "m2 24 8-4 10 3 9-4 1 7-9 4-11-3-7 3Z") + line("m10 24v3m10-2 1 4"),
    detail: path(coral, "M16 25Q7 15 7 11a9 9 0 1118 0q0 5-9 14Z") + disc(paper, 16, 11, 4), motion: "translateY(-3px)",
  },
  palm: {
    base: path(gold, "M2 25q9-7 18-3l10 4q-13 5-28-1Z") + path(leather, "M11 23q6-9 6-16l2 1q1 9-5 16Z") + line("m5 26 5 1m7-9-2-1"),
    detail: path(green, "M18 9Q10 1 6 7q6-1 10 4Q6 8 3 16q7-4 13-4-5 3-5 8l7-8q4 3 6 8 2-6-4-10 6 0 10 4-2-8-11-7 5-4 8-3-6-4-9 5Z"), motion: "rotate(-10deg)",
  },
  bus: {
    base: wheels + path(coral, "M3 11q0-3 4-3h18l4 8v6l-3 1-1-3H7l-1 3H3Z") + path(gold, "M3 16h25v3H3Z") + line("M5 7h18m-15-2h11"),
    detail: path(lagoon, "M6 10h4v5H6zm6 0h4v5h-4zm6 0h4v5h-4zm6 0 3 5h-3Z") + line("M4 21h2m20-3h2"), motion: "translateY(-2px)",
  },
  car: {
    base: wheels + path(reef, "m2 18 4-2 5-7h10l5 7 4 2v5h-4l-2-3H9l-2 3H2Z") + path(gold, "M3 17h4v3H3zm23 0h3v3h-3Z"),
    detail: path(lagoon, "m8 15 4-5h4v5Zm10-5h3l3 5h-6Z") + line("M17 17v4m2-4h2"), motion: "translateX(2px)",
  },
  calendar: {
    base: path(paper, "m4 7 23-2 2 22-23 2Z") + path(coral, "m4 7 23-2 .5 6-23 2Z") + line("m9 4 1 5m11-6 1 5"),
    detail: path(green, "m9 23 4-6 4 2 6-5") + disc(gold, 10, 23, 2) + disc(reef, 23, 14, 2), motion: "translate(-2px,2px)",
  },
  wallet: {
    base: path(leather, "M3 11 22 6l4 3v3l3 1v14l-24 1Z") + path(coral, "M4 13 27 10v15L5 27Z") + line("m7 16 15-2m-14 10 12-1"),
    detail: disc(gold, 17, 8, 5) + disc(paper, 17, 8, 2.7) + path(gold, "m21 16 8-1v6l-8 1Z") + disc(leather, 24, 19, 1), motion: "translateY(-3px)",
  },
  luggage: {
    base: path(leather, "M11 9V6q0-3 3-3h5q3 0 3 3v3h-3V6h-5v3Z") + path(gold, "M4 10q0-2 3-2h18q3 0 3 3v14q0 3-3 3H7q-3 0-3-3Z") + path(leather, "M8 9h3v18H8zm13 0h3v18h-3Z"),
    detail: path(paper, "m17 11 6 5-6 7-5-5 2-5Z") + disc(coral, 17, 14, 1) + line("m15 18 3 2"), motion: "rotate(13deg)",
  },
  plane: {
    base: path("#c6dfd7", "M2 24q0-3 4-3 1-6 7-5 4 0 5 5 5-1 6 4H3Z") + line("m5 28 6-1m-7-9 4-2"),
    detail: path(paper, "m4 16 8-5-1-7 3-1 4 6 7-5q5-3 5 1 0 2-9 9l2 9-3 2-5-8-6 3-4-1Z") + path(coral, "m6 16-3-3 2-1 5 2Z") + line("m23 8 3-2"), motion: "translate(-3px,2px) rotate(-5deg)",
  },
  ship: {
    base: path(lagoon, "M2 24q4-3 8 0 4-3 8 0 5-3 12-1v4q-5-1-9 1-5-2-10 0-4-2-9 0Z"),
    detail: path(coral, "M18 5h5l-1 6h-5Z") + path(paper, "m6 18 2-9 15 1 3 8Z") + path(lagoon, "M10 11h4v4h-5Zm6 0 4 1 1 3h-5Z") + path(reef, "m2 17 27 1-5 6H7Z") + line("m7 20 13 1"), motion: "translateY(-2px) rotate(-5deg)",
  },
  waves: {
    base: path(gold, "M22 3h5v22h-5Z") + line("m22 7 3 0m-3 4 2 0m-2 4 3 0") + path(reef, "M2 22q5-6 10-2t10 0q5-4 8-1v7q-5-1-9 1t-9-1q-5-2-10 1Z"),
    detail: path(lagoon, "M2 18q7 1 10-6 4-8 10-4-6 0-4 5 2 4 10 1-4 8-11 7-4-2-7 0t-8 0Z") + line("m4 24 5-1"), motion: "translate(-2px,1px)",
  },
  weather: {
    base: disc(gold, 12, 12, 6) + line("M12 2v2m-9 1 2 2m15-2-2 2M2 12h2m17 0h3"),
    detail: path("#d2e7dd", "M6 23q-1-5 4-6 1-7 8-6 5 1 6 6 6-1 6 5 0 3-4 3H10Z") + line("m11 27-2 2m9-2-2 2"), motion: "translateX(-3px)",
  },
  tickets: {
    base: path(reef, "m2 15 21-9 5 12-21 9Z") + line("m6 16 12-5"),
    detail: path(gold, "m4 10 24 3-.5 4q-4 0-3 3 0 1 3 2l-.5 4-24-3 .5-4q4 0 3-3 0-1-3-2Z") + line("m21 14-1 2m1 1-1 2m0 2-1 2") + path(coral, "m13 13 1 3 4 1-3 2v3l-3-2-3 1 1-4-2-2 4 0Z"), motion: "rotate(-8deg)",
  },
  journal: {
    base: path(leather, "m5 5 17-1 3 23-18 2Z") + path(paper, "m8 6 13-1 2 20-13 2Z") + line("m7 9-3 1m4 5-3 1m4 5-3 1m5-7 6-1m-5 5 4-.5"),
    detail: path(gold, "m14 22 2-6L26 4q1-1 3 1l1 2-11 13Z") + path(leather, "m14 22 2-6 3 4Z") + line("m19 16 8-10"), motion: "translate(2px,-3px)",
  },

};

export function guideIcon(name) {
  const { base, detail, motion } = drawings[name];
  return `<svg class="guide-icon" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" focusable="false"
    stroke="#443e32" stroke-width="1.15" stroke-linejoin="round" stroke-linecap="round" style="--detail-motion:${motion}">
    <g>${base}</g><g class="guide-icon-detail">${detail}</g></svg>`;
}

export function animateGuideIcon(button) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const detail = button.querySelector(".guide-icon-detail");
  if (!detail) {
    button.querySelector("svg")?.animate([{scale:1}, {scale:.85}, {scale:1}], {duration:350, easing:"ease-out"});
    return;
  }
  detail.getAnimations().forEach(animation => animation.cancel());
  detail.animate([{ transform: "none" }, { transform: "var(--detail-motion)", offset: .4 }, { transform: "none" }],
    { duration: 650, easing: "ease-in-out" });
}
