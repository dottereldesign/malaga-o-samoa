import { morePlaces, moreNotes } from "./field-content.js";
import { placeDetails } from "./place-details.js";
const tourism = "https://www.samoa.travel/";
const activity = (slug) => tourism + "plan-book/activities/" + slug + "/";
export const sources = {
  protocol: tourism + "samoa-travel-advice/cultural-protocols/",
  money: tourism + "samoa-travel-advice/currency-banks/",
  ferry: tourism + "plan-book/getting-around-samoa/ferry-information/",
  islands: tourism + "discover/the-islands-of-samoa/",
  history: "https://nzhistory.govt.nz/politics/samoa/black-saturday",
  independence:
    "https://www.nps.gov/npsa/learn/historyculture/history-and-the-islands-of-samoa.htm",
  fale: tourism + "samoa-travel-blog/your-guide-to-samoan-fales/",
};
// Approximate visitor-area pins, not entrances or navigation waypoints.
export const places = [
  {
    id: "lalomanu",
    name: "Lalomanu",
    island: "Upolu",
    region: "Aleipata coast",
    type: "Beach",
    icon: "palm",
    xy: [-14.043, -171.444],
    intro:
      "Beach fales line this sweep of white sand, with the green silhouette of Nuʻutele offshore.",
    story:
      "The open sides of a beach fale let sea breezes pass through. A faleoʻo once offered families another place to rest in the heat. At Lalomanu, families also host travellers in these coastal shelters.",
    storyLink: sources.fale,
    visit:
      "Ask the family hosting the beach about access and fale hire before settling in. Bring tālā for the fee and a wrap for walking through the village.",
    url: activity("lalomanu-beach"),
  },
  {
    id: "piula",
    name: "Piula Cave Pool",
    island: "Upolu",
    region: "Lufilufi",
    type: "Freshwater pool",
    icon: "waves",
    xy: [-13.873, -171.597],
    intro:
      "A freshwater spring meets the north coast below the grounds of Piula Theological College.",
    story:
      "Also called Fatumea, the pool sits on the grounds of a theological college in Lufilufi. Fresh spring water fills the cave beside the sea. The college community looks after access.",
    storyLink: activity("piula-fatumea-cave-pool"),
    visit:
      "Follow the college entrance from Main East Coast Road. Ask the attendants about opening days, the entry fee and where swimming is permitted.",
    url: activity("piula-fatumea-cave-pool"),
  },
  {
    id: "apia",
    name: "Apia Cultural Village",
    island: "Upolu",
    region: "Apia waterfront",
    type: "Culture",
    icon: "landmark",
    xy: [-13.831, -171.766],
    intro:
      "Meet the makers behind Samoan carving, siapo cloth and the food of the umu earth oven.",
    story:
      "At the cultural village, practitioners share living skills. An umu cooks food with heated stones. Siapo makers turn bark into decorated cloth. Ask a host which demonstrations are taking place.",
    storyLink: activity("samoa-cultural-village"),
    visit:
      "Find the cultural village on Beach Road in central Apia. Confirm the programme before visiting and ask permission before photographing people or tatau.",
    url: activity("samoa-cultural-village"),
  },
  {
    id: "mulifanua",
    name: "Mulifanua Wharf",
    island: "Upolu",
    region: "Western Upolu",
    type: "Ferry",
    icon: "ship",
    xy: [-13.826, -172.036],
    intro:
      "The departure point on Upolu for the crossing to Salelologa on Savaiʻi.",
    story:
      "The strait connects the two largest islands. Today the inter-island ferry carries both passengers and vehicles between the wharves at Mulifanua and Salelologa.",
    storyLink: sources.ferry,
    visit:
      "Check the operator’s sailing times before travelling. Drivers should check vehicle booking and check-in requirements. Walk-on passengers buy tickets at the terminal.",
    url: sources.ferry,
  },
  {
    id: "saleaula",
    name: "Saleaula Lava Field",
    island: "Savaiʻi",
    region: "North coast",
    type: "Volcanic heritage",
    icon: "mountain",
    xy: [-13.447, -172.342],
    intro:
      "Dark lava surrounds the remains of a church on Savaiʻi’s northern coast.",
    story:
      "In the early twentieth century, lava from Mt Matavanu flowed into villages along the coast. At Saleaula you can still see the church walls standing above the solidified flow.",
    storyLink: activity("saleaula-lava-field"),
    visit:
      "Start at the visitor entrance and ask about a local guide. Wear sturdy shoes for the uneven lava, carry water and check the village fee on arrival.",
    url: activity("saleaula-lava-field"),
  },
  {
    id: "salelologa",
    name: "Salelologa Wharf",
    island: "Savaiʻi",
    region: "Eastern Savaiʻi",
    type: "Ferry",
    icon: "ship",
    xy: [-13.735, -172.216],
    intro:
      "Savaiʻi’s ferry gateway and a starting point for exploring the island by road.",
    story:
      "Savaiʻi is the larger of Samoa’s two main islands. Travellers arriving at Salelologa can follow the coast north towards Saleaula and the lava fields of Mt Matavanu.",
    storyLink: tourism + "discover/the-islands-of-samoa/savaii-island/",
    visit:
      "For the return to Upolu, confirm your sailing to Mulifanua and arrange onward transport. Carry cash and allow time to collect tickets.",
    url: sources.ferry,
  },
  {
    id: "afu",
    name: "Afu Aau Falls",
    island: "Savaiʻi",
    region: "Palauli",
    type: "Waterfall",
    icon: "waves",
    xy: [-13.744, -172.355],
    intro:
      "A rainforest cascade feeds a deep freshwater pool on the southeast side of Savaiʻi.",
    story:
      "Also known as Olemoe, this waterfall flows on into smaller falls. The village maintains the approach road and welcomes visitors at an entrance fale.",
    storyLink: activity("afu-aau-fallsolemoe-falls"),
    visit:
      "Stop at the entrance fale to pay the village fee and ask about conditions. Follow the walking track to the pool. Samoa Tourism lists Sunday as a closure day.",
    url: activity("afu-aau-fallsolemoe-falls"),
  },
  {
    id: "tosua",
    name: "To Sua Ocean Trench",
    island: "Upolu",
    region: "Lotofaga",
    type: "Coastal garden",
    icon: "waves",
    xy: [-14.044, -171.56],
    intro:
      "A ladder descends into a deep saltwater pool in the coastal gardens of Lotofaga.",
    story:
      "To Sua means “giant swimming hole”. The pool connects with the ocean through a cave. From the gardens above, visitors can see the volcanic coastline without descending the ladder.",
    storyLink: activity("to-sua-ocean-trench"),
    visit:
      "Look for the visitor entrance along Main South Coast Road. Ask the hosts about access and conditions. The gardens are an alternative to the long ladder descent.",
    url: activity("to-sua-ocean-trench"),
  },
  ...morePlaces,
].map(place => ({ ...place, more: placeDetails[place.id] }));
export const notes = [
  {
    group: "Village etiquette",
    id: "village",
    title: "Entering a village",
    icon: "house",
    body: "Leave shoes outside the fale. If elders are seated, sit too. Cross your legs or cover your feet with a lavalava so your toes don’t point at anyone.",
    url: sources.protocol,
  },
  {
    group: "Village etiquette",
    id: "evening",
    title: "The evening sā",
    icon: "moon",
    body: "During evening prayers, pause your walk. A bell or conch often signals the start of sā. Ask your host when you can continue.",
    url: sources.protocol,
  },
  {
    group: "Village etiquette",
    id: "sunday",
    title: "Sunday plans",
    intro: "Check opening times on Saturday.",
    body: "Many places close for church and family time. Keep noise down in villages. For church, cover your shoulders and knees.",
    icon: "house",
    url: sources.protocol,
  },
  {
    group: "Village etiquette",
    id: "photos",
    title: "Taking photos",
    intro: "Ask before you raise your camera.",
    body: "In a village, ask your host first. For a portrait, ask the person too. If you’re unsure of the answer, put the camera away.",
    icon: "book",
    url: sources.protocol,
  },
  {
    group: "Village etiquette",
    id: "beach",
    title: "Beach access",
    intro: "Even an empty beach may belong to a family.",
    body: "Wait for a local to confirm access and the cash fee. Pack a shirt and a lavalava to change out of swimwear before walking through the village.",
    icon: "pin",
    url: sources.protocol,
  },
  {
    group: "Village etiquette",
    id: "tipping",
    title: "Tipping",
    intro: "A tip is a choice in Samoa.",
    body: "You can thank someone for good service without leaving extra money. Keep some tālā for market stalls and taxis that only take cash.",
    icon: "wallet",
    url: sources.money,
  },
  {
    group: "Trip essentials",
    id: "fees",
    title: "Tālā and entry fees",
    icon: "wallet",
    body: "Carry small notes in Samoan tālā (WST). Village families look after many beaches and waterfalls. Ask permission and agree the entry or fale fee with the caretaker.",
    url: sources.money,
  },
  {
    group: "Trip essentials",
    id: "ferry",
    title: "Sunday and ferry plans",
    icon: "ship",
    body: "Sunday is a day for church and family. Confirm visits and transport in advance. For the inter-island crossing, check sailings between Mulifanua and Salelologa directly before departure.",
    url: sources.ferry,
  },
  {
    group: "Island history",
    year: 1929, date: "1929",
    title: "The Mau in Apia",
    icon: "book",
    body: "The Mau sought Samoan self-government under New Zealand administration. On 28 December 1929, police fired during a Mau procession on Apia’s waterfront. Leader Tupua Tamasese Lealofi III was among those killed.",
    url: sources.history,
  },
  {
    group: "Island history",
    year: 1962, date: "1962",
    title: "Independence in 1962",
    icon: "landmark",
    body: "Western Samoa gained independence in 1962 after decades of colonial administration and Samoan organising for self-rule. In 1997 the country formally adopted the name Samoa.",
    url: sources.independence,
  },
  {
    group: "Trip essentials",
    id: "emergency",
    title: "Emergency contacts",
    icon: "info",
    body: "For ambulance, fire or police in Samoa, dial 911. Samoa Tourism advises mobile callers to dial +685 911. Tell your host or someone nearby where help is needed.",
    url:
      tourism +
      "samoa-travel-advice/health-wellbeing/in-an-emergency-dial-911/",
  },
  ...moreNotes,
];
