// The guide uses the same muted inks, warm highlights, and outlined shapes as the navigation illustrations.
const drawings = {
  "Accommodation": `
    <path fill="#a96441" d="M6 15h3v11H6zm17 0h3v11h-3z"/>
    <path fill="#edbd70" d="M2 16Q5 9 16 4q10 4 14 12l-3 2-3-2-3 2-3-2-3 2-3-2-3 2-3-2-2 1Z"/>
    <path fill="none" d="m9 14 5-7m4 1 4 6M4 27h24"/>
    <path fill="#93c5b9" d="M9 21h14v4H9z"/>`,
  "Beach": `
    <path fill="#f0cc83" d="M3 25q7-5 16-3 6 1 10 5-13 3-26-2Z"/>
    <path fill="#c38552" d="M12 23q5-6 6-13l2 1q1 7-4 13Z"/>
    <path fill="#62ac75" d="M18 11Q10 10 6 16q0-8 10-8Q10 6 7 8q4-7 12 0 0-5 5-6 1 4-3 7 6-3 9 2-5-1-8 1 5 2 4 8-3-5-8-9Z"/>
    <path fill="none" stroke="#f6e1ab" d="m14 21 2 .6m.3-4.7 2 .8"/>
    <path fill="none" stroke="#347a80" d="m5 27 4 1m13-1 4-.5"/>`,
  "Freshwater pool": `
    <path fill="#96a982" d="M2 21 5 12l6-6 10-1 6 6 3 10-13 4Z"/>
    <path fill="#354e4a" d="m7 21 4-8 6-3 5 3 3 9Z"/>
    <path fill="#71cfcb" d="M3 22q6-5 15-3 6 1 11 4-2 5-14 5-8 0-12-6Z"/>
    <path fill="none" stroke="#e6fff4" d="M7 23q4-2 8-1m3 3 6-1"/>
    <path fill="none" stroke="#d7dfad" d="m6 14 5-6 4-1"/>`,
  "Culture": `
    <path fill="#c48350" d="M5 24h22v3H5zm3-12h2v12H8zm7 0h2v12h-2zm7 0h2v12h-2Z"/>
    <path fill="#dca85d" d="M2 15Q5 6 14 5l2-2 2 2q9 1 12 10-14 4-28 0Z"/>
    <path fill="none" stroke="#94643b" d="m8 13 3-5m4 6 1-6m7 6-2-5"/>
    <path fill="none" stroke="#fff0bb" d="M5 15q10 3 22 0"/>`,
  "Ferry": `
    <path fill="#b45240" d="m18 5 4 .4-.7 6h-4Z"/>
    <path fill="#fff0c9" d="m5 18 2-8 16 1 3 8Z"/>
    <path fill="#77c8ce" d="m9 12 4 .3-.4 3.6-4-.2zm7 .5 4 .2.8 3.5-5-.3Z"/>
    <path fill="#478996" d="m2 18 27 1-5 7-16-.8Z"/>
    <path fill="none" stroke="#f2d494" d="m7 20 15 1"/>
    <path fill="none" stroke="#38777d" d="M3 27q3 2 6 .3 3 2 6 0 3 2 6 0 4 2 7-.3"/>`,
  "Volcanic heritage": `
    <path fill="#7e806b" d="m2 26 6-9 5-9 8 1 3 8 6 9q-14 3-28 0Z"/>
    <path fill="#d48656" d="m11 11 2-3 8 1 .8 3-3 1 1 4-4-2-1 5-2-3 1-6Z"/>
    <path fill="none" stroke="#4a5650" d="m6 24 4-4m12-1 3 5m-12-1-2 2"/>
    <path fill="none" stroke="#a9a698" d="M16 5q-3-2 1-3m4 5q2-1 1-3"/>`,
  "Waterfall": `
    <path fill="#a5ae89" d="m3 22 2-15 5-3 11 1 5 6 3 12-12 3Z"/>
    <path fill="#6ec8ce" d="m10 6 10 1q-2 4 1 14l-12 1q4-11 1-16Z"/>
    <path fill="none" stroke="#f0ffed" d="M13 8q1 5-1 10m5-9q-1 5 1 10"/>
    <path fill="#78c6bb" d="M3 24q3-4 9-3l3-2 4 2q8 0 10 3-4 6-15 4-6 0-11-4Z"/>
    <path fill="none" stroke="#edf4c8" d="m9 25 5 1 6-1"/>`,
  "Coastal garden": `
    <path fill="#90ad68" d="M2 17q0-9 13-11 13-2 15 9 1 11-13 13Q3 29 2 17Z"/>
    <path fill="#4b9a9b" d="M6 18q0-6 9-8 10-2 11 5 1 7-9 9-10 2-11-6Z"/>
    <path fill="none" stroke="#c9efe1" d="m9 19 4 1 3-.5"/>
    <g fill="none" stroke="#68442e" stroke-width="2.2"><path d="m16 22 6-18m-2 19 6-18"/></g>
    <path fill="none" stroke="#e9b477" d="m22 8 3 .8m-4.4 3.1 3 .8m-4.3 3.1 3 .8m-4.4 3.1 3 .8"/>`,
  "Garden walk": `
    <g transform="translate(0 2)">
    <path fill="#70a879" d="M15 26q-10 0-11-8 7-1 11 6 3-9 13-9-1 8-13 11Z"/>
    <path fill="#dc7965" d="M13 17q-9 0-8-6 1-4 7-3-1-7 4-6 4 0 4 6 8-3 9 2 0 4-7 6 4 5 0 8-4 1-7-5-4 5-7 2-1-3 5-4Z"/>
    <path fill="#f3c34d" d="m15 14 7-6 2 2-8 6Z"/>
    <circle fill="#ffe7ac" cx="23" cy="8" r="2"/></g>`,
  "Forest hike": `
    <path fill="#a7be7a" d="m2 26 8-15 5 5 6-11 10 20q-14 5-29 1Z"/>
    <path fill="#669779" d="m15 16 6-11-1 9 3 2-2 6 3 3-10 2Z"/>
    <path fill="#f1dcab" d="M7 27q2-4 7-6 6-3 5-6 3 4-1 7l-6 5Z"/>
    <path fill="none" stroke="#d6e3a7" d="m5 23 4-7m14-4 2 4"/>`,
  "Market": `
    <path fill="#77a96c" d="M9 16Q5 7 11 5q5 4 3 9 2-9 8-10 2 6-4 11Z"/>
    <circle fill="#e9a44f" cx="21" cy="14" r="5"/>
    <path fill="#d29756" d="m3 15 26 1-5 11H8Z"/>
    <path fill="#f8d58c" d="m3 14 26 1-.5 3-25-1Z"/>
    <path fill="none" stroke="#875d39" d="m9 19 5 5 4-5 5 4m-15 2 5-6 5 5 5-5"/>`,
  "Lookout": `
    <path fill="#82a997" d="m3 21 5-15 6 1 1 15Zm14 0 2-14 6-1 4 14Z"/>
    <path fill="#e5c385" d="M12 12h8v5h-8Z"/>
    <circle fill="#4c7f85" cx="9" cy="22" r="6"/><circle fill="#4c7f85" cx="23" cy="22" r="6"/>
    <circle fill="#a2d9cb" cx="9" cy="22" r="3.5"/><circle fill="#a2d9cb" cx="23" cy="22" r="3.5"/>
    <path fill="none" stroke="#fff2cc" d="m7 22 2-2m12 2 2-2"/>`,
  "Coastal lookout": `
    <path fill="#77cbd0" d="M12 21q4-7-3-13 7-.5 8 5Q15 6 21 3q-2 5-1 8 4-6 9-5-8 6-8 16Z"/>
    <path fill="#797b69" d="m2 23 7-6 6 4 6-3 9 6-4 4H5Z"/>
    <path fill="none" stroke="#cff4e9" d="M3 26q4-2 7 0t7 0m-1-9 1-3"/>
    <path fill="none" stroke="#559fab" d="m8 5-2-1m18 9 3-1"/>`,
  "Tours & activities": `
    <path fill="#d49355" d="M14 27V5l2-1 1 23Z"/>
    <path fill="#d96f52" d="m16 5 12 3-6 3 5 3-11-2Z"/>
    <path fill="#719f76" d="m6 15 15 1-4 4-11-1Z"/>
    <path fill="#e9bc72" d="m14 21 10-1 3 2-3 2-10 1Z"/>
    <path fill="none" stroke="#684731" d="m9 17 5 .4m4 5 4-.4"/>`,
  "Airports": `
    <path fill="#f0e5c4" d="M13 12q1-9 3-10 3 1 3 10l10 7v3l-11-4-.3 5 4 3v2l-6-2-6 2v-2l4-3-.6-5-11 4v-3Z"/>
    <path fill="#86c8cf" d="M14 9q2-2 4 0l.4 3h-4.8Z"/>
    <path fill="none" stroke="#bd6445" d="m5 19 7-4m8 0 7 4"/>
    <path fill="none" stroke="#658d8f" d="m8 24-2 3m18-3 2 3"/>`,
  "Banks & ATMs": `
    <rect fill="#769e91" x="5" y="3" width="22" height="22" rx="2"/>
    <rect fill="#d4ecd4" x="8" y="6" width="13" height="7" rx="1"/>
    <path fill="none" stroke="#faf0c7" d="M24 7v1m0 3v1"/>
    <path fill="#3e6459" d="M8 16h16v3H8Z"/>
    <path fill="#dbca79" d="m11 17 11 .5-2 10-12-1Z"/>
    <circle fill="#e9df9e" cx="15.3" cy="22" r="2.4"/>`,
  "Bus stops": `
    <path fill="#394d4a" d="M6 24h4v4H6zm15 0h4v4h-4Z"/>
    <rect fill="#df9e52" x="4" y="5" width="24" height="20" rx="4"/>
    <path fill="#a4d9d5" d="M7 10h18v8H7Z"/><path fill="none" d="M16 10v8"/>
    <path fill="none" stroke="#875734" d="M10 7.5h12m-9 14h6"/>
    <circle fill="#ffe2a7" cx="8" cy="21.5" r="1.4"/><circle fill="#ffe2a7" cx="24" cy="21.5" r="1.4"/>`,
  "Fuel stations": `
    <path fill="none" stroke-width="2.5" d="M19 13q4 0 4 4v4q0 4 3 3t2-6v-7l-4-5"/>
    <path fill="#79a9a2" d="m24 6 4 4v4l-3-1Z"/>
    <rect fill="#d37558" x="5" y="4" width="15" height="22" rx="2"/>
    <rect fill="#d9ead5" x="8" y="7" width="9" height="7" rx="1"/>
    <path fill="none" stroke="#438887" d="m10 11 3-1 2 1"/>
    <path fill="#e4c083" d="M3 25h19v3H3Z"/>`,
  "Visitor information": `
    <path fill="#cb955b" d="M14 20h4v8h-4Z"/>
    <rect fill="#538d86" x="4" y="4" width="24" height="19" rx="3"/>
    <path fill="none" stroke="#bcdbbf" stroke-width=".8" d="M7 7h5m8 13h5"/>
    <circle fill="#fff0c1" stroke="none" cx="16" cy="9" r="1.8"/>
    <path fill="#fff0c1" stroke="none" d="M13 12h5v6h2v2h-8v-2h2v-4h-1Z"/>`,
  "Internet access": `
    <rect fill="#638c91" x="6" y="12" width="20" height="13" rx="2"/>
    <path fill="#b5dcd0" d="M9 15h14v7H9Z"/>
    <path fill="#e0b775" d="M6 24h20l4 4H2Z"/>
    <path fill="none" stroke="#457c80" stroke-width="2" d="M8 6q8-7 16 0m-13 3q5-4 10 0"/>
    <path fill="none" stroke="#faf1c9" d="M11 19l4-2m-2 9h6"/>`,
  "Medical care": `
    <path fill="#e7d1a1" d="M11 11V7q0-3 3-3h4q3 0 3 3v4h-3V7h-4v4Z"/>
    <rect fill="#61988a" x="3" y="10" width="26" height="17" rx="3"/>
    <path fill="#fff4d2" d="M14 13h4v3h3v4h-3v3h-4v-3h-3v-4h3Z"/>
    <path fill="none" stroke="#c7debb" d="M6 15v7m20-7v7"/>`,
  "Police stations": `
    <path fill="#638c9b" d="M16 3q5 4 12 4v7q0 9-12 15Q4 23 4 14V7q7 0 12-4Z"/>
    <path fill="none" stroke="#d9bd7e" d="M8 10q4 0 8-3 4 3 8 3v4q0 6-8 11-8-5-8-11Z"/>
    <path fill="#efc472" d="m16 10 1.8 3.1 3.6.5-2.5 2.6.6 3.5-3.5-1.6-3.3 1.6.5-3.5-2.5-2.6 3.6-.5Z"/>`,
  "Other places": `
    <path fill="#d87458" d="M16 29S6 19 6 12a10 10 0 1 1 20 0c0 7-10 17-10 17Z"/>
    <circle fill="#f5dcaa" cx="16" cy="12" r="6"/>
    <path fill="#699c90" d="m18.5 8.5-1.3 5-4.1 2.1 1.8-5Z"/>`,
  "Taxi stands": `
    <path fill="#3f5552" d="M5 22h4v5H5zm18 0h4v5h-4Z"/>
    <path fill="#edc366" d="m12 8 1-4h6l1 4Z"/>
    <path fill="#eebc59" d="m3 16 4-8h18l4 8v8H3Z"/>
    <path fill="#a3d5cf" d="m8.5 10 15 .1 2 5H6Z"/>
    <path fill="#fff0bd" d="M5 18h5v3H5zm17 0h5v3h-5Z"/>
    <path fill="none" d="M13 20h6"/>`,
  "Public toilets": `
    <rect fill="#769d92" x="3" y="5" width="26" height="22" rx="3"/>
    <rect fill="none" stroke="#c3dbc4" stroke-width=".85" x="5.5" y="7.5" width="21" height="17" rx="1.5"/>
    <path fill="none" stroke="#fff1c8" stroke-width="2.2" d="m7.5 12 1.5 8 2.2-5 2.2 5 1.5-8m9.2 1q-1.7-2.6-4-.8-2.8 2-1.5 6 .8 3 5.5 1.6"/>`,
  "Sports facilities": `
    <ellipse transform="rotate(-34 16 16)" fill="#d18954" cx="16" cy="16" rx="14" ry="8.8"/>
    <path fill="#eac591" d="M6 14q5 2 9 11l-3 1q-3-6-8-9Zm13-8 3-.6q2 6 6 9l-1 3q-5-4-8-11Z"/>
    <path fill="none" stroke="#744e38" d="m10 17 10-7"/>
    <path fill="none" stroke="#ffedc4" d="m12 14 2 3m2-5 2 3"/>`,
};

export function mapGlyph(name) {
  const drawing = drawings[name] || drawings["Other places"];
  return `<svg class="map-glyph" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="24" height="24" fill="none" stroke="#354c42" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${drawing}</svg>`;
}
