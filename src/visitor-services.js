// Original 24-unit line drawings for the visitor-service filters.
export const visitorServices = {
  "Accommodation": '<path d="M3 19V7m18 12v-7H3m2 0V8h5v4m2 0V8h6a3 3 0 0 1 3 3M3 16h18"/>',
  "Tours & activities": '<path d="M14 13V3l7 2-7 3"/><ellipse cx="6" cy="13" rx="1.8" ry="3.1" transform="rotate(-25 6 13)"/><path d="m7 18 1 1"/><ellipse cx="12" cy="17" rx="1.7" ry="2.7" transform="rotate(20 12 17)"/><path d="m11 21-.4 1"/>',
  "Airports": '<path d="M12 2v4l8 6v2l-8-3-8 3v-2l8-6m0 5v5m-3 1 3-2 3 2M4 21h5m6 0h5"/>',
  "Banks & ATMs": '<path d="M2 10V5h20v5M5 9h14M6 9v11h12V9"/><circle cx="12" cy="14" r="2.4"/><path d="M9 17.5h.1"/>',
  "Bus stops": '<rect x="2" y="6" width="13" height="13" rx="3"/><path d="M3 13h11M5 19v2m7-2v2m7 0V7"/><rect x="17" y="3" width="5" height="5" rx="1"/><path d="M5.5 16h1m4 0h1"/>',
  "Fuel stations": '<path d="M2 21h13M4 20V4h9v16m1-10h1q2 0 2 3v3a2 2 0 0 0 4 0V9l-4-5"/><path d="M6 7h5v4H6zm13-1v4h2"/>',
  "Visitor information": '<path d="M3 14h18v3H3zm2 3v4m14-4v4M10 11h4m-2 0V7h-2"/><circle cx="12" cy="3.5" r="1"/>',
  "Internet access": '<path d="M5 3.8q7-5 14 0M8 6.5q4-3 8 0m-5 2h2"/><rect x="5" y="11" width="14" height="7" rx="1"/><path d="m5 18-3 3h20l-3-3"/>',
  "Medical care": '<path d="M5 3H3v4a5 5 0 0 0 10 0V3h-2M8 12v3a5 5 0 0 0 10 0v-2"/><circle cx="18" cy="10" r="3"/>',
  "Police stations": '<path d="M12 2q4 3 9 3v6q0 7-9 11-9-4-9-11V5q5 0 9-3Z"/><path d="m7 11 5-4 5 4m-8 4v-4h6v4m-4 0v-2h2v2"/>',
  "Other places": '<path d="M12 22s8-7.4 8-13A8 8 0 0 0 4 9c0 5.6 8 13 8 13Z"/><g fill="currentColor" stroke="none"><circle cx="8" cy="10" r="1"/><circle cx="12" cy="10" r="1"/><circle cx="16" cy="10" r="1"/></g>',
  "Taxi stands": '<path d="M8 7 9 4h6l1 3M3 14l3-7h12l3 7m-18 0h18v5H3zm2 5v2m14-2v2M6 16.5h2m8 0h2"/>',
  "Public toilets": '<rect x="2" y="3" width="20" height="18" rx="2"/><path d="m4.5 9 1.3 6 2.1-4 1.8 4 1.4-6m7.2.8c-4-3.5-7.5 7.8 0 4.3"/>',
  "Sports facilities": '<rect x="2" y="5" width="20" height="14" rx="1"/><path d="M12 5v14M2 9h3v6H2m20-6h-3v6h3"/><circle cx="12" cy="12" r="2.7"/>',
};

export function serviceIcon(name, size = 19) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${visitorServices[name]}</svg>`;
}
