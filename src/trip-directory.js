const tourism = "https://www.samoa.travel";
export const tripSources = [
  ["Getting around Samoa", tourism + "/plan-book/getting-around-samoa/"],
  ["Bus routes and fares", tourism + "/plan-book/getting-around-samoa/taking-a-bus/"],
  ["Weekly events", tourism + "/whats-on/weekly-events/"],
  ["Avis Samoa", tourism + "/plan-book/activities/avis"],
  ["Samoa Car Rentals", tourism + "/plan-book/activities/samoa-car-rentals"],
  ["Tanoa Tusitala Hotel", "https://www.tanoahotels.com/samoa-tusitala-hotel/contact/"],
  ["Savaii Lagoon Resort", "https://www.savaiilagoon.co.nz/contact-us.html"],
];

function listing(name, detail, phone, url, action) {
  return `<article><h3>${name}</h3><p>${detail}</p><div class="directory-links"><a href="tel:+685${phone}">+685 ${phone}</a><a href="${url}" target="_blank" rel="noopener">${action}</a></div></article>`;
}

export const accommodation = [
  listing("Tanoa Tusitala Hotel", "Beach Road, Sogi · Apia, Upolu", "21122", tripSources[5][1], "Booking enquiries"),
  listing("Savaii Lagoon Resort", "North Coast Road, Fagamalo · Savaiʻi", "54168", tripSources[6][1], "Booking enquiries"),
].join("");
export const rentals = [
  listing("Avis Samoa", "Collect at Faleolo Airport or in downtown Apia. Ask the Apia office about hotel collection.", "20486", "mailto:reservations@avisrentacar.ws", "Email reservations"),
  listing("Samoa Car Rentals", "Apia hotel delivery and airport pickup by arrangement.", "7506069", "https://www.samoacarrentals.com/", "Visit rental website"),
].join("");
export const transport = [
  ["Village buses", "In Apia, look for buses at Fugalei Market or beside the fish market at Savalalo. On Savaiʻi, start at Salelologa Market or the wharf. Check the village name on the bus and confirm your stop with the driver."],
  ["Bus fares", "Carry small tala notes and coins. Pay when you get off. Samoa Tourism gives SAT 12 per person as a guide to the upper end of bus fares."],
  ["Airport to Apia", "Agree the taxi fare before setting off from Faleolo. Samoa Tourism gives SAT 60–70 as a guide for this route. Confirm the price for your group and luggage."],
  ["Between the islands", "Travel to Mulifanua Wharf on Upolu for the ferry to Salelologa on Savaiʻi. Allow roughly 60–90 minutes on the water and extra time for connections."],
].map(([name, detail]) => `<article><h3>${name}</h3><p>${detail}</p></article>`).join("");

// Published weekly listings, maintained with the offline guide. Times are in Samoa.
export const weeklyEvents = [
  { weekday: 2, time: "20:00", title: "Siva Afi entertainment show", venue: "Between Samoa Cultural Village and Friendship Park" },
  { weekday: 3, time: "18:30", title: "Fiafia night", venue: "Tanoa Tusitala Hotel, Sogi" },
  { weekday: 4, time: "19:30", title: "Island dinner and fiafia show", venue: "Manumea Hotel, Vailima" },
];
