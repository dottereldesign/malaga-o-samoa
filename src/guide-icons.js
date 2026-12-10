// Two inked layers let each small illustration move around its own detail.
const paper = "#fff0cd", gold = "#edbd68", lagoon = "#79bdbe", reef = "#428d8d";
const coral = "#cd785d", green = "#83a96e", leather = "#a66b48";
const path = (fill, d) => `<path fill="${fill}" d="${d}"/>`;
const line = d => path("none", d);
const disc = (fill, x, y, r) => `<circle fill="${fill}" cx="${x}" cy="${y}" r="${r}"/>`;
const wheels = disc("#51524a", 9, 23, 3) + disc("#51524a", 23, 23, 3)
  + disc(paper, 9, 23, 1) + disc(paper, 23, 23, 1);

const drawings = {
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
  locate: {
    base: disc(gold, 16, 17, 13) + disc(paper, 16, 17, 10.5) + line("M16 7v2m10 8h-2m-8 10v-2M6 17h2"),
    detail: path(coral, "m21 9-3 10-7 6 3-10Z") + path(reef, "m11 25 3-10 4 4Z") + disc(gold, 16, 17, 1.6), motion: "rotate(-38deg)",
  },
  filter: {
    base: path(paper, "m4 5 24-1 1 23-24 1Z") + line("M8 10h16M8 16h16M8 22h16"),
    detail: disc(coral, 12, 10, 2.6) + disc(reef, 21, 16, 2.6) + disc(gold, 14, 22, 2.6), motion: "translateX(3px)",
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
  detail.getAnimations().forEach(animation => animation.cancel());
  detail.animate([{ transform: "none" }, { transform: "var(--detail-motion)", offset: .4 }, { transform: "none" }],
    { duration: 650, easing: "ease-in-out" });
}
