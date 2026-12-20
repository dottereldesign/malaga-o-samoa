const tourism = "https://www.samoa.travel";
const samoaCarRentals = tourism + "/plan-book/activities/samoa-car-rentals";
export const tripSources = [
  ["Getting around Samoa", tourism + "/plan-book/getting-around-samoa/"],
  ["Bus routes and fares", tourism + "/plan-book/getting-around-samoa/taking-a-bus/"],
  ["Weekly events", tourism + "/whats-on/weekly-events/"],
  ["Avis Samoa", tourism + "/plan-book/activities/avis"],
  ["Samoa Car Rentals", samoaCarRentals],
  ["Le Vai Rentals", "https://www.levairentals.com/"],
  ["Jetz Rentz", "https://jetzrentz.ws/"],
];

function listing(name, detail, phone, url, action) {
  return `<article><h3 translate="no">${name}</h3><p>${detail}</p><div class="directory-links"><a href="tel:+685${phone}">+685 ${phone}</a><a href="${url}" target="_blank" rel="noopener">${action}</a></div></article>`;
}

export const rentals = [
  '<h3 class="directory-island">Upolu</h3>',
  listing("Avis Samoa", "Collect at Faleolo Airport or in downtown Apia. Ask the Apia office about hotel collection.", "20486", "mailto:reservations@avisrentacar.ws", "Email reservations"),
  listing("Samoa Car Rentals", "Apia hotel delivery and airport pickup by arrangement.", "7506069", samoaCarRentals, "Samoa.travel"),
  listing("Le Vai Rentals", "Nofoaliʻi, Upolu", "7332965", "https://www.levairentals.com/", "Visit rental website"),
  '<h3 class="directory-island">Savaiʻi</h3>',
  listing("Jetz Rentz", "Jet Over Hotel, Salelologa", "7778029", "mailto:info@jetzrentz.ws", "info@jetzrentz.ws"),
  '<p class="hire-tip">Confirm the pickup point, deposit, insurance and licence requirements before booking.</p>',
].join("");
export const transport = [
  ["Village buses", "In Apia, look for buses at Fugalei Market or beside the fish market at Savalalo. On Savaiʻi, start at Salelologa Market or the wharf. Check the village name on the bus and confirm your stop with the driver.", ["Bus stops"]],
  ["Bus fares", "Carry small tala notes and coins. Pay when you get off. Samoa Tourism gives WST 12 per person as a guide to the upper end of bus fares."],
  ["Airport to Apia", "Agree the taxi fare before setting off from Faleolo. Samoa Tourism gives WST 60–70 as a guide for this route. Confirm the price for your group and luggage.", ["Airports","Taxi stands"]],
  ["Between the islands", "Travel to Mulifanua Wharf on Upolu for the ferry to Salelologa on Savaiʻi. Allow roughly 60–90 minutes on the water and extra time for connections."],
].map(([name, detail, filters = []], i) => `<details class="transport-tip" ${i === 0 ? "open" : ""}>
  <summary><h3>${name}</h3></summary><p>${detail}</p>
  <div class="directory-links">${filters.map(label => `<button data-filter="${label}">${label}</button>`).join("")}
    ${name === "Between the islands" ? '<button data-place="mulifanua">Mulifanua</button><button data-place="salelologa">Salelologa</button>' : ""}
  </div></details>`).join("") +
  `<div class="directory-links"><a href="${tripSources[0][1]}" target="_blank" rel="noopener">Getting around Samoa</a><a href="${tripSources[1][1]}" target="_blank" rel="noopener">Bus routes and fares</a></div>`;

// Published weekly listings, maintained with the offline guide. Times are in Samoa.
const weeklySource = tourism + "/whats-on/weekly-events/";
export const weeklyEvents = [
  { source:weeklySource, weekday: 2, time: "20:00", title: "Siva Afi entertainment show", venue: "Between Samoa Cultural Village and Friendship Park" },
  { source:weeklySource, weekday: 3, time: "18:30", title: "Fiafia night", venue: "Tanoa Tusitala Hotel, Sogi" },
  { source:weeklySource, weekday: 4, time: "19:30", title: "Island dinner and fiafia show", venue: "Manumea Hotel, Vailima" },
];
